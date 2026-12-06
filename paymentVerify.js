// paymentVerify.js — অটো পেমেন্ট যাচাই (SMS ফরওয়ার্ডিং পদ্ধতি)।
// ফোনের SMS Forwarder অ্যাপ SMS পাঠায় /api/sms-webhook-এ (smsHook.js), তা sms_in টেবিলে জমা হয়।
// TrxID + টাকা + মাধ্যম + পাঠানো নম্বর মিললে autoApprove() নিজে Approve করে ওয়ালেটে টাকা যোগ করে।
// KomTopUp-এর নিয়ম আগের মতোই: প্রেরক নম্বর মিলতে হবে, SMS_AUTO_MAX-এর বেশি টাকা অটো হবে না।
const { last10, AUTO_MAX } = require('./smsParse');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// deps: { pool, creditWallet }
module.exports = function createVerifier(deps) {
  const pool = deps.pool, creditWallet = deps.creditWallet;

  // SMS ও ইউজারের জমা দেওয়া পেমেন্ট মিললে (পরিমাণ ও মেথড একই) নিজে থেকেই Approve
  async function autoApprove(trxid) {
    if (!pool || !trxid) return false;
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      const s = await c.query('SELECT id, method, amount, sender FROM sms_in WHERE upper(trxid)=upper($1) AND ok=true AND payment_id IS NULL FOR UPDATE', [trxid]);
      if (!s.rowCount) { await c.query('ROLLBACK'); return false; }
      const p = await c.query("SELECT id, user_sub, email, name, amount, method, sender FROM payments WHERE upper(trxid)=upper($1) AND status='pending' FOR UPDATE", [trxid]);
      if (!p.rowCount) { await c.query('ROLLBACK'); return false; }
      const sm = s.rows[0], pm = p.rows[0];
      if (Number(sm.amount) !== Number(pm.amount) || (sm.method && sm.method !== pm.method)) { await c.query('ROLLBACK'); return false; }
      // যে নম্বর থেকে টাকা এসেছে (SMS) আর ইউজারের দেওয়া নম্বর মিলতে হবে; না মিললে বা না থাকলে ম্যানুয়াল যাচাই
      if (!sm.sender || !pm.sender || last10(sm.sender) !== last10(pm.sender)) { await c.query('ROLLBACK'); return false; }
      if (Number(pm.amount) > AUTO_MAX) { await c.query('ROLLBACK'); return false; }
      await c.query("UPDATE payments SET status='approved', decided_at=now() WHERE id=$1", [pm.id]);
      await creditWallet(c, pm, 'Deposit #' + pm.id);
      await c.query('UPDATE sms_in SET payment_id=$1 WHERE id=$2', [pm.id, sm.id]);
      await c.query('COMMIT');
      return true;
    } catch (e) {
      try { await c.query('ROLLBACK'); } catch (_) {}
      console.log('autoApprove error:', e && e.message);
      return false;
    } finally { c.release(); }
  }

  // SMS আসতে কয়েক সেকেন্ড দেরি হতে পারে, তাই ~১০ সেকেন্ড অপেক্ষা করে বারবার মেলানো।
  // মিললে true। না মিললে false → পেমেন্ট আগের মতোই Pending থাকে, অ্যাডমিন হাতে দেখেন (Telegram-এ জানানো হয়)।
  async function waitForSms(trxid, paymentId) {
    for (let i = 0; i < 3; i++) {
      await sleep(3500);
      if (await autoApprove(trxid)) return true;
      if (paymentId) {   // ওয়েবহুক এর মধ্যেই Approve করে ফেলে থাকতে পারে
        const st = await pool.query('SELECT status FROM payments WHERE id=$1', [paymentId]);
        if (st.rowCount && st.rows[0].status === 'approved') return true;
      }
    }
    return false;
  }

  return { autoApprove, waitForSms };
};
