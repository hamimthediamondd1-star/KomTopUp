// Add Money পেমেন্ট ধাপ (বিকাশ / নগদ) — server.js নিজে থেকে এই ফাইল হোম পেজে জুড়ে দেয়
(function () {
  'use strict';
  var ME = window.__ME || {};
  var info = null, busy = false, balance = 0;

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function toast(m) {
    var t = $('toast'); if (!t) { alert(m); return; }
    t.textContent = m; t.classList.add('show'); clearTimeout(toast.t);
    toast.t = setTimeout(function () { t.classList.remove('show'); }, 2800);
  }
  function api(path, body) {
    var o = { method: body ? 'POST' : 'GET', headers: {}, credentials: 'same-origin' };
    if (body) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    return fetch(path, o).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) { var er = new Error(j.error || 'সমস্যা হয়েছে, আবার চেষ্টা করুন'); er.status = r.status; throw er; }
        return j;
      });
    });
  }

  var css = '' +
    '.py-ov{position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,.55);display:flex;align-items:flex-end;justify-content:center;opacity:0;pointer-events:none;transition:opacity .2s}' +
    '.py-ov.on{opacity:1;pointer-events:auto}' +
    '.py-sh{width:100%;max-width:480px;max-height:92vh;overflow:auto;background:var(--card,#fff);color:var(--tx,#0f172a);border-radius:22px 22px 0 0;padding:18px 18px 26px;transform:translateY(30px);transition:transform .2s;box-shadow:0 -10px 40px rgba(0,0,0,.2)}' +
    '.py-ov.on .py-sh{transform:none}' +
    '@media(min-width:560px){.py-ov{align-items:center}.py-sh{border-radius:22px}}' +
    '.py-hd{display:flex;align-items:center;justify-content:space-between;margin-bottom:14px}' +
    '.py-hd b{font-size:18px}' +
    '.py-x{border:0;background:var(--bg,#f5f8ff);width:34px;height:34px;border-radius:50%;font-size:20px;line-height:1;cursor:pointer;color:var(--tx,#0f172a)}' +
    '.py-amt{display:flex;justify-content:space-between;align-items:center;padding:14px 16px;border-radius:16px;background:var(--bg,#f5f8ff);border:1px solid var(--bd,#e1e8f5);margin-bottom:14px;font-weight:700}' +
    '.py-amt span{color:var(--mu,#666b85);font-weight:500}' +
    '.py-amt strong{font-size:22px;color:var(--v,#2563eb)}' +
    '.py-m{display:block;width:100%;text-align:left;padding:16px;border-radius:16px;border:2px solid var(--bd,#e1e8f5);background:var(--card,#fff);font-size:16px;font-weight:700;margin-bottom:10px;cursor:pointer;color:var(--tx,#0f172a)}' +
    '.py-m small{display:block;font-weight:500;color:var(--mu,#666b85);margin-top:3px;font-size:13px}' +
    '.py-m.bk{border-color:#e2136e}.py-m.bk b{color:#e2136e}' +
    '.py-m.ng{border-color:#f6921e}.py-m.ng b{color:#d97706}' +
    '.py-ol{margin:0 0 14px;padding:0;list-style:none;counter-reset:s}' +
    '.py-ol li{counter-increment:s;position:relative;padding:10px 0 10px 38px;border-bottom:1px solid var(--bd,#e1e8f5);font-size:14.5px;line-height:1.6}' +
    '.py-ol li:last-child{border:0}' +
    '.py-ol li:before{content:counter(s);position:absolute;left:0;top:10px;width:26px;height:26px;border-radius:50%;background:var(--v,#2563eb);color:#fff;font-size:13px;font-weight:700;display:flex;align-items:center;justify-content:center}' +
    '.py-no{display:inline-flex;align-items:center;gap:8px;margin-top:4px;font-weight:800;font-size:19px;letter-spacing:.5px;color:var(--v,#2563eb)}' +
    '.py-cp{border:1px solid var(--bd,#e1e8f5);background:var(--card,#fff);border-radius:10px;padding:5px 10px;font-size:13px;font-weight:700;cursor:pointer;color:var(--tx,#0f172a)}' +
    '.py-in{width:100%;box-sizing:border-box;padding:14px 16px;border-radius:14px;border:2px solid var(--bd,#e1e8f5);font-size:16px;margin-bottom:10px;background:var(--card,#fff);color:var(--tx,#0f172a)}' +
    '.py-in:focus{outline:0;border-color:var(--v,#2563eb)}' +
    '.py-in.bad,.py-in.bad:focus{border-color:#dc2626;background:#fef2f2;color:#b91c1c}' +
    '.py-er{display:none;color:#dc2626;font-size:13.5px;font-weight:700;line-height:1.5;margin:-4px 2px 10px}' +
    '.py-er.on{display:block}' +
    '.py-go{width:100%;padding:15px;border:0;border-radius:14px;background:var(--g,linear-gradient(135deg,#3b82f6,#1d4ed8));color:#fff;font-size:16px;font-weight:800;cursor:pointer}' +
    '.py-go[disabled]{opacity:.6}' +
    '.py-bk2{border:0;background:none;color:var(--mu,#666b85);font-size:14px;margin:12px auto 0;display:block;cursor:pointer}' +
    '.py-ov.full{align-items:stretch}' +
    '.py-ov.full .py-sh{max-width:480px;height:100%;max-height:100vh;border-radius:0;background:#eef3ff;padding:12px 12px 28px;transform:none}' +
    '.pz-top{display:flex;align-items:center;gap:14px;background:#fff;border-radius:16px;padding:14px;margin-bottom:12px;position:relative}' +
    '.pz-top .lg{width:62px;height:62px;flex:none;border-radius:50%;border:1px solid #dbe4f3;display:flex;align-items:center;justify-content:center;overflow:hidden;background:#fff}.pz-top img{width:46px;height:46px;object-fit:contain}' +
    '.pz-top p{flex:1;margin:0;padding-right:22px;font-size:15px;line-height:1.55;font-weight:600;color:#1e3a8a}.pz-top .py-x{position:absolute;top:6px;right:6px;width:28px;height:28px;font-size:18px}' +
    '.pz-amt{background:#fff;border-radius:16px;padding:16px 18px;margin-bottom:12px;font-size:30px;font-weight:800;color:#5b6b8c}' +
    '.pz-card{background:var(--pc,#e11d26);border-radius:18px;padding:26px 20px 14px;color:#fff;margin-bottom:16px}' +
    '.pz-card h2{margin:0 0 22px;text-align:center;font-size:21px;font-weight:800;color:#fff}' +
    '.pz-card .py-in{border:3px solid rgba(255,255,255,.55);border-radius:14px;background:#fff;color:#0f172a;font-weight:700;font-size:17px;padding:17px 16px}' +
    '.pz-card .py-in:focus{border-color:#facc15}' +
    '.pz-card .py-in.bad,.pz-card .py-in.bad:focus{border-color:#facc15;background:#fff7ed;color:#b91c1c}' +
    '.pz-card .py-er{color:#fff;background:rgba(0,0,0,.3);padding:8px 12px;border-radius:10px;margin:-4px 0 10px}' +
    '.pz-ul{list-style:none;margin:6px 0 0;padding:0}' +
    '.pz-ul li{padding:16px 0 16px 22px;position:relative;border-top:1px solid rgba(255,255,255,.25);font-size:16px;line-height:1.7;color:#fff}.pz-ul li:first-child{border-top:0}' +
    '.pz-ul li:before{content:"";position:absolute;left:2px;top:26px;width:7px;height:7px;border-radius:50%;background:#fff}' +
    '.pz-ul .hl{color:#facc15;font-weight:800}' +
    '.pz-ul .py-no{display:inline-flex;margin:0 0 0 6px;color:#facc15;font-size:19px;font-weight:800;vertical-align:middle}.pz-ul .py-cp{margin-left:10px;background:var(--pd,#8b0019);color:#fff;border:0;border-radius:10px;padding:8px 14px;font-size:15px;font-weight:800}' +
    '.pz-go{width:100%;padding:20px;border:0;border-radius:14px;background:var(--pd,#8b0019);color:#fff;font-size:19px;font-weight:800;cursor:pointer}' +
    '.pz-go[disabled]{opacity:.6}' +
    '.pz-back{border:0;background:none;color:#475569;font-size:14px;margin:12px auto 0;display:block;cursor:pointer}' +
    '.pz-tt{position:fixed;right:14px;top:14px;transform:translateY(-20px);opacity:0;z-index:10001;width:calc(100% - 28px);max-width:420px;display:flex;align-items:center;gap:14px;background:rgba(205,70,70,.95);color:#fff;padding:18px 18px;border-radius:10px;font-weight:600;font-size:17px;line-height:1.5;box-shadow:0 8px 24px rgba(0,0,0,.25);transition:.25s;pointer-events:none}' +
    '.pz-tt.on{opacity:1;transform:none}' +
    '.pz-tt svg{flex:none;width:34px;height:34px}' +
    '.py-ok{text-align:center;padding:10px 0}.py-ok i{display:inline-flex;width:64px;height:64px;border-radius:50%;background:#dcfce7;color:#16a34a;font-size:34px;align-items:center;justify-content:center;font-style:normal;margin-bottom:12px}' +
    '.py-ok p{color:var(--mu,#666b85);line-height:1.7;font-size:14.5px;margin:8px 0 18px}' +
    '.py-hs{margin-top:16px;padding:16px;border-radius:20px;background:var(--card,#fff);border:1px solid var(--bd,#e1e8f5)}' +
    '.py-hs h3{margin:0 0 8px;font-size:15px}' +
    '.py-r{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 0;border-top:1px solid var(--bd,#e1e8f5);font-size:13.5px}' +
    '.py-r small{display:block;color:var(--mu,#666b85);margin-top:2px}' +
    '.py-st{padding:3px 10px;border-radius:99px;font-size:12px;font-weight:700;white-space:nowrap}' +
    '.py-st.pending{background:#fef3c7;color:#b45309}.py-st.approved{background:#dcfce7;color:#15803d}.py-st.rejected{background:#fee2e2;color:#b91c1c}';
  var st = el('style'); st.textContent = css; document.head.appendChild(st);

  var ov = el('div', 'py-ov'), sh = el('div', 'py-sh');
  ov.appendChild(sh); document.body.appendChild(ov);
  ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
  function clear() { sh.innerHTML = ''; ov.classList.remove('full'); sh.style.removeProperty('--pc'); sh.style.removeProperty('--pd'); }
  function close() { ov.classList.remove('on'); document.body.style.overflow = ''; }
  function show() { ov.classList.add('on'); document.body.style.overflow = 'hidden'; }
  function head(title) {
    var h = el('div', 'py-hd'); h.appendChild(el('b', null, title));
    var x = el('button', 'py-x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.onclick = close; h.appendChild(x);
    return h;
  }
  function amtBox(amount) {
    var a = el('div', 'py-amt'); a.appendChild(el('span', null, 'টাকার পরিমাণ'));
    a.appendChild(el('strong', null, '৳ ' + amount)); return a;
  }

  function stepMethod(amount) {
    clear();
    sh.appendChild(head('পেমেন্ট মেথড বেছে নিন'));
    sh.appendChild(amtBox(amount));
    if (!info || !info.methods.length) {
      sh.appendChild(el('p', null, 'এই মুহূর্তে পেমেন্ট মেথড চালু নেই। একটু পরে চেষ্টা করুন বা সাপোর্টে জানান।'));
      return;
    }
    info.methods.forEach(function (m) {
      var b = el('button', 'py-m ' + (m.id === 'bkash' ? 'bk' : 'ng')); b.type = 'button';
      var t = el('b', null, m.name); b.appendChild(t);
      b.appendChild(el('small', null, 'Send Money করে TrxID দিন'));
      b.onclick = function () { stepPay(amount, m); };
      sh.appendChild(b);
    });
    var sb = el('button', 'py-m'); sb.type = 'button';
    sb.style.borderColor = '#0ea5e9';
    var st2 = el('b', null, 'বিকাশ / নগদ / কার্ড (সরাসরি)'); st2.style.color = '#0284c7';
    sb.appendChild(st2);
    sb.appendChild(el('small', null, 'ট্রানজেকশন আইডি লাগবে না, সরাসরি পেমেন্ট পেজে যাবেন'));
    sb.onclick = function () { stepSslcommerz(amount); };
    sh.appendChild(sb);
  }

  function stepSslcommerz(amount) {
    if (busy) return;
    busy = true;
    clear();
    sh.appendChild(head('অপেক্ষা করুন...'));
    sh.appendChild(el('p', null, 'পেমেন্ট পেজে নিয়ে যাওয়া হচ্ছে...'));
    api('/api/pay/sslcommerz/init', { amount: amount })
      .then(function (j) {
        busy = false;
        if (j && j.url) { window.location.href = j.url; }
        else { toast('সমস্যা হয়েছে, আবার চেষ্টা করুন'); stepMethod(amount); }
      })
      .catch(function (e) { busy = false; toast(e.message); stepMethod(amount); });
  }

  var ttEl = null;
  function topToast(msg) {
    if (!ttEl) { ttEl = el('div', 'pz-tt'); var ic = el('span'); ic.innerHTML = '<svg viewBox="0 0 24 24" fill="#fff"><path d="M12 1 3 5v6c0 5.5 3.8 10.7 9 12 5.2-1.3 9-6.5 9-12V5l-9-4zm1 15h-2v-2h2v2zm0-4h-2V7h2v5z"/></svg>'; ttEl.appendChild(ic); ttEl.appendChild(el('span')); document.body.appendChild(ttEl); }
    ttEl.lastChild.textContent = msg; ttEl.classList.add('on');
    clearTimeout(topToast.t); topToast.t = setTimeout(function () { ttEl.classList.remove('on'); }, 3800);
  }
  function hl(text) { return el('span', 'hl', text); }

  function stepPay(amount, m) {
    clear(); ov.classList.add('full');
    var pc = m.id === 'bkash' ? '#e2136e' : '#e11d26', pd = m.id === 'bkash' ? '#9d0a4c' : '#8b0019';
    sh.style.setProperty('--pc', pc); sh.style.setProperty('--pd', pd);
    var top = el('div', 'pz-top');
    var lgw = el('div', 'lg');
    var lg = document.querySelector('img[data-site-logo]');
    if (lg) { var im = el('img'); im.src = lg.getAttribute('src'); im.alt = ''; lgw.appendChild(im); }
    top.appendChild(lgw);
    top.appendChild(el('p', null, 'আপনার টাকা পাঠানো সম্পন্ন হয়ে গেলে ট্রানজেকশন আইডি দিয়ে ভেরিফাই করুন। সমস্যা হলে সাপোর্টে যোগাযোগ করুন, ধন্যবাদ।'));
    var x = el('button', 'py-x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.onclick = close; top.appendChild(x);
    sh.appendChild(top);
    sh.appendChild(el('div', 'pz-amt', '৳ ' + amount));

    var card = el('div', 'pz-card');
    card.appendChild(el('h2', null, 'ট্রানজেকশন আইডি দিন'));
    var trx = el('input', 'py-in'); trx.type = 'text'; trx.placeholder = 'ট্রানজেকশন আইডি (TrxID)'; trx.maxLength = 20;
    trx.autocomplete = 'off'; trx.autocapitalize = 'characters'; trx.style.textTransform = 'uppercase';
    var trxEr = el('div', 'py-er');
    var snd = el('input', 'py-in'); snd.type = 'tel'; snd.placeholder = 'যে নম্বর থেকে পাঠিয়েছেন (ঐচ্ছিক)'; snd.maxLength = 14; snd.inputMode = 'numeric';
    var sndEr = el('div', 'py-er');
    card.appendChild(trx); card.appendChild(trxEr); card.appendChild(snd); card.appendChild(sndEr);

    var ul = el('ul', 'pz-ul');
    var code = m.id === 'bkash' ? '*247#' : '*167#', NM = m.id === 'bkash' ? 'BKASH' : 'NAGAD';
    var l1 = el('li'); l1.appendChild(hl(code)); l1.appendChild(document.createTextNode(' ডায়াল করে আপনার ' + NM + ' মোবাইল মেনুতে যান অথবা ' + NM + ' অ্যাপে যান।')); ul.appendChild(l1);
    ul.appendChild(el('li', null, 'Send Money -এ ক্লিক করুন।'));
    var l2 = el('li', null, 'এই নম্বরে টাকা পাঠান।');
    var no = el('span', 'py-no', m.number);
    var cp = el('button', 'py-cp', '⧉ কপি'); cp.type = 'button';
    cp.onclick = function () {
      if (navigator.clipboard) navigator.clipboard.writeText(m.number).then(function () { toast('নম্বর কপি হয়েছে'); }, function () { toast(m.number); });
      else toast(m.number);
    };
    l2.appendChild(no); l2.appendChild(cp); ul.appendChild(l2);
    var l3 = el('li', null, 'টাকার পরিমাণঃ '); l3.appendChild(hl(String(amount))); ul.appendChild(l3);
    ul.appendChild(el('li', null, 'নিশ্চিত করে এখন আপনার ' + NM + ' মোবাইল মেনু PIN লিখুন।'));
    ul.appendChild(el('li', null, 'টাকা পাঠান এবং ট্রানজ্যাকশন আইডি কপি করুন।'));
    ul.appendChild(el('li', null, 'ট্রানজ্যাকশন আইডি লিখে ভেরিফাই চাপুন।'));
    card.appendChild(ul);
    sh.appendChild(card);

    var go = el('button', 'pz-go', 'ভেরিফাই'); go.type = 'button';
    function setErr(inp, box, msg) { inp.classList.add('bad'); box.textContent = msg; box.classList.add('on'); }
    function clrErr(inp, box) { inp.classList.remove('bad'); box.classList.remove('on'); }
    trx.addEventListener('input', function () { clrErr(trx, trxEr); });
    snd.addEventListener('input', function () { clrErr(snd, sndEr); });
    go.onclick = function () {
      if (busy) return;
      clrErr(trx, trxEr); clrErr(snd, sndEr);
      var t = trx.value.trim();
      if (t.length < 6) { setErr(trx, trxEr, 'সঠিক ট্রানজেকশন আইডি লিখুন'); trx.focus(); return; }
      if (snd.value.trim() && !/^(\+?88)?01\d{9}$/.test(snd.value.trim())) { setErr(snd, sndEr, 'নম্বরটি ঠিক নেই (01XXXXXXXXX)'); snd.focus(); return; }
      busy = true; go.disabled = true; go.textContent = 'যাচাই হচ্ছে... ১০-১৫ সেকেন্ড অপেক্ষা করুন';
      api('/api/pay/submit', { amount: amount, method: m.id, trxid: t, sender: snd.value.trim() })
        .then(function (j) { busy = false; stepDone(j && j.auto); loadWallet(); })
        .catch(function (e) {
          busy = false; go.disabled = false; go.textContent = 'ভেরিফাই';
          var msg = String(e.message || '');
          if (/আগে (জমা|ব্যবহার|রিডিম)/.test(msg)) { var dm = 'আপনার ট্রানজ্যাকশন আইডিটি ইতোমধ্যে ব্যবহার করা হয়েছে।'; setErr(trx, trxEr, dm); topToast(dm); trx.focus(); }
          else if (/ট্রানজেকশন আইডি/.test(msg)) { setErr(trx, trxEr, msg); topToast(msg); trx.focus(); }
          else if (/নম্বর/.test(msg) && /পাঠানো|সঠিক/.test(msg)) { setErr(snd, sndEr, msg); snd.focus(); }
          else topToast(msg);
        });
    };
    var back = el('button', 'pz-back', '← মেথড বদলান'); back.type = 'button'; back.onclick = function () { stepMethod(amount); };
    sh.appendChild(go); sh.appendChild(back);
  }

  function stepDone(auto) {
    clear();
    var d = el('div', 'py-ok'); d.appendChild(el('i', null, '✓'));
    d.appendChild(el('b', null, auto ? 'টাকা যোগ হয়েছে' : 'পেমেন্ট জমা হয়েছে'));
    d.appendChild(el('p', null, auto ? 'আপনার পেমেন্ট যাচাই হয়ে গেছে, টাকা ওয়ালেটে যোগ হয়েছে।' : 'আপনার পেমেন্ট যাচাই করা হচ্ছে। মিলে গেলেই টাকা নিজে থেকে ওয়ালেটে যোগ হয়ে যাবে। ভুল বা মিথ্যা ট্রানজেকশন আইডি দিলে পেমেন্ট নিজে থেকে বাতিল হয়ে যাবে।'));
    var ok = el('button', 'py-go', 'ঠিক আছে'); ok.type = 'button'; ok.onclick = close;
    d.appendChild(ok); sh.appendChild(d);
  }

  window.onAddMoney = function (d) {
    var amount = parseInt(d && d.amount, 10);
    if (!amount || amount < 10 || amount > 50000) { toast('১০ থেকে ৫০০০০ টাকার মধ্যে লিখুন'); return; }
    clear(); sh.appendChild(head('অপেক্ষা করুন...')); show();
    api('/api/pay/info').then(function (i) { info = i; stepMethod(amount); })
      .catch(function (e) { close(); toast(e.message); });
  };

  // ওয়ালেট ব্যালেন্স ও রিচার্জের তালিকা
  var statusTx = { pending: 'যাচাই হচ্ছে', approved: 'সফল', rejected: 'বাতিল' };
  function renderHist(list) {
    var box = $('payHist');
    if (!box) {
      var host = $('amView') && $('amView').querySelector('.am-box');
      if (!host) return;
      box = el('section', 'py-hs'); box.id = 'payHist';
      host.parentNode.insertBefore(box, host.nextSibling);
    }
    box.innerHTML = '';
    if (!list || !list.length) { box.style.display = 'none'; return; }
    box.style.display = '';
    box.appendChild(el('h3', null, 'সাম্প্রতিক অ্যাড মানি'));
    list.forEach(function (p) {
      var r = el('div', 'py-r'), l = el('div');
      l.appendChild(el('b', null, '৳ ' + p.amount + ' · ' + (p.method === 'bkash' ? 'bKash' : 'Nagad')));
      var dt = ''; try { dt = new Date(p.at).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) {}
      l.appendChild(el('small', null, p.trxid + (dt ? ' · ' + dt : '')));
      r.appendChild(l); r.appendChild(el('span', 'py-st ' + p.status, statusTx[p.status] || p.status));
      box.appendChild(r);
    });
  }
  function loadWallet() {
    if (!ME.loggedIn) return Promise.resolve();
    return api('/api/wallet').then(function (w) {
      if (typeof window.setProfile === 'function') {
        window.setProfile({ loggedIn: true, name: ME.name, email: ME.email, avatar: ME.picture, balance: w.balance, orders: w.orders || 0, codes: 0 });
      }
      balance = w.balance;
      renderHist(w.payments.slice(0, 5));
      if (typeof window.renderTransactions === 'function') {
        window.renderTransactions(w.payments.map(function (p) {
          return { number: p.trxid, amount: p.amount, status: p.status === 'approved' ? 'Completed' : (p.status === 'rejected' ? 'Rejected' : 'Pending') };
        }));
      }
    }).catch(function () {});
  }
  window.onRefreshBalance = loadWallet;
  loadWallet();
  window.addEventListener('hashchange', function () { if (location.hash === '#add-money') loadWallet(); });
  setInterval(function () { if (!document.hidden && location.hash === '#add-money') loadWallet(); }, 30000);

  // ---------- অর্ডার (Wallet Pay) ----------
  var VIEWS = [
    { key: 'ff', view: 'ffView', buy: 'buyBtn', inp: 'uid', grid: 'pkGrid' },
    { key: 'uid', view: 'uidView', buy: 'uidBuy', inp: 'uidInp', grid: 'uidPkGrid' },
    { key: 'wm', view: 'wmView', buy: 'wmBuy', inp: 'wmInp', grid: 'wmPkGrid' },
    { key: 'wl', view: 'wlView', buy: 'wlBuy', inp: 'wlInp', grid: 'wlPkGrid' },
    { key: 'lu', view: 'luView', buy: 'luBuy', inp: 'luInp', grid: 'luPkGrid' },
    { key: 'in', view: 'inView', buy: 'inBuy', inp: 'inInp', grid: 'inPkGrid' }
  ];
  function row(k, v) { var r = el('div', 'py-amt'); r.appendChild(el('span', null, k)); r.appendChild(el('b', null, v)); return r; }

  function confirmOrder(v, pk, uid) {
    var price = +pk.getAttribute('data-price');
    clear(); sh.appendChild(head('অর্ডার নিশ্চিত করুন')); show();
    var label = (pk.querySelector('span') || pk).textContent.trim();
    sh.appendChild(row('প্যাকেজ', label));
    sh.appendChild(row('প্লেয়ার আইডি', uid));
    sh.appendChild(amtBox(price));
    sh.appendChild(row('ওয়ালেট ব্যালেন্স', '৳ ' + balance));
    if (balance < price) {
      sh.appendChild(el('p', null, 'ওয়ালেটে ৳' + (price - balance) + ' কম আছে। আগে Add Money করুন।'));
      var am = el('button', 'py-go', 'Add Money'); am.type = 'button';
      am.onclick = function () { close(); location.hash = 'add-money'; };
      sh.appendChild(am); return;
    }
    var go = el('button', 'py-go', 'অর্ডার করুন (৳' + price + ')'); go.type = 'button';
    go.onclick = function () {
      if (busy) return; busy = true; go.disabled = true; go.textContent = 'অপেক্ষা করুন...';
      api('/api/order', { product: v.key, name: pk.getAttribute('data-name'), price: price, uid: uid })
        .then(function () {
          busy = false; loadWallet();
          clear();
          var d = el('div', 'py-ok'); d.appendChild(el('i', null, '✓'));
          d.appendChild(el('b', null, 'অর্ডার জমা হয়েছে'));
          d.appendChild(el('p', null, 'আপনার অর্ডার এখন পেন্ডিং আছে। টপ-আপ হয়ে গেলে My Orders-এ কমপ্লিট দেখাবে।'));
          var ok = el('button', 'py-go', 'My Orders দেখুন'); ok.type = 'button';
          ok.onclick = function () { close(); location.hash = 'my-orders'; };
          d.appendChild(ok); sh.appendChild(d);
        })
        .catch(function (e) { busy = false; go.disabled = false; go.textContent = 'অর্ডার করুন (৳' + price + ')'; toast(e.message); loadWallet(); });
    };
    sh.appendChild(go);
  }

  // আগের "শীঘ্রই আসছে" হ্যান্ডলারের আগেই ক্লিক ধরা হয়
  document.addEventListener('click', function (e) {
    if (!ME.loggedIn || !e.target.closest) return;
    for (var i = 0; i < VIEWS.length; i++) {
      var v = VIEWS[i];
      if (!e.target.closest('#' + v.buy)) continue;
      e.preventDefault(); e.stopImmediatePropagation();
      var root = $(v.view);
      var pk = root.querySelector('#' + v.grid + ' .pk.on');
      var inp = $(v.inp), uid = inp ? inp.value.trim() : '';
      var po = root.querySelector('.po.on');
      if (!pk) { toast('আগে একটি রিচার্জ প্যাকেজ সিলেক্ট করুন'); return; }
      if (uid.length < 6) { toast('সঠিক প্লেয়ার আইডি দিন'); if (inp) inp.focus(); return; }
      if (po && po.getAttribute('data-pay') !== 'Wallet Pay') { toast('Instant Pay এখনো চালু হয়নি, Wallet Pay সিলেক্ট করুন'); return; }
      clear(); sh.appendChild(head('অপেক্ষা করুন...')); show();
      loadWallet().then(function () { confirmOrder(v, pk, uid); });
      return;
    }
  }, true);

  // My Orders পেজ
  var OST = { pending: 'Pending', completed: 'Completed', cancelled: 'Cancelled' };
  function fdate(d) {
    try {
      return new Date(d).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }).replace(',', '').replace(/\b(am|pm)\b/i, function (m) { return m.toUpperCase(); });
    } catch (e) { return ''; }
  }
  function loadOrders() {
    if (!ME.loggedIn || typeof window.renderOrders !== 'function') return;
    api('/api/orders').then(function (j) {
      window.renderOrders(j.orders.map(function (o) {
        return { id: o.id, status: OST[o.status] || o.status, date: fdate(o.at), updated: fdate(o.done || o.at), package: o.label || o.title, price: o.price, playerId: o.uid };
      }));
    }).catch(function () {});
  }
  window.addEventListener('hashchange', function () { if (location.hash === '#my-orders') loadOrders(); });
  if (location.hash === '#my-orders') loadOrders();
  setInterval(function () { if (!document.hidden && location.hash === '#my-orders') loadOrders(); }, 30000);
})();
