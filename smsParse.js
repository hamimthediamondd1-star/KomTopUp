// smsParse.js — bKash/Nagad-এর টাকা-পাওয়ার SMS পড়া। (KomTopUp-এর আগের নিয়মই, server.js থেকে আলাদা ফাইলে)
// ---------- SMS পার্সিং ও অটো ম্যাচ ----------
// শুধু এই প্রেরকের (SMS sender name) মেসেজই বিশ্বাসযোগ্য। আপনার ফোনে বিকাশ/নগদের SMS যে নামে আসে সেটাই দিন।
// ভিন্ন হলে Render এ SMS_SENDERS দিন, যেমন: bKash,NAGAD
const SMS_SENDERS = String(process.env.SMS_SENDERS || 'bkash,nagad').toLowerCase().split(',')
  .map(function (s) { return s.trim().replace(/[^a-z0-9]/g, ''); }).filter(Boolean);
// এর বেশি টাকার পেমেন্ট নিজে থেকে Approve হবে না, অ্যাডমিন দেখে করবেন
const AUTO_MAX = Math.max(0, parseInt(process.env.SMS_AUTO_MAX, 10) || 5000);
function smsFromOk(from) {
  const f = String(from || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return !!f && SMS_SENDERS.indexOf(f) !== -1;
}
function last10(v) { return String(v || '').replace(/\D/g, '').slice(-10); }
function parseMoneySms(text, from) {
  const t = String(text || '');
  const f = String(from || '');
  const out = { method: null, amount: null, trxid: null, sender: null, received: false, fromOk: smsFromOk(f) };
  if (/bkash/i.test(f)) out.method = 'bkash';
  else if (/nagad/i.test(f)) out.method = 'nagad';
  out.received = /(received|cash\s*in|money\s*received)/i.test(t) && !/(you\s+have\s+(sent|paid)|cash\s*out|payment\s+to|bill\s+pay|recharge)/i.test(t);
  let m = t.match(/(?:Tk|BDT|৳)\.?\s*([0-9][0-9,]*(?:\.[0-9]+)?)/i);
  if (m) out.amount = Number(m[1].replace(/,/g, ''));
  m = t.match(/(?:Trx\s*ID|Txn\s*ID|Transaction\s*ID|TrxID|TxnID)\s*[:\-]?\s*([A-Za-z0-9]{6,20})/i);
  if (m) out.trxid = m[1].toUpperCase();
  m = t.match(/(?:from|sender)\s*[:\-]?\s*(01\d{9})/i);
  if (m) out.sender = m[1];
  if (!Number.isFinite(out.amount) || out.amount <= 0) out.amount = null;
  return out;
}

module.exports = { SMS_SENDERS, AUTO_MAX, smsFromOk, last10, parseMoneySms };
