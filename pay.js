// Add Money পেমেন্ট ধাপ (বিকাশ / নগদ) — server.js নিজে থেকে এই ফাইল হোম পেজে জুড়ে দেয়
(function () {
  'use strict';
  var ME = window.__ME || {};
  var info = null, busy = false;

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
        if (!r.ok) throw new Error(j.error || 'সমস্যা হয়েছে, আবার চেষ্টা করুন');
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
    '.py-go{width:100%;padding:15px;border:0;border-radius:14px;background:var(--g,linear-gradient(135deg,#3b82f6,#1d4ed8));color:#fff;font-size:16px;font-weight:800;cursor:pointer}' +
    '.py-go[disabled]{opacity:.6}' +
    '.py-bk2{border:0;background:none;color:var(--mu,#666b85);font-size:14px;margin:12px auto 0;display:block;cursor:pointer}' +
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
    sh.innerHTML = '';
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
  }

  function stepPay(amount, m) {
    sh.innerHTML = '';
    sh.appendChild(head(m.name + ' দিয়ে পেমেন্ট'));
    sh.appendChild(amtBox(amount));
    var ol = el('ol', 'py-ol');
    var code = m.id === 'bkash' ? '*247#' : '*167#';
    ol.appendChild(el('li', null, code + ' ডায়াল করে অথবা ' + m.name + ' অ্যাপ খুলে Send Money-তে যান।'));
    var li2 = el('li', null, 'এই নম্বরে টাকা পাঠান:'); li2.appendChild(el('br'));
    var no = el('span', 'py-no', m.number);
    var cp = el('button', 'py-cp', 'কপি'); cp.type = 'button';
    cp.onclick = function () {
      if (navigator.clipboard) navigator.clipboard.writeText(m.number).then(function () { toast('নম্বর কপি হয়েছে'); }, function () { toast(m.number); });
      else toast(m.number);
    };
    no.appendChild(cp); li2.appendChild(no); ol.appendChild(li2);
    ol.appendChild(el('li', null, 'ঠিক ' + amount + ' টাকা পাঠান। কম বা বেশি পাঠালে পেমেন্ট বাতিল হতে পারে।'));
    ol.appendChild(el('li', null, 'পাঠানোর পর SMS-এ পাওয়া ট্রানজেকশন আইডি (TrxID) নিচে লিখে ভেরিফাই চাপুন।'));
    sh.appendChild(ol);
    var trx = el('input', 'py-in'); trx.type = 'text'; trx.placeholder = 'ট্রানজেকশন আইডি (TrxID)'; trx.maxLength = 20;
    trx.autocomplete = 'off'; trx.autocapitalize = 'characters'; trx.style.textTransform = 'uppercase';
    var snd = el('input', 'py-in'); snd.type = 'tel'; snd.placeholder = 'যে নম্বর থেকে পাঠিয়েছেন (ঐচ্ছিক)'; snd.maxLength = 14; snd.inputMode = 'numeric';
    var go = el('button', 'py-go', 'ভেরিফাই'); go.type = 'button';
    go.onclick = function () {
      if (busy) return;
      var t = trx.value.trim();
      if (t.length < 6) { toast('সঠিক ট্রানজেকশন আইডি লিখুন'); trx.focus(); return; }
      busy = true; go.disabled = true; go.textContent = 'অপেক্ষা করুন...';
      api('/api/pay/submit', { amount: amount, method: m.id, trxid: t, sender: snd.value.trim() })
        .then(function () { busy = false; stepDone(); loadWallet(); })
        .catch(function (e) { busy = false; go.disabled = false; go.textContent = 'ভেরিফাই'; toast(e.message); });
    };
    var back = el('button', 'py-bk2', '← মেথড বদলান'); back.type = 'button'; back.onclick = function () { stepMethod(amount); };
    sh.appendChild(trx); sh.appendChild(snd); sh.appendChild(go); sh.appendChild(back);
  }

  function stepDone() {
    sh.innerHTML = '';
    var d = el('div', 'py-ok'); d.appendChild(el('i', null, '✓'));
    d.appendChild(el('b', null, 'পেমেন্ট জমা হয়েছে'));
    d.appendChild(el('p', null, 'আপনার পেমেন্ট যাচাই করা হচ্ছে। যাচাই শেষ হলেই টাকা ওয়ালেটে যোগ হয়ে যাবে।'));
    var ok = el('button', 'py-go', 'ঠিক আছে'); ok.type = 'button'; ok.onclick = close;
    d.appendChild(ok); sh.appendChild(d);
  }

  window.onAddMoney = function (d) {
    var amount = parseInt(d && d.amount, 10);
    if (!amount || amount < 10 || amount > 50000) { toast('১০ থেকে ৫০০০০ টাকার মধ্যে লিখুন'); return; }
    sh.innerHTML = ''; sh.appendChild(head('অপেক্ষা করুন...')); show();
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
    if (!ME.loggedIn) return;
    api('/api/wallet').then(function (w) {
      if (typeof window.setProfile === 'function') {
        window.setProfile({ loggedIn: true, name: ME.name, email: ME.email, avatar: ME.picture, balance: w.balance, orders: 0, codes: 0 });
      }
      renderHist(w.payments);
    }).catch(function () {});
  }
  window.onRefreshBalance = loadWallet;
  loadWallet();
  window.addEventListener('hashchange', function () { if (location.hash === '#add-money') loadWallet(); });
  setInterval(function () { if (!document.hidden && location.hash === '#add-money') loadWallet(); }, 30000);
})();
