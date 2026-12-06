// smsHook.js — SMS Forwarder অ্যাপের ওয়েবহুক (POST /api/sms-webhook, পুরনো /api/sms-hook-ও চলে)।
// চাবি: ?key=… বা x-sms-secret / x-sms-key হেডার। SMS পড়ে sms_in-এ রাখে, তারপর অপেক্ষমাণ পেমেন্টের সাথে মেলায়।
const { parseMoneySms } = require('./smsParse');

// deps: { pool, dbReady, secret, safeEq, readBody, sendJson, autoApprove }
module.exports = function createSmsHook(deps) {
  const pool = deps.pool, dbReady = deps.dbReady, SMS_SECRET = deps.secret, safeEq = deps.safeEq;
  const readBody = deps.readBody, sendJson = deps.sendJson, autoApprove = deps.autoApprove;

  async function handleSms(req, res) {
    if (req.method !== 'POST') return sendJson(res, 405, { error: 'POST only' });
    if (!pool || SMS_SECRET.length < 12) return sendJson(res, 503, { error: 'not configured' });
    const url = new URL(req.url, 'http://x');
    const key = url.searchParams.get('key') || req.headers['x-sms-secret'] || req.headers['x-sms-key'] || '';
    if (!safeEq(key, SMS_SECRET)) {
      await new Promise(function (r) { setTimeout(r, 400); });
      return sendJson(res, 401, { error: 'unauthorized' });
    }
    let text = '', from = '';
    try {
      const raw = await readBody(req, 16 * 1024);
      let o = null;
      try { o = JSON.parse(raw); } catch (e) {}
      if (!o && /=/.test(raw) && !/\s/.test(raw.slice(0, 20))) { try { o = Object.fromEntries(new URLSearchParams(raw)); } catch (e) {} }
      if (o && typeof o === 'object') {
        const pick = function (keys) { for (const k of keys) { if (typeof o[k] === 'string' && o[k]) return o[k]; } return ''; };
        text = pick(['text', 'message', 'body', 'sms', 'content', 'msg']) || JSON.stringify(o);
        from = pick(['from', 'sender', 'address', 'number', 'phone', 'title']);
      } else text = raw;
    } catch (e) { return sendJson(res, 400, { error: 'bad body' }); }
    try {
      await dbReady();
      const p = parseMoneySms(text, from);
      const ok = !!(p.fromOk && p.received && p.amount && p.trxid);
      const ins = await pool.query(
        'INSERT INTO sms_in (method, amount, trxid, sender, raw, ok) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING id',
        [p.method, p.amount, p.trxid, p.sender, String(from + ' | ' + text).slice(0, 600), ok]);
      let matched = false;
      if (ins.rowCount && ok) matched = await autoApprove(p.trxid);
      return sendJson(res, 200, { ok: true, parsed: ok, matched: matched });
    } catch (e) {
      console.log('sms error:', e && e.message);
      return sendJson(res, 500, { error: 'server error' });
    }
  }

  return handleSms;
};
