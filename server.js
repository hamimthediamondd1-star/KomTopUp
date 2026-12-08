const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');

const GH_TOKEN = process.env['FFX-G'] || process.env.FFX_G || '';
const GH_REPO = (process.env['FFX-REPO'] || process.env.FFX_REPO || process.env.RENDER_GIT_REPO_SLUG || '').trim();
const GH_BRANCH = (process.env['FFX-BRANCH'] || process.env.FFX_BRANCH || 'ffx-data').trim();
const GH_API = (process.env.GITHUB_API_URL || 'https://api.github.com').replace(/\/$/, '');
const GH_DIR = 'ffx-data';
const USE_GH = !!GH_TOKEN;

const PORT = process.env.PORT || 3000;
const ROOT_DIR = __dirname;

const ADMIN_PASSWORD = process.env['FFX-PASS'] || process.env.FFX_PASS || '';
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT_DIR, 'data'));
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');
const SESSION_MS = 12 * 60 * 60 * 1000;
const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8'
};

const BLOCKED_NAMES = new Set(['server.js', 'package.json', 'package-lock.json', 'admin.html', 'payments.html', 'panel.html', 'uid-checker.html']);

const DEFAULT_PACKAGES = [
  { label: '200 FF LIKE- প্রতিদিন ১ আইডিতে ১বার', name: '200 FF LIKE', price: 30 },
  { label: '3000 FF LIKE- 15 দিন এ পাবেন', name: '3000 FF LIKE', price: 450 },
  { label: '6000 FF LIKE- 30 দিন এ পাবেন', name: '6000 FF LIKE', price: 900 },
  { label: '12000 FF LIKE- 60 দিন এ পাবেন', name: '12000 FF LIKE', price: 1800 }
];

const DEFAULT_BANNERS = ['default:Banner 1.jpg', 'default:Banner 2.jpg', 'default:Banner 3.jpg'];
const DEFAULT_QUICK = [
  { label: 'Telegram', url: '' },
  { label: 'Join Group', url: '' },
  { label: 'YouTube', url: '' }
];
const MAX_BANNERS = 10;

const PRODUCTS = [
  { key: 'ff',  view: 'ffView',  hash: 'ff-likes',         grid: 'pkGrid',    img: 'ffBanner' },
  { key: 'uid', view: 'uidView', hash: 'uid-topup',        grid: 'uidPkGrid', img: 'uid' },
  { key: 'wm',  view: 'wmView',  hash: 'weekly-monthly',   grid: 'wmPkGrid',  img: 'wm' },
  { key: 'wl',  view: 'wlView',  hash: 'weekly-lite',      grid: 'wlPkGrid',  img: 'wl' },
  { key: 'lu',  view: 'luView',  hash: 'level-up-pass',    grid: 'luPkGrid',  img: 'lu' },
  { key: 'in',  view: 'inView',  hash: 'indonesia-server', grid: 'inPkGrid',  img: 'in' },
  { key: 'uc',  view: 'ucView',  hash: 'uid-checker',      grid: null,        img: 'uc' }
];

const IMAGES = {
  logo:     { file: 'Main logo.jpg',          prefix: 'logo' },
  ffBanner: { file: 'FF LIKES.jpg',           prefix: 'ff-banner' },
  uid:      { file: 'UID TOPUP (BD).jpg',     prefix: 'img-uid' },
  wm:       { file: 'WEEKLYMONTHLY.jpg',      prefix: 'img-wm' },
  wl:       { file: 'WEEKLY LITE.jpg',        prefix: 'img-wl' },
  lu:       { file: 'LEVEL UP PASS.jpg',      prefix: 'img-lu' },
  in:       { file: 'INDONESIA SERVER.jpg',   prefix: 'img-in' },
  uc:       { file: 'uid checker.jpg',        prefix: 'img-uc' },
  pop:      { file: 'Notification.jpg',       prefix: 'img-pop' }
};
const IMG_KEYS = Object.keys(IMAGES);

const TEXTS = [
  { id: 'siteName', label: 'Website name', def: 'Nickname', max: 40 },
  { id: 'sec1', label: 'Home section title (top)', def: 'FREE FIRE TOPUP', max: 60, wrap: ['<em>', '</em>'] },
  { id: 'sec2', label: 'Home section title (UID Checker)', def: 'UID CHECKER', max: 60, wrap: ['<em>', '</em>'] },
  { id: 'pop', label: 'Popup message', def: 'সবথেকে কম দামে টপ করার জন্য সেরা ওয়েবসাইট\n১০০% বিশ্বস্ত ও দ্রুত ডেলিভারিতে\nঅর্ডার করুন নিশ্চিন্তে 🥰', max: 400, multi: true },
  { id: 'hours', label: 'Support hours', def: 'সকাল ৮টা থেকে রাত ১২টা', max: 60 },
  { id: 'warn', label: 'Footer warning', def: '১৮ বছরের নিচে অভিভাবকের অনুমতি ছাড়া অর্ডার করা সম্পূর্ণ নিষিদ্ধ।', max: 300, multi: true },
  { id: 'dlTitle', label: 'App download title', def: 'DOWNLOAD OUR MOBILE APP', max: 60 },
  { id: 'playUrl', label: 'Google Play link', def: '', max: 300, url: true },
  { id: 'bkashNo', label: 'bKash number (Add Money)', def: '', max: 20, noApply: true },
  { id: 'nagadNo', label: 'Nagad number (Add Money)', def: '', max: 20, noApply: true }
];

function emptyCfg() { return { logo: null, ffBanner: null, banners: null, quick: null, images: null, prod: null, texts: null }; }
let config = emptyCfg();
function imgGet(c, k) { return (k === 'logo' || k === 'ffBanner') ? c[k] : ((c.images && c.images[k]) || null); }
function imgSet(next, k, v) {
  if (k === 'logo' || k === 'ffBanner') { next[k] = v; return; }
  const m = Object.assign({}, next.images || {});
  if (v) m[k] = v; else delete m[k];
  next.images = Object.keys(m).length ? m : null;
}
function uploadedFiles(c) {
  const out = [c.logo, c.ffBanner].concat(Array.isArray(c.banners) ? c.banners : []);
  if (c.images && typeof c.images === 'object') Object.keys(c.images).forEach(function (k) { out.push(c.images[k]); });
  return out.filter(isUploaded);
}
let renderCache = null;
let cfgVersion = 0;

const SAFE_FILE = /^[a-z0-9._-]+$/i;

function sanitizePackages(list) {
  if (!Array.isArray(list)) throw new Error('প্যাকেজ লিস্ট ঠিক নেই');
  if (list.length < 1) throw new Error('কমপক্ষে ১টি প্যাকেজ রাখতে হবে');
  if (list.length > 40) throw new Error('সর্বোচ্চ ৪০টি প্যাকেজ রাখা যাবে');
  return list.map(function (p, i) {
    const label = String((p && p.label) || '').trim().slice(0, 140);
    let name = String((p && p.name) || '').trim().slice(0, 100);
    const price = Number(p && p.price);
    if (!label) throw new Error('প্যাকেজ ' + (i + 1) + ': নাম/বিবরণ ফাঁকা');
    if (!Number.isFinite(price) || price < 0 || price > 10000000) throw new Error('প্যাকেজ ' + (i + 1) + ': প্রাইস ঠিক নেই');
    if (!name) name = label;
    const o = { label: label, name: name, price: Math.round(price * 100) / 100 };
    if (p && p.off === true) o.off = true;
    return o;
  });
}

function sanitizeProd(c) {
  const o = {};
  if (!c || typeof c !== 'object') return o;
  ['name', 'title', 'pill'].forEach(function (k) { if (typeof c[k] === 'string' && c[k].trim()) o[k] = c[k].trim().slice(0, 80); });
  if (c.packages) o.packages = sanitizePackages(c.packages);
  if (Array.isArray(c.rules)) o.rules = c.rules.map(function (x) { return String(x == null ? '' : x).trim().slice(0, 300); }).filter(Boolean).slice(0, 20);
  return o;
}

function sanitizeBanners(list) {
  if (!Array.isArray(list)) throw new Error('ব্যানার লিস্ট ঠিক নেই');
  if (list.length < 1) throw new Error('কমপক্ষে ১টি ব্যানার রাখতে হবে');
  if (list.length > MAX_BANNERS) throw new Error('সর্বোচ্চ ' + MAX_BANNERS + 'টি ব্যানার রাখা যাবে');
  return list.map(function (e) {
    e = String(e);
    if (DEFAULT_BANNERS.indexOf(e) !== -1 || SAFE_FILE.test(e)) return e;
    throw new Error('ব্যানারের নাম ঠিক নেই');
  });
}

function cleanUrl(u) {
  u = String(u == null ? '' : u).trim().slice(0, 300);
  if (!u) return '';
  if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
  if (!/^https?:\/\/[^\s<>"']+$/i.test(u)) throw new Error('লিংক ঠিক নেই');
  return u;
}

function sanitizeQuick(list) {
  if (!Array.isArray(list) || list.length !== 3) throw new Error('বাটনের তথ্য ঠিক নেই');
  return list.map(function (q, i) {
    return {
      label: String((q && q.label) || '').trim().slice(0, 30) || DEFAULT_QUICK[i].label,
      url: cleanUrl(q && q.url)
    };
  });
}

function bannerSrc(e) {
  return e.indexOf('default:') === 0 ? '/' + encodeURI(e.slice(8)) : '/uploads/' + e;
}
function bannerList() { return config.banners || DEFAULT_BANNERS; }
function isUploaded(e) { return typeof e === 'string' && e.indexOf('default:') !== 0 && SAFE_FILE.test(e); }

function loadLocal() {
  config = emptyCfg();
  try {
    const j = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    if (typeof j.logo === 'string' && SAFE_FILE.test(j.logo) && fs.existsSync(path.join(UPLOAD_DIR, j.logo))) config.logo = j.logo;
    if (typeof j.ffBanner === 'string' && SAFE_FILE.test(j.ffBanner) && fs.existsSync(path.join(UPLOAD_DIR, j.ffBanner))) config.ffBanner = j.ffBanner;
    if (j.images && typeof j.images === 'object') {
      const im = {};
      IMG_KEYS.forEach(function (k) {
        const n = j.images[k];
        if (k !== 'logo' && k !== 'ffBanner' && typeof n === 'string' && SAFE_FILE.test(n) && fs.existsSync(path.join(UPLOAD_DIR, n))) im[k] = n;
      });
      if (Object.keys(im).length) config.images = im;
    }
    const pr = {};
    if (j.prod && typeof j.prod === 'object') {
      PRODUCTS.forEach(function (p) {
        if (!j.prod[p.key]) return;
        try { const c = sanitizeProd(j.prod[p.key]); if (Object.keys(c).length) pr[p.key] = c; } catch (e) {}
      });
    }
    if (j.ffPackages) { try { pr.ff = Object.assign({}, pr.ff, { packages: sanitizePackages(j.ffPackages) }); } catch (e) {} }
    if (Object.keys(pr).length) config.prod = pr;
    if (j.texts && typeof j.texts === 'object') {
      const tx = {};
      TEXTS.forEach(function (t) { if (typeof j.texts[t.id] === 'string' && j.texts[t.id].trim()) tx[t.id] = j.texts[t.id].trim().slice(0, t.max); });
      if (Object.keys(tx).length) config.texts = tx;
    }
    if (j.banners) {
      const b = sanitizeBanners(j.banners).filter(function (e) { return !isUploaded(e) || fs.existsSync(path.join(UPLOAD_DIR, e)); });
      config.banners = b.length ? b : null;
    }
    if (j.quick) config.quick = sanitizeQuick(j.quick);
  } catch (e) {}
  cfgVersion++;
  renderCache = null;
}

function writeLocalConfig(obj) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const tmp = CONFIG_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
  fs.renameSync(tmp, CONFIG_FILE);
}

const storage = { mode: USE_GH ? 'github' : 'local', ok: !USE_GH, error: null, repo: GH_REPO, branch: GH_BRANCH };
const shas = {};
let chain = Promise.resolve();
function enqueue(fn) { const run = chain.then(fn); chain = run.catch(function () {}); return run; }

function encPath(p) { return p.split('/').map(encodeURIComponent).join('/'); }
function contentsUrl(p) { return '/repos/' + GH_REPO + '/contents/' + encPath(p); }

async function gh(method, urlPath, body, accept) {
  const headers = {
    'Authorization': 'Bearer ' + GH_TOKEN,
    'Accept': accept || 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'ffx-admin'
  };
  if (body) headers['Content-Type'] = 'application/json';
  try {
    return await fetch(GH_API + urlPath, { method: method, headers: headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000) });
  } catch (e) {
    throw new Error('GitHub এর সাথে যোগাযোগ করা যাচ্ছে না, একটু পরে আবার চেষ্টা করুন');
  }
}

function ghErr(status) {
  if (status === 401) return new Error('GitHub টোকেন (FFX-G) ঠিক নেই বা মেয়াদ শেষ');
  if (status === 403) return new Error('GitHub: অনুমতি নেই বা রেট লিমিট। টোকেনে Contents → Read and write দিন');
  if (status === 404) return new Error('GitHub: repo (' + GH_REPO + ') পাওয়া যায়নি বা টোকেনের এই repo তে অ্যাক্সেস নেই');
  return new Error('GitHub সমস্যা (' + status + ')');
}

async function ensureBranch() {
  const b = await gh('GET', '/repos/' + GH_REPO + '/branches/' + encodeURIComponent(GH_BRANCH));
  if (b.ok) return;
  if (b.status !== 404) throw ghErr(b.status);

  const rp = await gh('GET', '/repos/' + GH_REPO);
  if (!rp.ok) throw ghErr(rp.status);
  const def = (await rp.json()).default_branch;
  const ref = await gh('GET', '/repos/' + GH_REPO + '/git/ref/heads/' + encodeURIComponent(def));
  if (!ref.ok) throw ghErr(ref.status);
  const sha = (await ref.json()).object.sha;
  const mk = await gh('POST', '/repos/' + GH_REPO + '/git/refs', { ref: 'refs/heads/' + GH_BRANCH, sha: sha });
  if (!mk.ok && mk.status !== 422) throw ghErr(mk.status);
}

async function ghPut(p, buf, msg) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const body = { message: msg, content: buf.toString('base64'), branch: GH_BRANCH };
    if (shas[p]) body.sha = shas[p];
    const r = await gh('PUT', contentsUrl(p), body);
    if (r.ok) { shas[p] = (await r.json()).content.sha; return; }
    if (attempt === 0 && (r.status === 409 || r.status === 422)) {
      const g = await gh('GET', contentsUrl(p) + '?ref=' + encodeURIComponent(GH_BRANCH));
      if (g.ok) shas[p] = (await g.json()).sha; else delete shas[p];
      continue;
    }
    throw ghErr(r.status);
  }
  throw new Error('GitHub এ সেভ করা যায়নি, আবার চেষ্টা করুন');
}

async function ghDelete(p, msg) {
  const g = await gh('GET', contentsUrl(p) + '?ref=' + encodeURIComponent(GH_BRANCH));
  if (g.status === 404) return;
  if (!g.ok) throw ghErr(g.status);
  const sha = (await g.json()).sha;
  const r = await gh('DELETE', contentsUrl(p), { message: msg, sha: sha, branch: GH_BRANCH });
  delete shas[p];
  if (!r.ok && r.status !== 404) throw ghErr(r.status);
}

async function ghDownload(p) {
  const r = await gh('GET', contentsUrl(p) + '?ref=' + encodeURIComponent(GH_BRANCH), null, 'application/vnd.github.raw+json');
  if (!r.ok) throw ghErr(r.status);
  return Buffer.from(await r.arrayBuffer());
}

let retryTimer = null;
async function initStorage() {
  loadLocal();
  if (!USE_GH) return;
  if (!GH_REPO) {
    storage.ok = false;
    storage.error = 'repo নাম পাওয়া যায়নি। Render Environment এ FFX-REPO = username/repo দিন';
    return;
  }
  try {
    await ensureBranch();
    const r = await gh('GET', contentsUrl(GH_DIR + '/config.json') + '?ref=' + encodeURIComponent(GH_BRANCH));
    if (r.ok) {
      const j = await r.json();
      shas[GH_DIR + '/config.json'] = j.sha;
      const remote = JSON.parse(Buffer.from(j.content, 'base64').toString('utf8'));
      fs.mkdirSync(UPLOAD_DIR, { recursive: true });
      const remoteFiles = uploadedFiles(remote);
      for (const n of remoteFiles) {
        if (typeof n === 'string' && SAFE_FILE.test(n) && !fs.existsSync(path.join(UPLOAD_DIR, n))) {
          fs.writeFileSync(path.join(UPLOAD_DIR, n), await ghDownload(GH_DIR + '/uploads/' + n));
        }
      }
      writeLocalConfig(remote);
      loadLocal();
    } else if (r.status === 404) {

      if (Object.keys(config).some(function (k) { return config[k]; })) {
        await enqueue(async function () {
          const localFiles = uploadedFiles(config);
          for (const n of localFiles) {
            await ghPut(GH_DIR + '/uploads/' + n, fs.readFileSync(path.join(UPLOAD_DIR, n)), 'Initial sync');
          }
          await ghPut(GH_DIR + '/config.json', Buffer.from(JSON.stringify(config, null, 2)), 'Initial sync');
        });
      }
    } else {
      throw ghErr(r.status);
    }
    storage.ok = true;
    storage.error = null;
  } catch (e) {
    storage.ok = false;
    storage.error = e.message || 'GitHub সংযোগ হয়নি';
    console.log('GitHub init error:', storage.error);
    if (!retryTimer) {
      retryTimer = setTimeout(function () { retryTimer = null; ready = initStorage(); }, 30000);
      retryTimer.unref();
    }
  }
}

async function commit(next, msg, add, del) {
  if (USE_GH && !storage.ok) throw new Error('GitHub এর সাথে এখনো সংযোগ হয়নি। উপরের "আবার চেষ্টা করুন" চাপুন।');
  if (USE_GH) {
    await enqueue(async function () {
      const done = [];
      try {
        for (const f of add) { await ghPut(GH_DIR + '/uploads/' + f.name, f.buf, msg); done.push(f.name); }
        await ghPut(GH_DIR + '/config.json', Buffer.from(JSON.stringify(next, null, 2)), msg);
      } catch (e) {
        for (const n of done) { try { await ghDelete(GH_DIR + '/uploads/' + n, 'Rollback'); } catch (_) {} }
        throw e;
      }
    });
  }
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  add.forEach(function (f) { fs.writeFileSync(path.join(UPLOAD_DIR, f.name), f.buf); });
  writeLocalConfig(next);
  config = next;
  cfgVersion++;
  renderCache = null;
  del.forEach(function (n) {
    removeUpload(n);
    if (USE_GH) enqueue(function () { return ghDelete(GH_DIR + '/uploads/' + n, 'Remove old image'); }).catch(function () {});
  });
}

let ready = initStorage();

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function packagesHtml(list) {
  return list.map(function (p) {
    const off = p.off === true;
    return '        <button type="button" class="pk' + (off ? ' off' : '') + '" data-name="' + esc(p.name) + '" data-price="' + esc(p.price) + '"' + (off ? ' disabled aria-disabled="true"' : '') +
      '><span>' + esc(p.label) + '</span><b>' + (off ? 'স্টক শেষ' : 'BDT ' + esc(p.price)) + '</b></button>';
  }).join('\n');
}

function unesc(s) { return String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&'); }
function stripTags(s) { return String(s).replace(/<[^>]+>/g, ''); }
function jsStr(s) { return JSON.stringify(String(s)).replace(/</g, '\\u003c'); }
function parseDefaults(html) {
  const out = {};
  PRODUCTS.forEach(function (p) {
    const d = { name: '', title: '', pill: '', packages: [], rules: [] };
    const cm = html.match(new RegExp('data-open="' + p.hash + '"[^>]*>[\\s\\S]*?<p>([\\s\\S]*?)</p>'));
    if (cm) d.name = unesc(stripTags(cm[1])).trim();
    const s = html.indexOf('<main class="wrap" id="' + p.view + '"');
    const e = s < 0 ? -1 : html.indexOf('</main>', s);
    if (s >= 0 && e > s) {
      const seg = html.slice(s, e);
      let m = seg.match(/<h[12]>([\s\S]*?)<\/h[12]>/); if (m) d.title = unesc(stripTags(m[1])).trim();
      m = seg.match(/<span class="pv-pill">(?:<svg[\s\S]*?<\/svg>)?([\s\S]*?)<\/span>/); if (m) d.pill = unesc(m[1]).trim();
      const gm = p.grid && seg.match(new RegExp('<div class="pk-grid" id="' + p.grid + '">([\\s\\S]*?)</div>'));
      if (gm) {
        const re = /<button[^>]*class="pk"[^>]*data-name="([^"]*)"[^>]*data-price="([^"]*)"[^>]*>\s*<span>([\s\S]*?)<\/span>/g; let b;
        while ((b = re.exec(gm[1]))) d.packages.push({ label: unesc(b[3]).trim(), name: unesc(b[1]), price: Number(b[2]) });
      }
      const rm = seg.match(/<ul class="rl">([\s\S]*?)<\/ul>/);
      if (rm) { const re = /<li>([\s\S]*?)<\/li>/g; let b; while ((b = re.exec(rm[1]))) d.rules.push(unesc(stripTags(b[1])).trim()); }
    }
    out[p.key] = d;
  });
  return out;
}
let defCache = { mtime: 0, v: null };
function getDefaults() {
  try {
    const f = path.join(ROOT_DIR, 'FFX.html');
    const st = fs.statSync(f);
    if (!defCache.v || defCache.mtime !== st.mtimeMs) defCache = { mtime: st.mtimeMs, v: parseDefaults(fs.readFileSync(f, 'utf8')) };
    return defCache.v;
  } catch (e) { return {}; }
}

function applyProducts(html) {
  const P = config.prod || {};
  PRODUCTS.forEach(function (p) {
    const c = P[p.key];
    if (!c) return;
    if (c.name) html = html.replace(new RegExp('(data-open="' + p.hash + '"[^>]*>[\\s\\S]*?<p>)[\\s\\S]*?(</p>)'), function (m, a, b) { return a + esc(c.name) + b; });
    const s = html.indexOf('<main class="wrap" id="' + p.view + '"');
    const e = s < 0 ? -1 : html.indexOf('</main>', s);
    if (s < 0 || e < 0) return;
    let seg = html.slice(s, e);
    if (c.title) seg = seg.replace(/(<h[12]>)[\s\S]*?(<\/h[12]>)/, function (m, a, b) { return a + esc(c.title) + b; });
    if (c.pill) seg = seg.replace(/(<span class="pv-pill">(?:<svg[\s\S]*?<\/svg>)?)[\s\S]*?(<\/span>)/, function (m, a, b) { return a + esc(c.pill) + b; });
    if (c.packages && p.grid) seg = seg.replace(new RegExp('(<div class="pk-grid" id="' + p.grid + '">)[\\s\\S]*?(</div>)'), function (m, a, b) { return a + '\n' + packagesHtml(c.packages) + '\n      ' + b; });
    if (c.rules) seg = seg.replace(/(<ul class="rl">)[\s\S]*?(<\/ul>)/, function (m, a, b) { return a + '\n' + c.rules.map(function (r) { return '        <li>' + esc(r) + '</li>'; }).join('\n') + '\n      ' + b; });
    html = html.slice(0, s) + seg + html.slice(e);
  });
  return html;
}

function applyTexts(html, inj) {
  const T = config.texts || {};
  if (T.siteName) {
    const v = esc(T.siteName);
    html = html.split('<title>Nickname</title>').join('<title>' + v + '</title>')
      .split('data-site-name>Nickname<').join('data-site-name>' + v + '<')
      .split('alt="Nickname"').join('alt="' + v + '"')
      .split("(typeof website_name !== 'undefined'").join("(window.__SITE ? window.__SITE : typeof website_name !== 'undefined'");
    inj.push('window.__SITE = ' + jsStr(T.siteName) + ';');
  }
  if (T.pop) {
    html = html.split("(typeof notification_text !== 'undefined'").join("(window.__POP ? window.__POP : typeof notification_text !== 'undefined'");
    inj.push('window.__POP = ' + jsStr(T.pop) + ';');
    html = html.replace(/(<p id="popText">)[\s\S]*?(<\/p>)/, function (m, a, b) { return a + esc(T.pop).split(/\r?\n/).join('<br>') + b; });
  }
  TEXTS.forEach(function (t) {
    if (!T[t.id] || t.noApply || t.id === 'siteName' || t.id === 'pop' || t.id === 'playUrl') return;
    const w = t.wrap || ['>', '<'];
    html = html.split(w[0] + t.def + w[1]).join(w[0] + esc(T[t.id]) + w[1]);
  });
  if (T.hours) html = html.split(TEXTS.filter(function (t) { return t.id === 'hours'; })[0].def).join(esc(T.hours));
  if (T.playUrl) html = html.replace('<a class="play" href="#">', '<a class="play" href="' + esc(T.playUrl) + '" target="_blank" rel="noopener noreferrer">');
  return html;
}

function applySiteConfig(html) {
  const inj = [];

  if (config.banners) {
    const slides = config.banners.map(function (e, i) {
      return '      <div class="slide"><img src="' + esc(bannerSrc(e)) + '" alt="Free Fire Topup Offer Banner ' + (i + 1) + '" draggable="false" decoding="async"></div>';
    }).join('\n');
    const dots = config.banners.map(function (e, i) { return '<i' + (i === 0 ? ' class="on"' : '') + '></i>'; }).join('');
    html = html.replace(/(<div class="track" id="track">)[\s\S]*?(<\/div>\s*<div class="dots" id="dots">)[\s\S]*?(<\/div>)/, function (m, a, b, c) {
      return a + '\n' + slides + '\n    ' + b + dots + c;
    });
  }

  if (config.quick) {
    const icons = ['tg', 'grp', 'yt'], keys = ['telegram-channel', 'telegram-group', 'youtube-channel'], small = ['Support', 'Group', 'Channel'];
    const items = config.quick.map(function (x, i) {
      return '    <a class="q" href="#" data-link="' + keys[i] + '"><span class="ic"><svg class="f"><use href="#' + icons[i] + '"/></svg></span><span><small>' + small[i] + '</small><b>' + esc(x.label) + '</b></span></a>';
    }).join('\n');
    html = html.replace(/(<div class="quick">)[\s\S]*?(<\/div>)/, function (m, a, b) { return a + '\n' + items + '\n  ' + b; });
    const L = { tgCh: config.quick[0].url, tgGrp: config.quick[1].url, yt: config.quick[2].url };
    if (L.tgCh || L.tgGrp || L.yt) {
      inj.push('window.__LINKS = ' + JSON.stringify(L).replace(/</g, '\\u003c') + ';');
      html = html.split("bindLinks('[data-link=\"telegram-channel\"]', validTgCh);").join("bindLinks('[data-link=\"telegram-channel\"]', (window.__LINKS && window.__LINKS.tgCh) || validTgCh);");
      html = html.split("bindLinks('[data-link=\"telegram-group\"]', validTgGrp);").join("bindLinks('[data-link=\"telegram-group\"]', (window.__LINKS && window.__LINKS.tgGrp) || validTgGrp);");
      html = html.split("bindLinks('[data-link=\"youtube-channel\"]', validYtCh);").join("bindLinks('[data-link=\"youtube-channel\"]', (window.__LINKS && window.__LINKS.yt) || validYtCh);");
    }
  }
  html = applyProducts(html);
  html = applyTexts(html, inj);
  if (inj.length) html = html.replace('window.ACCOUNT_CONFIG = window.ACCOUNT_CONFIG || {};', function (m) { return m + '\n' + inj.join('\n'); });
  const bi = html.lastIndexOf('</body>');
  let payVer = '1';
  try { payVer = String(Math.floor(fs.statSync(path.join(ROOT_DIR, 'pay.js')).mtimeMs)); } catch (e) {}
  if (bi >= 0) html = html.slice(0, bi) + '<script src="/pay.js?v=' + payVer + '"></script>\n' + html.slice(bi);
  return html;
}

function getHomePage(cb) {
  const file = path.join(ROOT_DIR, 'FFX.html');
  fs.stat(file, function (err, st) {
    if (err || !st.isFile()) return cb(null);
    let payM = 0;
    try { payM = fs.statSync(path.join(ROOT_DIR, 'pay.js')).mtimeMs; } catch (e) {}
    if (renderCache && renderCache.mtime === st.mtimeMs && renderCache.payM === payM && renderCache.cfgVersion === cfgVersion) return cb(renderCache);
    fs.readFile(file, 'utf8', function (e2, html) {
      if (e2) return cb(null);
      IMG_KEYS.forEach(function (k) {
        const f = imgGet(config, k);
        if (f) html = html.split(IMAGES[k].file).join('/uploads/' + f);
      });
      html = applySiteConfig(html);
      const raw = Buffer.from(html, 'utf8');
      zlib.gzip(raw, function (e3, gz) {
        renderCache = { mtime: st.mtimeMs, payM: payM, cfgVersion: cfgVersion, raw: raw, gz: e3 ? null : gz };
        cb(renderCache);
      });
    });
  });
}

function sendHome(req, res) {
  getHomePage(function (page) {
    if (!page) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 Not Found');
    }
    const headers = {
      'Content-Type': MIME_TYPES['.html'],
      'Cache-Control': 'no-cache',
      'Access-Control-Allow-Origin': '*',
      'Vary': 'Accept-Encoding'
    };
    const wantsGzip = page.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    if (wantsGzip) headers['Content-Encoding'] = 'gzip';
    res.writeHead(200, headers);
    res.end(wantsGzip ? page.gz : page.raw);
  });
}

const SECRET = crypto.createHash('sha256').update('ffx-admin-secret:' + ADMIN_PASSWORD).digest();

function safeEq(a, b) {
  const A = crypto.createHash('sha256').update(String(a)).digest();
  const B = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(A, B);
}
function sign(exp) { return crypto.createHmac('sha256', SECRET).update(String(exp)).digest('hex'); }
function makeToken() { const exp = Date.now() + SESSION_MS; return { token: exp + '.' + sign(exp), expires: exp }; }
function checkToken(t) {
  if (!ADMIN_PASSWORD || typeof t !== 'string') return false;
  const parts = t.split('.');
  if (parts.length !== 2 || !/^\d+$/.test(parts[0])) return false;
  if (Number(parts[0]) < Date.now()) return false;
  if (Number(parts[0]) - SESSION_MS < revokedBefore) return false;
  return safeEq(parts[1], sign(parts[0]));
}
function isAuthed(req) {
  const h = req.headers['authorization'] || '';
  return checkToken(h.startsWith('Bearer ') ? h.slice(7).trim() : '');
}

const LOCK_MS = 15 * 60 * 1000;
const fails = new Map();
let globalFails = { n: 0, first: Date.now() };
// X-Forwarded-For এর বাম দিকের মান ক্লায়েন্ট নিজে বানিয়ে পাঠাতে পারে, তাই ডান দিক থেকে গোনা হয়।
// Render এর সামনে কয়টা প্রক্সি আছে তা TRUST_PROXY_HOPS এ দিন (ডিফল্ট ১)।
const PROXY_HOPS = Math.max(1, parseInt(process.env.TRUST_PROXY_HOPS, 10) || 1);
function clientIp(req) {
  const parts = String(req.headers['x-forwarded-for'] || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  if (parts.length) return parts[Math.max(0, parts.length - PROXY_HOPS)];
  return req.socket.remoteAddress || 'unknown';
}
let revokedBefore = 0;
function lockedFor(ip) {
  const now = Date.now();
  if (now - globalFails.first > LOCK_MS) globalFails = { n: 0, first: now };
  if (globalFails.n >= 100) return LOCK_MS - (now - globalFails.first);
  const f = fails.get(ip);
  if (!f) return 0;
  if (now - f.first > LOCK_MS) { fails.delete(ip); return 0; }
  return f.n >= 5 ? LOCK_MS - (now - f.first) : 0;
}
function recordFail(ip) {
  const f = fails.get(ip);
  if (!f || Date.now() - f.first > LOCK_MS) fails.set(ip, { n: 1, first: Date.now() });
  else f.n++;
  globalFails.n++;
}
setInterval(function () {
  const now = Date.now();
  fails.forEach(function (v, k) { if (now - v.first > LOCK_MS) fails.delete(k); });
  playerHits.forEach(function (v, k) { if (now - v.t > 60000) playerHits.delete(k); });
}, 5 * 60 * 1000).unref();

function sendJson(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

function readBody(req, limit) {
  return new Promise(function (resolve, reject) {
    let size = 0; const chunks = [];
    req.on('data', function (c) {
      size += c.length;
      if (size > limit) { reject(new Error('too_large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', function () { resolve(Buffer.concat(chunks).toString('utf8')); });
    req.on('error', reject);
  });
}

async function readJson(req, limit) {
  const txt = await readBody(req, limit || 64 * 1024);
  try { return JSON.parse(txt || '{}'); } catch (e) { throw new Error('bad_json'); }
}

function currentView() {
  const defs = getDefaults();
  const images = {};
  IMG_KEYS.forEach(function (k) {
    const f = imgGet(config, k);
    images[k] = { src: f ? '/uploads/' + f : null, def: '/' + IMAGES[k].file, custom: !!f };
  });
  const P = config.prod || {}, T = config.texts || {};
  return {
    images: images,
    products: PRODUCTS.map(function (p) {
      const c = P[p.key] || {}, d = defs[p.key] || { name: '', title: '', pill: '', packages: [], rules: [] };
      return {
        key: p.key, img: p.img, hasGrid: !!p.grid, hasRules: d.rules.length > 0 || !!c.rules,
        name: c.name || d.name, title: c.title || d.title, pill: c.pill || d.pill,
        packages: c.packages || d.packages, rules: c.rules || d.rules,
        defaults: d, anyCustom: Object.keys(c).length > 0,
        custom: { packages: !!c.packages, rules: !!c.rules }
      };
    }),
    texts: TEXTS.map(function (t) {
      return { id: t.id, label: t.label, def: t.def, value: T[t.id] || t.def, custom: !!T[t.id], multi: !!t.multi, url: !!t.url, max: t.max };
    }),
    banners: bannerList().map(function (e) { return { id: e, src: bannerSrc(e), isDefault: !isUploaded(e) }; }),
    bannersCustom: !!config.banners,
    quick: config.quick || DEFAULT_QUICK,
    quickCustom: !!config.quick,
    maxBanners: MAX_BANNERS,
    storage: { mode: storage.mode, ok: storage.ok, error: storage.error, repo: storage.repo, branch: storage.branch },
    persistent: USE_GH || !!process.env.DATA_DIR
  };
}

function detectImage(buf) {
  if (buf.length > 12 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47) return 'png';
  if (buf.length > 3 && buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) return 'jpg';
  if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

function removeUpload(name) {
  if (name && SAFE_FILE.test(name)) fs.unlink(path.join(UPLOAD_DIR, name), function () {});
}


// =======================================================
// GOOGLE LOGIN (ডাটাবেস ছাড়া, সাইন করা কুকি দিয়ে)
// Render Environment: GOOGLE-ID (বা GOOGLE_ID), GOOGLE-SECRET (বা GOOGLE_SECRET), SESSION_SECRET (কমপক্ষে ১৬ অক্ষর)
// =======================================================
const G_ID = (process.env['GOOGLE-ID'] || process.env.GOOGLE_ID || '').trim();
const G_SECRET = (process.env['GOOGLE-SECRET'] || process.env.GOOGLE_SECRET || '').trim();
const SESSION_SECRET = String(process.env.SESSION_SECRET || process.env['SESSION-SECRET'] || '').trim();
const GOOGLE_READY = !!(G_ID && G_SECRET && SESSION_SECRET.length >= 16);
const G_AUTH_URL = process.env.GOOGLE_AUTH_URL || 'https://accounts.google.com/o/oauth2/v2/auth';
const G_TOKEN_URL = process.env.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token';
const USER_KEY = crypto.createHash('sha256').update('ffx-user:' + SESSION_SECRET).digest();
const USER_COOKIE = 'ffx_u';
const STATE_COOKIE = 'ffx_g';
const USER_SESSION_S = 30 * 24 * 60 * 60;

function b64u(buf) { return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function fromB64u(s) { return Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64'); }
function userSig(payload) { return crypto.createHmac('sha256', USER_KEY).update(payload).digest('hex'); }

function parseCookies(req) {
  const o = {};
  String(req.headers.cookie || '').split(';').forEach(function (p) {
    const i = p.indexOf('=');
    if (i < 0) return;
    const k = p.slice(0, i).trim();
    if (!k) return;
    try { o[k] = decodeURIComponent(p.slice(i + 1).trim()); } catch (e) {}
  });
  return o;
}
function isHttps(req) { return req.headers['x-forwarded-proto'] === 'https' || !!req.socket.encrypted; }
function addCookie(req, res, name, val, maxAge) {
  const parts = [name + '=' + encodeURIComponent(val), 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=' + maxAge];
  if (isHttps(req)) parts.push('Secure');
  const prev = res.getHeader('Set-Cookie');
  res.setHeader('Set-Cookie', (prev ? [].concat(prev) : []).concat(parts.join('; ')));
}

function makeUserToken(u) {
  const payload = b64u(JSON.stringify({ s: u.sub, n: u.name, e: u.email, p: u.picture, x: Date.now() + USER_SESSION_S * 1000 }));
  return payload + '.' + userSig(payload);
}
function getUser(req) {
  if (!GOOGLE_READY) return null;
  const t = parseCookies(req)[USER_COOKIE];
  if (typeof t !== 'string') return null;
  const parts = t.split('.');
  if (parts.length !== 2 || !safeEq(parts[1], userSig(parts[0]))) return null;
  try {
    const d = JSON.parse(fromB64u(parts[0]).toString('utf8'));
    if (!d || !d.s || !(d.x > Date.now())) return null;
    return { sub: String(d.s), name: String(d.n || ''), email: String(d.e || ''), picture: String(d.p || '') };
  } catch (e) { return null; }
}

function baseUrl(req) {
  const env = (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || '').trim().replace(/\/+$/, '');
  if (env) return env;
  return (isHttps(req) ? 'https' : 'http') + '://' + (req.headers.host || 'localhost');
}
function redirect(res, loc) { res.writeHead(302, { 'Location': loc, 'Cache-Control': 'no-store' }); res.end(); }
function loginFail(req, res, why) {
  console.log('Google login failed:', why);
  addCookie(req, res, STATE_COOKIE, '', 0);
  redirect(res, '/?login=failed#login');
}

async function handleAuth(req, res, pathname) {
  if (req.method !== 'GET') return send404(res);
  if (pathname === '/auth/google') {
    if (!GOOGLE_READY) return loginFail(req, res, 'not configured (GOOGLE-ID / GOOGLE-SECRET / SESSION_SECRET)');
    const state = b64u(crypto.randomBytes(16));
    const verifier = b64u(crypto.randomBytes(32));
    const challenge = b64u(crypto.createHash('sha256').update(verifier).digest());
    addCookie(req, res, STATE_COOKIE, state + '.' + verifier, 600);
    const q = new URLSearchParams({
      client_id: G_ID, redirect_uri: baseUrl(req) + '/auth/google/callback', response_type: 'code',
      scope: 'openid email profile', state: state, code_challenge: challenge, code_challenge_method: 'S256', prompt: 'select_account'
    });
    return redirect(res, G_AUTH_URL + '?' + q.toString());
  }
  if (pathname === '/auth/google/callback') {
    if (!GOOGLE_READY) return loginFail(req, res, 'not configured');
    const url = new URL(req.url, 'http://x');
    const code = url.searchParams.get('code'), state = url.searchParams.get('state');
    const saved = String(parseCookies(req)[STATE_COOKIE] || '').split('.');
    if (url.searchParams.get('error')) return loginFail(req, res, 'google error: ' + url.searchParams.get('error'));
    if (!code || !state || saved.length !== 2 || !safeEq(saved[0], state)) return loginFail(req, res, 'state mismatch');
    try {
      const r = await fetch(G_TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code: code, client_id: G_ID, client_secret: G_SECRET, redirect_uri: baseUrl(req) + '/auth/google/callback',
          grant_type: 'authorization_code', code_verifier: saved[1]
        }).toString(),
        signal: AbortSignal.timeout(15000)
      });
      const tok = await r.json();
      if (!r.ok || !tok.id_token) return loginFail(req, res, 'token exchange: ' + (tok.error || r.status) + ' ' + (tok.error_description || ''));
      const p = JSON.parse(fromB64u(String(tok.id_token).split('.')[1] || '').toString('utf8'));
      const issOk = p.iss === 'https://accounts.google.com' || p.iss === 'accounts.google.com';
      if (!issOk || p.aud !== G_ID || !(p.exp * 1000 > Date.now()) || !p.sub) return loginFail(req, res, 'bad id_token claims');
      if (p.email && p.email_verified === false) return loginFail(req, res, 'email not verified');
      const user = {
        sub: String(p.sub),
        name: String(p.name || (p.email ? p.email.split('@')[0] : 'User')).slice(0, 60),
        email: String(p.email || '').slice(0, 120),
        picture: /^https:\/\//.test(p.picture || '') ? String(p.picture).slice(0, 300) : ''
      };
      addCookie(req, res, USER_COOKIE, makeUserToken(user), USER_SESSION_S);
      addCookie(req, res, STATE_COOKIE, '', 0);
      return redirect(res, '/');
    } catch (e) {
      return loginFail(req, res, 'exception: ' + (e && e.message));
    }
  }
  return send404(res);
}

const PLAYER_API = process.env.UID_API_URL || 'https://auraffxserverinfocheckerapi.onrender.com/api/player?uid=';
const playerCache = new Map();
const playerHits = new Map();
let playerGlobal = { n: 0, t: Date.now() };

async function handlePlayer(req, res) {
  const uid = String(new URL(req.url, 'http://x').searchParams.get('uid') || '').trim();
  if (!/^\d{6,15}$/.test(uid)) return sendJson(res, 400, { success: false, error: 'সঠিক প্লেয়ার আইডি দিন (শুধু সংখ্যা, ৬–১৫ ডিজিট)' });
  const now = Date.now();
  if (now - playerGlobal.t > 60000) playerGlobal = { n: 0, t: now };
  const key = clientIp(req) || 'x';
  const h = playerHits.get(key);
  if (!h || now - h.t > 60000) playerHits.set(key, { n: 1, t: now }); else h.n++;
  if (++playerGlobal.n > 600 || playerHits.get(key).n > 60) return sendJson(res, 429, { error: 'অনেক বেশি চেক হয়েছে, একটু পরে চেষ্টা করুন' });
  const hit = playerCache.get(uid);
  if (hit && now - hit.t < 60000) return sendJson(res, 200, hit.d);
  // একই UID এর জন্য একসাথে একাধিক রিকোয়েস্ট এলে উপরের API তে একবারই যাবে
  let job = playerInflight.get(uid);
  if (!job) {
    job = fetchPlayer(uid).finally(function () { playerInflight.delete(uid); });
    playerInflight.set(uid, job);
  }
  const out = await job;
  if (out.code === 200) {
    if (playerCache.size > 500) playerCache.clear();
    playerCache.set(uid, { t: Date.now(), d: out.d });
  }
  return sendJson(res, out.code, out.d);
}

const playerInflight = new Map();
async function fetchPlayer(uid) {
  let r, d = null;
  try {
    r = await fetch(PLAYER_API + encodeURIComponent(uid), { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(55000) });
  } catch (e) {
    return { code: 504, d: { success: false, error: 'প্লেয়ার সার্ভার সাড়া দিচ্ছে না, একটু পরে আবার চেষ্টা করুন' } };
  }
  try { d = await r.json(); } catch (e) {}
  const pl = d && (d.player || d);
  const name = pl && (pl.name || pl.nickname);
  const failed = !r.ok || !d || d.success === false || (pl && pl.success === false) || !name;
  if (!failed) return { code: 200, d: d };
  if (r.status === 429) return { code: 429, d: { success: false, error: 'অনেক বেশি চেক হয়েছে, কয়েক সেকেন্ড পরে চেষ্টা করুন' } };
  if (r.status >= 500 && !d) return { code: 502, d: { success: false, error: 'প্লেয়ার সার্ভার সাড়া দিচ্ছে না, একটু পরে আবার চেষ্টা করুন' } };
  const up = String((d && (d.error || (d.player && d.player.error) || d.message)) || '');
  const msg = /invalid/i.test(up) ? 'UID ঠিক নেই। Free Fire UID সাধারণত ৮–১১ সংখ্যার হয়।' : 'এই UID এর কোনো প্লেয়ার পাওয়া যায়নি';
  return { code: 404, d: { success: false, error: msg, detail: up.slice(0, 200) } };
}



// ---------- অ্যাডমিন Telegram নোটিফিকেশন (Render Environment: TG_BOT_TOKEN, TG_CHAT_ID) ----------
const TG_TOKEN = String(process.env.TG_BOT_TOKEN || process.env['TG-BOT-TOKEN'] || '').trim();
const TG_CHAT = String(process.env.TG_CHAT_ID || process.env['TG-CHAT-ID'] || '').trim();
function notifyTg(text, buttons) {
  if (!TG_TOKEN || !TG_CHAT) return;
  try {
    const payload = { chat_id: TG_CHAT, text: String(text).slice(0, 900), disable_web_page_preview: true };
    if (buttons && buttons.length) payload.reply_markup = { inline_keyboard: buttons };
    fetch('https://api.telegram.org/bot' + TG_TOKEN + '/sendMessage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000)
    }).catch(function () {});
  } catch (e) {}
}

// ---------- হোম পেজের "Latest Orders" (পাবলিক, নাম মাস্ক করা, UID দেখানো হয় না) ----------
let latestCache = { t: 0, d: null };
function maskName(n) {
  return String(n || 'User').trim().split(/\s+/).slice(0, 2).map(function (w) {
    const a = Array.from(w);
    return a.length <= 2 ? a.join('') : a.slice(0, 2).join('') + '***';
  }).join(' ');
}
async function handleLatestOrders(req, res) {
  if (!pool) return sendJson(res, 200, { orders: [] });
  const now = Date.now();
  if (latestCache.d && now - latestCache.t < 20000) return sendJson(res, 200, latestCache.d);
  try {
    await dbReady();
    const r = await pool.query("SELECT name, product_title, pkg_name, pkg_label, price, status, created_at FROM orders WHERE status IN ('completed','cancelled','pending') ORDER BY id DESC LIMIT 12");
    const d = { orders: r.rows.map(function (x) {
      return { name: maskName(x.name), item: [x.product_title, x.pkg_name || x.pkg_label].filter(Boolean).join(' · ').slice(0, 60), price: Number(x.price), status: x.status, at: x.created_at };
    }) };
    latestCache = { t: now, d: d };
    return sendJson(res, 200, d);
  } catch (e) {
    return sendJson(res, 200, { orders: [] });
  }
}


// ---------- পাবলিক স্টক সংখ্যা (শুধু যে প্যাকেজে ভাউচার যোগ করা আছে) ----------
let stockCache = { t: 0, d: null };
async function handleStock(req, res) {
  if (!pool) return sendJson(res, 200, { stock: {} });
  const now = Date.now();
  if (stockCache.d && now - stockCache.t < 8000) return sendJson(res, 200, stockCache.d);
  try {
    await dbReady();
    const r = await pool.query("SELECT product, pkg_name, count(*) FILTER (WHERE status='free')::int AS free FROM vouchers GROUP BY product, pkg_name");
    const stock = {};
    r.rows.forEach(function (x) {
      const p = PRODUCTS.filter(function (q) { return q.key === x.product; })[0];
      if (!p || !p.grid) return;
      (stock[p.grid] = stock[p.grid] || {})[x.pkg_name] = x.free;
    });
    const d = { stock: stock };
    stockCache = { t: now, d: d };
    return sendJson(res, 200, d);
  } catch (e) {
    return sendJson(res, 200, { stock: {} });
  }
}

async function handleApi(req, res, pathname) {
  try {
    if (req.method === 'GET' && pathname === '/api/player') return await handlePlayer(req, res);
    if (pathname === '/api/sms-hook') return await handleSms(req, res);
    if (pathname === '/api/tg-hook') return await handleTgHook(req, res);
    if (req.method === 'GET' && pathname === '/api/latest-orders') return await handleLatestOrders(req, res);
    if (req.method === 'GET' && pathname === '/api/stock') return await handleStock(req, res);
    if (['/api/wallet', '/api/pay/info', '/api/pay/submit', '/api/order', '/api/orders'].indexOf(pathname) !== -1) return await handlePay(req, res, pathname);
    if (req.method === 'POST' && pathname === '/api/pay/sslcommerz/init') return await handleSslczInit(req, res);
    if (req.method === 'POST' && pathname === '/api/pay/sslcommerz/ipn') return await handleSslczIpn(req, res);
    if (pathname === '/api/pay/sslcommerz/callback') {
      const st = new URL(req.url, 'http://x').searchParams.get('status');
      return handleSslczCallback(req, res, st);
    }
    if (req.method === 'POST' && pathname === '/api/logout') {
      addCookie(req, res, USER_COOKIE, '', 0);
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === 'POST' && pathname === '/api/admin/login') {
      if (!ADMIN_PASSWORD) return sendJson(res, 503, { error: 'Render এ FFX-PASS সেট করা নেই। Environment এ FFX-PASS যোগ করে আবার Deploy করুন।' });
      const ip = clientIp(req);
      const wait = lockedFor(ip);
      if (wait > 0) return sendJson(res, 429, { error: 'অনেকবার ভুল হয়েছে। ' + Math.ceil(wait / 60000) + ' মিনিট পরে আবার চেষ্টা করুন।' });
      const body = await readJson(req, 4096);
      if (typeof body.password === 'string' && safeEq(body.password, ADMIN_PASSWORD)) {
        fails.delete(ip);
        const t = makeToken();
        return sendJson(res, 200, { token: t.token, expires: t.expires });
      }
      recordFail(ip);
      await new Promise(function (r) { setTimeout(r, 500); });
      return sendJson(res, 401, { error: 'পাসওয়ার্ড ঠিক নেই' });
    }

    if (!pathname.startsWith('/api/admin/')) return sendJson(res, 404, { error: 'Not found' });
    if (!isAuthed(req)) return sendJson(res, 401, { error: 'লগইন করুন' });

    if (req.method === 'POST' && pathname === '/api/admin/logout') {
      revokedBefore = Date.now();
      return sendJson(res, 200, { ok: true });
    }

    if (['/api/admin/payments', '/api/admin/payment', '/api/admin/orders', '/api/admin/order', '/api/admin/sms', '/api/admin/phone-events', '/api/admin/wallets', '/api/admin/vouchers', '/api/admin/user', '/api/admin/wallet-adjust', '/api/admin/block', '/api/admin/stats'].indexOf(pathname) !== -1) return await handleAdminPay(req, res, pathname);

    if (req.method === 'GET' && pathname === '/api/admin/config') {
      return sendJson(res, 200, currentView());
    }

    if (req.method === 'POST' && pathname === '/api/admin/packages') {
      const body = await readJson(req, 128 * 1024);
      const cur = Object.assign({}, (config.prod || {}).ff, { packages: body.packages });
      const prod = Object.assign({}, config.prod, { ff: sanitizeProd(cur) });
      await commit(Object.assign({}, config, { prod: prod }), 'Update FF Like packages', [], []);
      return sendJson(res, 200, currentView());
    }

    if (req.method === 'POST' && pathname === '/api/admin/product') {
      const body = await readJson(req, 128 * 1024);
      const p = PRODUCTS.filter(function (x) { return x.key === body.key; })[0];
      if (!p) return sendJson(res, 400, { error: 'প্রোডাক্ট পাওয়া যায়নি' });
      const patch = (body.patch && typeof body.patch === 'object') ? body.patch : {};
      const cur = Object.assign({}, (config.prod || {})[p.key]);
      ['name', 'title', 'pill', 'packages', 'rules'].forEach(function (f) {
        if (!(f in patch)) return;
        if (patch[f] === null || patch[f] === '') delete cur[f]; else cur[f] = patch[f];
      });
      const clean = sanitizeProd(cur);
      const prod = Object.assign({}, config.prod);
      if (Object.keys(clean).length) prod[p.key] = clean; else delete prod[p.key];
      await commit(Object.assign({}, config, { prod: Object.keys(prod).length ? prod : null }), 'Update product ' + p.key, [], []);
      return sendJson(res, 200, currentView());
    }

    if (req.method === 'POST' && pathname === '/api/admin/texts') {
      const body = await readJson(req, 32 * 1024);
      const T = Object.assign({}, config.texts);
      Object.keys(body.texts || {}).forEach(function (id) {
        const t = TEXTS.filter(function (x) { return x.id === id; })[0];
        if (!t) throw new Error('ভুল ফিল্ড');
        let v = String(body.texts[id] == null ? '' : body.texts[id]).trim().slice(0, t.max);
        if (t.url) v = cleanUrl(v);
        if (v) T[id] = v; else delete T[id];
      });
      await commit(Object.assign({}, config, { texts: Object.keys(T).length ? T : null }), 'Update texts', [], []);
      return sendJson(res, 200, currentView());
    }

    if (req.method === 'POST' && pathname === '/api/admin/upload') {
      const body = await readJson(req, Math.ceil(MAX_UPLOAD_BYTES * 1.4) + 1024);
      if (IMG_KEYS.indexOf(body.kind) === -1) return sendJson(res, 400, { error: 'ভুল ধরন' });
      const kind = IMAGES[body.kind];
      const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(body.dataUrl || ''));
      if (!m) return sendJson(res, 400, { error: 'শুধু PNG, JPG বা WEBP ছবি দিন' });
      const buf = Buffer.from(m[2], 'base64');
      if (buf.length > MAX_UPLOAD_BYTES) return sendJson(res, 413, { error: 'ছবি ৩MB এর বেশি বড়' });
      const ext = detectImage(buf);
      if (!ext) return sendJson(res, 400, { error: 'ছবিটা ঠিক নেই' });
      const fname = kind.prefix + '-' + Date.now() + '.' + ext;
      const old = imgGet(config, body.kind);
      const next = Object.assign({}, config);
      imgSet(next, body.kind, fname);
      await commit(next, 'Update ' + kind.prefix, [{ name: fname, buf: buf }], old ? [old] : []);
      return sendJson(res, 200, currentView());
    }

    if (req.method === 'POST' && pathname === '/api/admin/quick') {
      const body = await readJson(req, 8 * 1024);
      const next = Object.assign({}, config, { quick: sanitizeQuick(body.items) });
      await commit(next, 'Update quick buttons', [], []);
      return sendJson(res, 200, currentView());
    }

    if (req.method === 'POST' && pathname === '/api/admin/banner') {
      const body = await readJson(req, Math.ceil(MAX_UPLOAD_BYTES * 1.4) + 1024);
      const act = body.action;
      const list = bannerList().slice();
      const add = [], del = [];
      const idx = Number(body.index);
      const readImg = function () {
        const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(body.dataUrl || ''));
        if (!m) throw new Error('শুধু PNG, JPG বা WEBP ছবি দিন');
        const buf = Buffer.from(m[2], 'base64');
        if (buf.length > MAX_UPLOAD_BYTES) throw new Error('ছবি ৩MB এর বেশি বড়');
        const ext = detectImage(buf);
        if (!ext) throw new Error('ছবিটা ঠিক নেই');
        return { name: 'banner-' + Date.now() + '-' + Math.floor(Math.random() * 10000) + '.' + ext, buf: buf };
      };
      const okIdx = function (i) { return Number.isInteger(i) && i >= 0 && i < list.length; };
      if (act === 'add') {
        if (list.length >= MAX_BANNERS) throw new Error('সর্বোচ্চ ' + MAX_BANNERS + 'টি ব্যানার রাখা যাবে');
        const f = readImg(); add.push(f); list.push(f.name);
      } else if (act === 'replace') {
        if (!okIdx(idx)) throw new Error('ব্যানার পাওয়া যায়নি');
        const f = readImg(); add.push(f);
        const old = list[idx]; list[idx] = f.name;
        if (isUploaded(old)) del.push(old);
      } else if (act === 'delete') {
        if (list.length <= 1) throw new Error('কমপক্ষে ১টি ব্যানার রাখতে হবে');
        if (!okIdx(idx)) throw new Error('ব্যানার পাওয়া যায়নি');
        const old = list.splice(idx, 1)[0];
        if (isUploaded(old)) del.push(old);
      } else if (act === 'move') {
        const to = idx + (body.dir === 'up' ? -1 : 1);
        if (!okIdx(idx) || to < 0 || to >= list.length) throw new Error('সরানো যাচ্ছে না');
        const t = list[idx]; list[idx] = list[to]; list[to] = t;
      } else {
        throw new Error('ভুল কাজ');
      }
      const next = Object.assign({}, config, { banners: list });
      await commit(next, 'Update banners', add, del);
      return sendJson(res, 200, currentView());
    }

    if (req.method === 'POST' && pathname === '/api/admin/reset') {
      const body = await readJson(req, 4096);
      const next = Object.assign({}, config);
      let del = [];
      if (body.kind === 'packages' || body.kind === 'product') {
        const key = body.kind === 'packages' ? 'ff' : body.key;
        const prod = Object.assign({}, config.prod);
        if (body.kind === 'packages') { const c = Object.assign({}, prod.ff); delete c.packages; if (Object.keys(c).length) prod.ff = c; else delete prod.ff; }
        else delete prod[key];
        next.prod = Object.keys(prod).length ? prod : null;
      } else if (body.kind === 'text') {
        const T = Object.assign({}, config.texts); delete T[body.id];
        next.texts = Object.keys(T).length ? T : null;
      } else if (body.kind === 'quick') {
        next.quick = null;
      } else if (body.kind === 'banners') {
        del = (config.banners || []).filter(isUploaded);
        next.banners = null;
      } else {
        if (IMG_KEYS.indexOf(body.kind) === -1) return sendJson(res, 400, { error: 'ভুল ধরন' });
        const old = imgGet(config, body.kind);
        if (old) del = [old];
        imgSet(next, body.kind, null);
      }
      await commit(next, 'Reset ' + String(body.kind), [], del);
      return sendJson(res, 200, currentView());
    }

    if (req.method === 'POST' && pathname === '/api/admin/resync') {
      ready = initStorage();
      await ready;
      return sendJson(res, 200, currentView());
    }

    return sendJson(res, 404, { error: 'Not found' });
  } catch (e) {
    if (e && e.message === 'too_large') return sendJson(res, 413, { error: 'ডাটা অনেক বড়' });
    if (e && e.message === 'bad_json') return sendJson(res, 400, { error: 'ভুল ডাটা' });
    return sendJson(res, 400, { error: (e && e.message) || 'কিছু একটা সমস্যা হয়েছে' });
  }
}

// =======================================================
// WALLET + ADD MONEY (বিকাশ / নগদ) + অর্ডার
// Render Environment: DATABASE_URL (Postgres), SMS_SECRET (অটো ভেরিফাইয়ের জন্য, কমপক্ষে ১২ অক্ষর)
// নম্বর বসাবেন /admin/payments পেজ থেকে।
// =======================================================
const PAY_MIN = 10;
const PAY_MAX = 50000;
const DB_URL = (process.env.DATABASE_URL || '').trim();
const SMS_SECRET = String(process.env.SMS_SECRET || '').trim();
let pool = null;
if (DB_URL) {
  try {
    const { Pool } = require('pg');
    pool = new Pool({
      connectionString: DB_URL,
      ssl: /\.render\.com|sslmode=require/i.test(DB_URL) ? { rejectUnauthorized: false } : false,
      max: 5
    });
    pool.on('error', function (e) { console.log('pg pool error:', e.message); });
  } catch (e) {
    console.log('⚠️  "pg" প্যাকেজ পাওয়া যায়নি — package.json এ dependencies যোগ করে আবার Deploy করুন');
  }
} else {
  console.log('⚠️  DATABASE_URL সেট নেই — ওয়ালেট/Add Money বন্ধ থাকবে');
}
if (pool && SMS_SECRET.length < 12) console.log('⚠️  SMS_SECRET (১২+ অক্ষর) সেট নেই — অটো ভেরিফাই বন্ধ, শুধু ম্যানুয়াল Approve চলবে');

let dbInit = null;
function dbReady() {
  if (!dbInit) {
    dbInit = pool.query(
      "CREATE TABLE IF NOT EXISTS wallets (" +
      " user_sub TEXT PRIMARY KEY, email TEXT, name TEXT," +
      " balance NUMERIC(12,2) NOT NULL DEFAULT 0, updated_at TIMESTAMPTZ NOT NULL DEFAULT now());" +
      "CREATE TABLE IF NOT EXISTS payments (" +
      " id BIGSERIAL PRIMARY KEY, user_sub TEXT NOT NULL, email TEXT, name TEXT," +
      " amount NUMERIC(12,2) NOT NULL, method TEXT NOT NULL, sender TEXT, trxid TEXT NOT NULL," +
      " status TEXT NOT NULL DEFAULT 'pending'," +
      " created_at TIMESTAMPTZ NOT NULL DEFAULT now(), decided_at TIMESTAMPTZ);" +
      "CREATE UNIQUE INDEX IF NOT EXISTS payments_trx_uq ON payments (upper(trxid)) WHERE status <> 'rejected';" +
      "CREATE INDEX IF NOT EXISTS payments_user_idx ON payments (user_sub, id DESC);" +
      "CREATE TABLE IF NOT EXISTS sms_in (" +
      " id BIGSERIAL PRIMARY KEY, method TEXT, amount NUMERIC(12,2), trxid TEXT, sender TEXT, raw TEXT," +
      " ok BOOLEAN NOT NULL DEFAULT false, payment_id BIGINT, created_at TIMESTAMPTZ NOT NULL DEFAULT now());" +
      "CREATE UNIQUE INDEX IF NOT EXISTS sms_trx_uq ON sms_in (upper(trxid));" +
      "CREATE TABLE IF NOT EXISTS phone_events (" +
      " id BIGSERIAL PRIMARY KEY, kind TEXT NOT NULL, source TEXT, body TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now());" +
      "CREATE TABLE IF NOT EXISTS orders (" +
      " id BIGSERIAL PRIMARY KEY, user_sub TEXT NOT NULL, email TEXT, name TEXT," +
      " product TEXT NOT NULL, product_title TEXT, pkg_name TEXT NOT NULL, pkg_label TEXT, price NUMERIC(12,2) NOT NULL," +
      " player_uid TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending'," +
      " created_at TIMESTAMPTZ NOT NULL DEFAULT now(), done_at TIMESTAMPTZ);" +
      "CREATE INDEX IF NOT EXISTS orders_user_idx ON orders (user_sub, id DESC);" +
      "CREATE TABLE IF NOT EXISTS vouchers (" +
      " id BIGSERIAL PRIMARY KEY, product TEXT NOT NULL, pkg_name TEXT NOT NULL, code TEXT NOT NULL," +
      " status TEXT NOT NULL DEFAULT 'free', order_id BIGINT, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), used_at TIMESTAMPTZ);" +
      "CREATE UNIQUE INDEX IF NOT EXISTS vouchers_code_uq ON vouchers (product, pkg_name, upper(code));" +
      "CREATE INDEX IF NOT EXISTS vouchers_stock_idx ON vouchers (product, pkg_name, status);" +
      "CREATE INDEX IF NOT EXISTS vouchers_order_idx ON vouchers (order_id);" +
      "CREATE TABLE IF NOT EXISTS blocked_users (" +
      " user_sub TEXT PRIMARY KEY, email TEXT, name TEXT, reason TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now());" +
      "CREATE TABLE IF NOT EXISTS wallet_log (" +
      " id BIGSERIAL PRIMARY KEY, user_sub TEXT NOT NULL, delta NUMERIC(12,2) NOT NULL, balance_after NUMERIC(12,2) NOT NULL," +
      " note TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now());" +
      "CREATE INDEX IF NOT EXISTS wallet_log_user_idx ON wallet_log (user_sub, id DESC);"
    ).catch(function (e) { dbInit = null; throw e; });
  }
  return dbInit;
}

function payNumbers() {
  const T = config.texts || {};
  const clean = function (v) { return String(v || '').replace(/[^0-9+]/g, '').slice(0, 20); };
  return {
    bkash: clean(T.bkashNo || process.env.PAY_BKASH_NUMBER),
    nagad: clean(T.nagadNo || process.env.PAY_NAGAD_NUMBER)
  };
}

function sameOrigin(req) {
  const o = req.headers.origin;
  if (o) { try { return new URL(o).host === req.headers.host; } catch (e) { return false; } }
  const s = req.headers['sec-fetch-site'];
  return !s || s === 'same-origin' || s === 'none';
}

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

async function creditWallet(c, p, note) {
  const r = await c.query(
    'INSERT INTO wallets (user_sub, email, name, balance) VALUES ($1,$2,$3,$4) ' +
    'ON CONFLICT (user_sub) DO UPDATE SET balance = wallets.balance + EXCLUDED.balance, updated_at = now() RETURNING balance',
    [p.user_sub, p.email, p.name, p.amount]);
  await c.query('INSERT INTO wallet_log (user_sub, delta, balance_after, note) VALUES ($1,$2,$3,$4)',
    [p.user_sub, p.amount, r.rows[0].balance, String(note || 'credit').slice(0, 120)]);
}

// ---------- SSLCommerz Payment Gateway ----------
// Render Environment: SSLCZ_STORE_ID, SSLCZ_STORE_PASSWORD, SSLCZ_SANDBOX=true (লাইভ হলে false)
const SSLCZ_STORE_ID = String(process.env.SSLCZ_STORE_ID || '').trim();
const SSLCZ_STORE_PASSWORD = String(process.env.SSLCZ_STORE_PASSWORD || '').trim();
const SSLCZ_SANDBOX = String(process.env.SSLCZ_SANDBOX || 'true') === 'true';
const SSLCZ_BASE = SSLCZ_SANDBOX ? 'https://sandbox.sslcommerz.com' : 'https://securepay.sslcommerz.com';

async function sslczInitSession(req, p) {
  const base = baseUrl(req);
  const body = new URLSearchParams({
    store_id: SSLCZ_STORE_ID,
    store_passwd: SSLCZ_STORE_PASSWORD,
    total_amount: String(p.amount),
    currency: 'BDT',
    tran_id: p.trxid,
    success_url: base + '/api/pay/sslcommerz/callback?status=success',
    fail_url: base + '/api/pay/sslcommerz/callback?status=fail',
    cancel_url: base + '/api/pay/sslcommerz/callback?status=cancel',
    ipn_url: base + '/api/pay/sslcommerz/ipn',
    cus_name: p.name || 'Customer',
    cus_email: p.email || 'customer@example.com',
    cus_add1: 'Dhaka', cus_phone: '01700000000',
    shipping_method: 'NO', product_name: 'Wallet Top-up',
    product_category: 'Topup', product_profile: 'general'
  });
  const r = await fetch(SSLCZ_BASE + '/gwprocess/v4/api.php', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(), signal: AbortSignal.timeout(10000)
  });
  return r.json();
}

async function sslczValidate(valId) {
  const qs = new URLSearchParams({ val_id: valId, store_id: SSLCZ_STORE_ID, store_passwd: SSLCZ_STORE_PASSWORD, format: 'json' });
  const r = await fetch(SSLCZ_BASE + '/validator/api/validationserverAPI.php?' + qs.toString(), { signal: AbortSignal.timeout(10000) });
  return r.json();
}

async function handleSslczInit(req, res) {
  const u = getUser(req);
  if (!u) return sendJson(res, 401, { error: 'আগে লগইন করুন' });
  if (!pool) return sendJson(res, 503, { error: 'ওয়ালেট সিস্টেম এখনো চালু হয়নি' });
  if (!SSLCZ_STORE_ID || !SSLCZ_STORE_PASSWORD) return sendJson(res, 503, { error: 'SSLCommerz কনফিগার করা নেই' });
  await dbReady();
  const bl = await pool.query('SELECT 1 FROM blocked_users WHERE user_sub=$1', [u.sub]);
  if (bl.rowCount) return sendJson(res, 403, { error: 'আপনার অ্যাকাউন্ট বন্ধ করা হয়েছে। Telegram সাপোর্টে যোগাযোগ করুন।' });
  const b = await readJson(req, 4096);
  const amount = Number(b.amount);
  if (!Number.isInteger(amount) || amount < PAY_MIN || amount > PAY_MAX)
    return sendJson(res, 400, { error: 'টাকার পরিমাণ ' + PAY_MIN + ' থেকে ' + PAY_MAX + ' এর মধ্যে দিন' });
  const trxid = 'SSLCZ' + Date.now() + Math.floor(Math.random() * 1000);
  let paymentId;
  try {
    const r = await pool.query(
      "INSERT INTO payments (user_sub, email, name, amount, method, trxid) VALUES ($1,$2,$3,$4,'sslcommerz',$5) RETURNING id",
      [u.sub, u.email, u.name, amount, trxid]);
    paymentId = r.rows[0].id;
  } catch (e) {
    console.log('sslcz init insert error:', e.message);
    return sendJson(res, 500, { error: 'সার্ভার সমস্যা, আবার চেষ্টা করুন' });
  }
  let session;
  try {
    session = await sslczInitSession(req, { amount, name: u.name, email: u.email, trxid });
  } catch (e) {
    await pool.query("UPDATE payments SET status='rejected' WHERE id=$1", [paymentId]);
    return sendJson(res, 502, { error: 'SSLCommerz-এ সংযোগ করা যায়নি' });
  }
  if (!session || session.status !== 'SUCCESS' || !session.GatewayPageURL) {
    await pool.query("UPDATE payments SET status='rejected' WHERE id=$1", [paymentId]);
    return sendJson(res, 502, { error: 'পেমেন্ট সেশন শুরু করা যায়নি' });
  }
  return sendJson(res, 200, { url: session.GatewayPageURL });
}

async function handleSslczIpn(req, res) {
  if (!pool) return sendJson(res, 503, { error: 'not ready' });
  await dbReady();
  const raw = await readBody(req, 16 * 1024);
  const params = new URLSearchParams(raw);
  const tranId = params.get('tran_id') || '';
  const valId = params.get('val_id') || '';
  if (!tranId || !valId) return sendJson(res, 400, { error: 'bad request' });
  let check;
  try { check = await sslczValidate(valId); } catch (e) { return sendJson(res, 502, { error: 'validation failed' }); }
  if (!check || (check.status !== 'VALID' && check.status !== 'VALIDATED')) return sendJson(res, 200, { ok: false });
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const r = await c.query("SELECT user_sub, email, name, amount FROM payments WHERE upper(trxid)=upper($1) AND status='pending' FOR UPDATE", [tranId]);
    if (!r.rowCount) { await c.query('ROLLBACK'); return sendJson(res, 200, { ok: true }); }
    const p = r.rows[0];
    if (Number(check.amount) < Number(p.amount) - 0.01) { await c.query('ROLLBACK'); return sendJson(res, 200, { ok: false }); }
    await c.query("UPDATE payments SET status='approved', decided_at=now() WHERE upper(trxid)=upper($1)", [tranId]);
    await creditWallet(c, p, 'SSLCommerz deposit ' + tranId);
    await c.query('COMMIT');
    notifyTg('✅ SSLCommerz ডিপোজিট সফল\n' + Number(p.amount) + '৳ · ' + tranId + '\nকাস্টমার: ' + (p.name || p.email));
    return sendJson(res, 200, { ok: true });
  } catch (e) {
    await c.query('ROLLBACK');
    console.log('sslcz ipn error:', e.message);
    return sendJson(res, 500, { error: 'server error' });
  } finally { c.release(); }
}

function handleSslczCallback(req, res, status) {
  const msg = status === 'success'
    ? 'পেমেন্ট সম্পন্ন হয়েছে, কিছুক্ষণের মধ্যে ওয়ালেটে যোগ হয়ে যাবে।'
    : 'পেমেন্ট সম্পন্ন হয়নি।';
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end('<html><body style="font-family:sans-serif;padding:40px;text-align:center"><h2>' + msg + '</h2><a href="/">হোমে ফিরুন</a></body></html>');
}

// ---------- Telegram ✅/❌ বাটন (webhook) ----------
// Render Environment: TG_WEBHOOK_SECRET (১২+ অক্ষর, শুধু A-Z a-z 0-9 _ -), ঐচ্ছিক: TG_ADMIN_IDS (কমা দিয়ে Telegram user id; না দিলে TG_CHAT_ID)
const TG_SECRET = String(process.env.TG_WEBHOOK_SECRET || '').trim();
const TG_ADMINS = String(process.env.TG_ADMIN_IDS || TG_CHAT).split(',').map(function (x) { return x.trim(); }).filter(Boolean);
function tgApi(method, body) {
  return fetch('https://api.telegram.org/bot' + TG_TOKEN + '/' + method, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(8000)
  }).catch(function () {});
}
async function tgDecide(kind, action, id) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    if (kind === 'p') {
      if (action === 'f') {
        const r = await c.query("UPDATE payments SET status='approved', decided_at=now() WHERE id=$1 AND status='rejected' RETURNING user_sub, email, name, amount", [id]);
        if (!r.rowCount) { await c.query('ROLLBACK'); return 'এটা আগেই প্রসেস হয়ে গেছে'; }
        await creditWallet(c, r.rows[0], 'Deposit #' + id + ' (late approve)');
        await c.query('COMMIT'); return '✅ Approved (দেরিতে) — ওয়ালেটে ৳' + Number(r.rows[0].amount) + ' যোগ হয়েছে';
      }
      if (action === 'r') {
        const r = await c.query("UPDATE payments SET status='rejected', decided_at=now() WHERE id=$1 AND status='pending'", [id]);
        if (!r.rowCount) { await c.query('ROLLBACK'); return 'এটা আগেই প্রসেস হয়ে গেছে'; }
        await c.query('COMMIT'); return '❌ পেমেন্ট Reject হয়েছে';
      }
      const r = await c.query("UPDATE payments SET status='approved', decided_at=now() WHERE id=$1 AND status='pending' RETURNING user_sub, email, name, amount", [id]);
      if (!r.rowCount) { await c.query('ROLLBACK'); return 'এটা আগেই প্রসেস হয়ে গেছে'; }
      await creditWallet(c, r.rows[0], 'Deposit #' + id);
      await c.query('COMMIT'); return '✅ Approved — ওয়ালেটে ৳' + Number(r.rows[0].amount) + ' যোগ হয়েছে';
    }
    if (action === 'c') {
      const r = await c.query("UPDATE orders SET status='completed', done_at=now() WHERE id=$1 AND status='pending'", [id]);
      if (!r.rowCount) { await c.query('ROLLBACK'); return 'এটা আগেই প্রসেস হয়ে গেছে'; }
      await c.query('COMMIT'); return '✅ অর্ডার Completed';
    }
    if (autoBusy.has(id)) { await c.query('ROLLBACK'); return '⏳ অটো টপআপ চলছে, একটু পরে আবার চেষ্টা করুন'; }
    const r = await c.query("UPDATE orders SET status='cancelled', done_at=now() WHERE id=$1 AND status='pending' RETURNING user_sub, email, name, price", [id]);
    if (!r.rowCount) { await c.query('ROLLBACK'); return 'এটা আগেই প্রসেস হয়ে গেছে'; }
    const o = r.rows[0];
    await creditWallet(c, { user_sub: o.user_sub, email: o.email, name: o.name, amount: o.price }, 'Refund order #' + id);
    await c.query("UPDATE vouchers SET status='free', order_id=NULL WHERE order_id=$1 AND status='reserved'", [id]);
    await c.query('COMMIT'); return '❌ অর্ডার Cancel — টাকা ফেরত গেছে';
  } catch (e) {
    try { await c.query('ROLLBACK'); } catch (_) {}
    console.log('tgDecide error:', e && e.message);
    return 'সমস্যা হয়েছে, admin প্যানেল থেকে করুন';
  } finally { c.release(); }
}
async function handleTgHook(req, res) {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'POST only' });
  if (!pool || !TG_TOKEN || TG_SECRET.length < 12) return sendJson(res, 503, { error: 'not configured' });
  if (!safeEq(req.headers['x-telegram-bot-api-secret-token'] || '', TG_SECRET)) {
    await new Promise(function (r) { setTimeout(r, 400); });
    return sendJson(res, 401, { error: 'unauthorized' });
  }
  let u;
  try { u = await readJson(req, 32 * 1024); } catch (e) { return sendJson(res, 200, { ok: true }); }
  sendJson(res, 200, { ok: true });
  const cq = u && u.callback_query;
  if (!cq || !cq.data || !cq.message) return;
  if (TG_ADMINS.indexOf(String(cq.from && cq.from.id)) === -1) {
    return void tgApi('answerCallbackQuery', { callback_query_id: cq.id, text: 'অনুমতি নেই', show_alert: true });
  }
  const m = /^([po]):([acrxf]):(\d{1,12})$/.exec(cq.data);
  if (!m) return void tgApi('answerCallbackQuery', { callback_query_id: cq.id });
  await dbReady();
  const result = await tgDecide(m[1], m[2], Number(m[3]));
  tgApi('answerCallbackQuery', { callback_query_id: cq.id, text: result });
  tgApi('editMessageText', {
    chat_id: cq.message.chat.id, message_id: cq.message.message_id,
    text: String((cq.message.text || '') + '\n\n' + result).slice(0, 4000), disable_web_page_preview: true
  });
}
function setupTgWebhook() {
  const base = (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || '').trim().replace(/\/+$/, '');
  if (!TG_TOKEN || TG_SECRET.length < 12 || !base) return;
  if (!/^[A-Za-z0-9_-]+$/.test(TG_SECRET)) { console.log('⚠️  TG_WEBHOOK_SECRET এ শুধু A-Z a-z 0-9 _ - চলবে'); return; }
  tgApi('setWebhook', { url: base + '/api/tg-hook', secret_token: TG_SECRET, allowed_updates: ['callback_query'], drop_pending_updates: false })
    .then(function () { console.log('Telegram বাটন চালু (webhook)'); });
}


// ---------- ভুয়া/উল্টাপাল্টা ট্রানজেকশন অটো Reject ----------
// SMS পরে আসতে পারে, তাই সাবমিট করার সাথে সাথে না — PAY_EXPIRE_MIN মিনিটের মধ্যে মিলে না গেলে (এই TrxID এর কোনো SMS-ই আসেনি) নিজে Reject।
// SMS এসেছে কিন্তু পরিমাণ/নম্বর মেলেনি — এমন পেমেন্ট Reject হয় না, অ্যাডমিন দেখবেন। বন্ধ করতে PAY_EXPIRE_MIN=0।
// সত্যিকারের পেমেন্ট ভুলে Reject হলে Telegram এর "↩ তবু Approve" বাটনে ফেরানো যাবে।
const PAY_EXPIRE_MIN = (function () { const n = parseInt(process.env.PAY_EXPIRE_MIN, 10); return Number.isFinite(n) ? Math.max(0, n) : 30; })();
async function expireUnmatchedPayments() {
  if (!pool || !PAY_EXPIRE_MIN) return;
  try {
    await dbReady();
    const r = await pool.query(
      "UPDATE payments p SET status='rejected', decided_at=now() " +
      "WHERE p.status='pending' AND p.created_at < now() - make_interval(mins => $1::int) " +
      "AND NOT EXISTS (SELECT 1 FROM sms_in s WHERE upper(s.trxid)=upper(p.trxid) AND s.ok=true) " +
      "RETURNING p.id, p.amount, p.method, p.trxid, p.name, p.email", [PAY_EXPIRE_MIN]);
    r.rows.forEach(function (p) {
      notifyTg('⏱ অটো Reject #' + Number(p.id) + ' (' + PAY_EXPIRE_MIN + ' মিনিটে SMS আসেনি)\n' + Number(p.amount) + '৳ · ' + p.method + '\nTrxID: ' + p.trxid + '\nকাস্টমার: ' + (p.name || p.email) + '\nআসল পেমেন্ট হলে নিচের বাটনে ফেরান।',
        [[{ text: '↩ তবু Approve', callback_data: 'p:f:' + Number(p.id) }]]);
    });
  } catch (e) { console.log('expire error:', e && e.message); }
}
function startPayExpiry() {
  if (!pool || !PAY_EXPIRE_MIN) return;
  setInterval(expireUnmatchedPayments, 60 * 1000).unref();
  console.log('অটো Reject চালু — ' + PAY_EXPIRE_MIN + ' মিনিটে SMS না এলে');
}

// ---------- অটো টপআপ (UniPin ভাউচার → fftopup API) ----------
// Render Environment: TOPUP_API_KEY (আবশ্যক), TOPUP_AUTO_PRODUCTS (ডিফল্ট: uid — কমা দিয়ে যেমন: uid,wm,wl,lu), TOPUP_API_URL (ঐচ্ছিক)
const TOPUP_URL = String(process.env.TOPUP_API_URL || 'https://fftopup.emonaxc.com/api/topup-instant').trim();
const TOPUP_KEY = String(process.env.TOPUP_API_KEY || '').trim();
const TOPUP_AUTO = String(process.env.TOPUP_AUTO_PRODUCTS || 'uid').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
const autoBusy = new Set();

async function autoFulfill(orderId, productKey) {
  if (!pool || !TOPUP_KEY || TOPUP_AUTO.indexOf(productKey) === -1) return;
  if (autoBusy.has(orderId)) return;
  autoBusy.add(orderId);
  try {
    const r = await pool.query(
      "SELECT o.player_uid, o.status, o.product_title, o.pkg_label, v.id AS vid, v.code " +
      "FROM orders o JOIN vouchers v ON v.order_id = o.id AND v.status = 'reserved' WHERE o.id = $1", [orderId]);
    if (!r.rowCount || r.rows[0].status !== 'pending') return;
    const row = r.rows[0];
    const label = '#' + orderId + ' · ' + (row.product_title || '') + ' · ' + (row.pkg_label || '') + ' · UID ' + row.player_uid;

    let resp = null, data = null;
    try {
      resp = await fetch(TOPUP_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: TOPUP_KEY, orderid: 'ffx-' + orderId, playerid: String(row.player_uid), code: String(row.code) }),
        signal: AbortSignal.timeout(100000)
      });
      data = await resp.json().catch(function () { return null; });
    } catch (e) {
      // রেসপন্স আসেনি — ভাউচার খরচ হয়েছে কিনা জানা নেই, তাই নিজে থেকে কিছু করা হবে না
      console.log('autoFulfill no-response:', orderId, e && e.message);
      notifyTg('⚠️ অটো টপআপের রেসপন্স আসেনি ' + label + '\nভাউচার খরচ হয়েছে কিনা চেক করে নিজে complete/cancel করুন।');
      return;
    }

    if (resp.ok && data && data.status === 'success') {
      const c = await pool.connect();
      try {
        await c.query('BEGIN');
        await c.query("UPDATE vouchers SET status='used', used_at=now() WHERE id=$1", [row.vid]);
        const u = await c.query("UPDATE orders SET status='completed', done_at=now() WHERE id=$1 AND status='pending'", [orderId]);
        await c.query('COMMIT');
        if (u.rowCount) notifyTg('✅ অটো টপআপ সফল ' + label + (data.nickname ? '\nনাম: ' + data.nickname : ''));
        else notifyTg('⚠️ ভাউচার রিডিম হয়েছে কিন্তু অর্ডার আগেই প্রসেস/ক্যানসেল হয়ে গেছে ' + label);
      } catch (e) {
        try { await c.query('ROLLBACK'); } catch (_) {}
        console.log('autoFulfill db error:', orderId, e && e.message);
        notifyTg('⚠️ টপআপ সফল কিন্তু ডাটাবেস আপডেট হয়নি ' + label + '\nনিজে complete করুন।');
      } finally { c.release(); }
      return;
    }

    // ব্যর্থ — অর্ডার pending থাকবে, অ্যাডমিন নিজে দেখবে
    const why = (data && (data.message || data.detail)) || ('HTTP ' + (resp && resp.status));
    console.log('autoFulfill failed:', orderId, why);
    notifyTg('❌ অটো টপআপ ব্যর্থ ' + label + '\nকারণ: ' + String(why).slice(0, 200) + '\nঅর্ডার pending আছে, নিজে দেখুন।');
  } catch (e) {
    console.log('autoFulfill error:', orderId, e && e.message);
  } finally {
    autoBusy.delete(orderId);
  }
}
console.log(TOPUP_KEY ? '🤖 অটো টপআপ চালু (প্রোডাক্ট: ' + TOPUP_AUTO.join(',') + ')' : 'ℹ️ TOPUP_API_KEY সেট নেই — অটো টপআপ বন্ধ, ম্যানুয়াল চলবে');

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

async function handleSms(req, res) {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'POST only' });
  if (!pool || SMS_SECRET.length < 12) return sendJson(res, 503, { error: 'not configured' });
  const url = new URL(req.url, 'http://x');
  const key = url.searchParams.get('key') || req.headers['x-sms-secret'] || '';
  if (!safeEq(key, SMS_SECRET)) {
    await new Promise(function (r) { setTimeout(r, 400); });
    return sendJson(res, 401, { error: 'unauthorized' });
  }
  let text = '', from = '', type = 'sms';
  try {
    const raw = await readBody(req, 16 * 1024);
    let o = null;
    try { o = JSON.parse(raw); } catch (e) {}
    if (!o && /=/.test(raw) && !/\s/.test(raw.slice(0, 20))) { try { o = Object.fromEntries(new URLSearchParams(raw)); } catch (e) {} }
    if (o && typeof o === 'object') {
      const pick = function (keys) { for (const k of keys) { if (typeof o[k] === 'string' && o[k]) return o[k]; } return ''; };
      text = pick(['text', 'message', 'body', 'sms', 'content', 'msg']) || JSON.stringify(o);
      from = pick(['from', 'sender', 'address', 'number', 'phone', 'title']);
      if (o.type === 'notification' || o.type === 'missed_call') type = o.type;
    } else text = raw;
  } catch (e) { return sendJson(res, 400, { error: 'bad body' }); }
  try {
    await dbReady();
    // মিসড কল / অ্যাপ নোটিফিকেশন: শুধু রেকর্ড রাখা হয়। পেমেন্ট অটো-Approve এ কখনো ব্যবহার হয় না (শুধু আসল SMS চলে),
    // আর sms_in এ ঢোকে না — নইলে একই TrxID এর নোটিফিকেশন আগে এসে আসল SMS আটকে দিত।
    if (type !== 'sms') {
      await pool.query('INSERT INTO phone_events (kind, source, body) VALUES ($1,$2,$3)', [type, String(from).slice(0, 80), String(text).slice(0, 600)]);
      await pool.query("DELETE FROM phone_events WHERE created_at < now() - interval '30 days'");
      return sendJson(res, 200, { ok: true, stored: type });
    }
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

// ---------- প্রোডাক্ট প্যাকেজ (দাম সবসময় সার্ভার থেকেই) ----------
function productPackages(key) {
  const c = (config.prod || {})[key];
  if (c && c.packages) return c.packages;
  const d = getDefaults()[key];
  return (d && d.packages) || [];
}
function productTitle(key) {
  const c = (config.prod || {})[key];
  const d = getDefaults()[key] || {};
  return (c && c.name) || d.name || key;
}
const ORDERABLE = PRODUCTS.filter(function (p) { return !!p.grid; }).map(function (p) { return p.key; });
const fmtOrder = function (r) {
  return { id: Number(r.id), status: r.status, at: r.created_at, done: r.done_at, title: r.product_title, label: r.pkg_label, price: Number(r.price), uid: r.player_uid };
};

async function handlePay(req, res, pathname) {
  const u = getUser(req);
  if (!u) return sendJson(res, 401, { error: 'আগে লগইন করুন' });
  if (!pool) return sendJson(res, 503, { error: 'ওয়ালেট সিস্টেম এখনো চালু হয়নি' });
  try {
    await dbReady();

    if (req.method === 'POST') {
      const bl = await pool.query('SELECT 1 FROM blocked_users WHERE user_sub=$1', [u.sub]);
      if (bl.rowCount) return sendJson(res, 403, { error: 'আপনার অ্যাকাউন্ট বন্ধ করা হয়েছে। Telegram সাপোর্টে যোগাযোগ করুন।' });
    }

    if (req.method === 'GET' && pathname === '/api/pay/info') {
      const n = payNumbers(), methods = [];
      if (n.bkash) methods.push({ id: 'bkash', name: 'bKash', number: n.bkash });
      if (n.nagad) methods.push({ id: 'nagad', name: 'Nagad', number: n.nagad });
      return sendJson(res, 200, { methods: methods, min: PAY_MIN, max: PAY_MAX });
    }

    if (req.method === 'GET' && pathname === '/api/wallet') {
      const w = await pool.query('SELECT balance FROM wallets WHERE user_sub=$1', [u.sub]);
      const p = await pool.query('SELECT id, amount, method, trxid, status, created_at FROM payments WHERE user_sub=$1 ORDER BY id DESC LIMIT 30', [u.sub]);
      const o = await pool.query('SELECT count(*)::int AS n FROM orders WHERE user_sub=$1', [u.sub]);
      return sendJson(res, 200, {
        balance: w.rows[0] ? Number(w.rows[0].balance) : 0,
        orders: o.rows[0].n,
        payments: p.rows.map(function (r) { return { id: Number(r.id), amount: Number(r.amount), method: r.method, trxid: r.trxid, status: r.status, at: r.created_at }; })
      });
    }

    if (req.method === 'GET' && pathname === '/api/orders') {
      const o = await pool.query('SELECT id, product_title, pkg_label, price, player_uid, status, created_at, done_at FROM orders WHERE user_sub=$1 ORDER BY id DESC LIMIT 50', [u.sub]);
      return sendJson(res, 200, { orders: o.rows.map(fmtOrder) });
    }

    if (req.method === 'POST' && pathname === '/api/pay/submit') {
      if (!sameOrigin(req)) return sendJson(res, 403, { error: 'অনুরোধ গ্রহণ করা হয়নি' });
      const b = await readJson(req, 4096);
      const amount = Number(b.amount);
      if (!Number.isInteger(amount) || amount < PAY_MIN || amount > PAY_MAX) return sendJson(res, 400, { error: 'টাকার পরিমাণ ' + PAY_MIN + ' থেকে ' + PAY_MAX + ' এর মধ্যে দিন' });
      const method = String(b.method || '');
      const nums = payNumbers();
      if (method !== 'bkash' && method !== 'nagad') return sendJson(res, 400, { error: 'পেমেন্ট মেথড ঠিক নেই' });
      if (!nums[method]) return sendJson(res, 400, { error: 'এই মেথড এখন বন্ধ আছে' });
      const trxid = String(b.trxid || '').trim().toUpperCase();
      if (!/^[A-Z0-9]{6,20}$/.test(trxid)) return sendJson(res, 400, { error: 'সঠিক ট্রানজেকশন আইডি দিন' });
      let sender = String(b.sender || '').replace(/\s+/g, '');
      if (sender && !/^(\+?88)?01\d{9}$/.test(sender)) return sendJson(res, 400, { error: 'পাঠানো নম্বরটি ঠিক নেই' });
      if (!sender) sender = null;
      const pend = await pool.query("SELECT count(*)::int AS n FROM payments WHERE user_sub=$1 AND status='pending'", [u.sub]);
      if (pend.rows[0].n >= 5) return sendJson(res, 429, { error: 'আগের পেমেন্টগুলো যাচাই হওয়া পর্যন্ত অপেক্ষা করুন' });
      let id;
      try {
        const r = await pool.query(
          'INSERT INTO payments (user_sub, email, name, amount, method, sender, trxid) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id',
          [u.sub, u.email, u.name, amount, method, sender, trxid]);
        id = Number(r.rows[0].id);
      } catch (e) {
        if (e && e.code === '23505') return sendJson(res, 400, { error: 'এই ট্রানজেকশন আইডি আগে জমা দেওয়া হয়েছে' });
        throw e;
      }
      const auto = await autoApprove(trxid);
      if (!auto) notifyTg('💳 পেমেন্ট যাচাই বাকি #' + id + '\n' + amount + '৳ · ' + method + '\nTrxID: ' + trxid + (sender ? '\nনম্বর: ' + sender : '') + '\nকাস্টমার: ' + (u.name || u.email),
        [[{ text: '✅ Approve', callback_data: 'p:a:' + id }, { text: '❌ Reject', callback_data: 'p:r:' + id }]]);
      return sendJson(res, 200, { ok: true, id: id, auto: auto });
    }

    if (req.method === 'POST' && pathname === '/api/order') {
      if (!sameOrigin(req)) return sendJson(res, 403, { error: 'অনুরোধ গ্রহণ করা হয়নি' });
      const b = await readJson(req, 4096);
      const key = String(b.product || '');
      if (ORDERABLE.indexOf(key) === -1) return sendJson(res, 400, { error: 'প্রোডাক্ট পাওয়া যায়নি' });
      const uid = String(b.uid || '').trim();
      if (!/^\d{6,15}$/.test(uid)) return sendJson(res, 400, { error: 'সঠিক প্লেয়ার আইডি দিন' });
      const name = String(b.name || ''), want = Number(b.price);
      const pkg = productPackages(key).filter(function (p) { return p.name === name && Number(p.price) === want; })[0];
      if (!pkg) return sendJson(res, 400, { error: 'প্যাকেজটি আর পাওয়া যাচ্ছে না, পেজ রিফ্রেশ করুন' });
      if (pkg.off) return sendJson(res, 400, { error: 'এই প্যাকেজ এখন স্টকে নেই' });
      const price = Number(pkg.price);
      if (!(price > 0)) return sendJson(res, 400, { error: 'প্যাকেজের দাম ঠিক নেই' });
      const pend = await pool.query("SELECT count(*)::int AS n FROM orders WHERE user_sub=$1 AND status='pending'", [u.sub]);
      if (pend.rows[0].n >= 20) return sendJson(res, 429, { error: 'আগের অর্ডারগুলো কমপ্লিট হওয়া পর্যন্ত অপেক্ষা করুন' });
      // এই প্যাকেজে ভাউচার স্টক বানানো থাকলে (একবারও কোড যোগ করা হলে) প্রতি অর্ডারে একটা ভাউচার আটকে রাখা হবে
      const vb = await pool.query('SELECT 1 FROM vouchers WHERE product=$1 AND pkg_name=$2 LIMIT 1', [key, pkg.name]);
      const voucherBacked = vb.rowCount > 0;
      const c = await pool.connect();
      try {
        await c.query('BEGIN');
        const w = await c.query('UPDATE wallets SET balance = balance - $2, updated_at = now() WHERE user_sub=$1 AND balance >= $2 RETURNING balance', [u.sub, price]);
        if (!w.rowCount) { await c.query('ROLLBACK'); return sendJson(res, 400, { error: 'ওয়ালেটে পর্যাপ্ত ব্যালেন্স নেই। আগে Add Money করুন।', short: true }); }
        const o = await c.query(
          'INSERT INTO orders (user_sub, email, name, product, product_title, pkg_name, pkg_label, price, player_uid) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id',
          [u.sub, u.email, u.name, key, productTitle(key), pkg.name, pkg.label, price, uid]);
        await c.query('INSERT INTO wallet_log (user_sub, delta, balance_after, note) VALUES ($1,$2,$3,$4)',
          [u.sub, -price, w.rows[0].balance, 'Order #' + Number(o.rows[0].id)]);
        let vOk = true;
        if (voucherBacked) {
          const v = await c.query(
            "UPDATE vouchers SET status='reserved', order_id=$3 WHERE id = (SELECT id FROM vouchers WHERE product=$1 AND pkg_name=$2 AND status='free' ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING id",
            [key, pkg.name, Number(o.rows[0].id)]);
          vOk = v.rowCount > 0;
        }
        if (!vOk) { await c.query('ROLLBACK'); return sendJson(res, 400, { error: 'এই প্যাকেজের স্টক এখন শেষ। কিছুক্ষণ পর চেষ্টা করুন।' }); }
        await c.query('COMMIT');
        notifyTg('🛒 নতুন অর্ডার #' + Number(o.rows[0].id) + '\n' + productTitle(key) + ' · ' + pkg.label + '\nদাম: ' + price + '৳\nUID: ' + uid + '\nকাস্টমার: ' + (u.name || u.email) + (voucherBacked ? '\n🎟 ভাউচার প্রস্তুত (admin এ দেখুন)' : ''),
        [[{ text: '✅ Complete', callback_data: 'o:c:' + Number(o.rows[0].id) }, { text: '❌ Cancel + Refund', callback_data: 'o:x:' + Number(o.rows[0].id) }]]);
        if (voucherBacked) { const newId = Number(o.rows[0].id); setImmediate(function () { autoFulfill(newId, key).catch(function () {}); }); }
        return sendJson(res, 200, { ok: true, id: Number(o.rows[0].id), balance: Number(w.rows[0].balance) });
      } catch (e) {
        try { await c.query('ROLLBACK'); } catch (_) {}
        throw e;
      } finally { c.release(); }
    }
    return sendJson(res, 404, { error: 'Not found' });
  } catch (e) {
    if (e && (e.message === 'too_large' || e.message === 'bad_json')) return sendJson(res, 400, { error: 'ভুল ডাটা' });
    console.log('pay error:', e && e.message);
    return sendJson(res, 500, { error: 'সমস্যা হয়েছে, একটু পরে আবার চেষ্টা করুন' });
  }
}

// অ্যাডমিন (এখানে আসার আগেই isAuthed চেক হয়েছে)
async function handleAdminPay(req, res, pathname) {
  if (!pool) return sendJson(res, 503, { error: 'DATABASE_URL সেট নেই' });
  try {
    await dbReady();
    const all = new URL(req.url, 'http://x').searchParams.get('status') === 'all';

    if (pathname === '/api/admin/vouchers') {
      if (req.method === 'GET') {
        const cnt = await pool.query("SELECT product, pkg_name, count(*) FILTER (WHERE status='free')::int AS free, count(*) FILTER (WHERE status='reserved')::int AS reserved, count(*) FILTER (WHERE status='used')::int AS used FROM vouchers GROUP BY product, pkg_name");
        const map = {};
        cnt.rows.forEach(function (x) { map[x.product + '|' + x.pkg_name] = x; });
        const pk = [];
        ORDERABLE.forEach(function (key) {
          productPackages(key).forEach(function (p) {
            const c = map[key + '|' + p.name];
            pk.push({ product: key, ptitle: productTitle(key), name: p.name, label: p.label, price: Number(p.price),
              tracked: !!c, free: c ? c.free : 0, reserved: c ? c.reserved : 0, used: c ? c.used : 0 });
          });
        });
        return sendJson(res, 200, { packages: pk });
      }
      if (req.method === 'POST') {
        const b = await readJson(req, 200000);
        const key = String(b.product || ''), name = String(b.name || '');
        if (ORDERABLE.indexOf(key) === -1 || !productPackages(key).some(function (p) { return p.name === name; })) return sendJson(res, 400, { error: 'প্যাকেজ পাওয়া যায়নি' });
        if (b.action === 'delete_free') {
          const d = await pool.query("DELETE FROM vouchers WHERE product=$1 AND pkg_name=$2 AND status='free'", [key, name]);
          return sendJson(res, 200, { ok: true, deleted: d.rowCount });
        }
        const seen = {}, codes = [];
        String(b.codes || '').split(/\r?\n/).forEach(function (l) {
          const t = l.trim();
          if (t.length < 4 || t.length > 120) return;
          const k = t.toUpperCase();
          if (seen[k]) return;
          seen[k] = 1; codes.push(t);
        });
        if (!codes.length) return sendJson(res, 400, { error: 'কোনো কোড পাওয়া যায়নি (প্রতি লাইনে একটা কোড দিন)' });
        if (codes.length > 500) return sendJson(res, 400, { error: 'একবারে সর্বোচ্চ ৫০০টা কোড দিন' });
        const ins = await pool.query(
          'INSERT INTO vouchers (product, pkg_name, code) SELECT $1::text, $2::text, c FROM unnest($3::text[]) AS c ON CONFLICT DO NOTHING',
          [key, name, codes]);
        return sendJson(res, 200, { ok: true, added: ins.rowCount, skipped: codes.length - ins.rowCount });
      }
    }

    if (req.method === 'GET' && pathname === '/api/admin/stats') {
      const s = await pool.query(
        "SELECT count(*)::int AS total, " +
        "count(*) FILTER (WHERE status='pending')::int AS pending, " +
        "count(*) FILTER (WHERE status='completed')::int AS completed, " +
        "COALESCE(sum(price) FILTER (WHERE status='completed'),0) AS sales, " +
        "count(*) FILTER (WHERE (created_at AT TIME ZONE 'Asia/Dhaka')::date = (now() AT TIME ZONE 'Asia/Dhaka')::date)::int AS today " +
        "FROM orders");
      const d = await pool.query("SELECT count(*)::int AS pending FROM payments WHERE status='pending'");
      const x = s.rows[0];
      return sendJson(res, 200, { orders: { total: x.total, pending: x.pending, completed: x.completed, today: x.today, sales: Number(x.sales) }, pendingDeposits: d.rows[0].pending });
    }

    if (req.method === 'GET' && pathname === '/api/admin/wallets') {
      const r = await pool.query(
        'SELECT w.user_sub, w.name, w.email, w.balance, w.updated_at, ' +
        '(SELECT count(*)::int FROM orders o WHERE o.user_sub = w.user_sub) AS orders, ' +
        "(SELECT count(*)::int FROM orders o WHERE o.user_sub = w.user_sub AND o.status = 'completed') AS done, " +
        '(SELECT b.reason FROM blocked_users b WHERE b.user_sub = w.user_sub) AS reason, ' +
        'EXISTS (SELECT 1 FROM blocked_users b WHERE b.user_sub = w.user_sub) AS blocked ' +
        'FROM wallets w ORDER BY w.balance DESC, w.updated_at DESC LIMIT 500');
      const t = await pool.query('SELECT count(*)::int AS n, COALESCE(sum(balance),0) AS total FROM wallets');
      const bc = await pool.query('SELECT count(*)::int AS n FROM blocked_users');
      return sendJson(res, 200, {
        count: t.rows[0].n, total: Number(t.rows[0].total), blockedCount: bc.rows[0].n,
        wallets: r.rows.map(function (x) {
          return { sub: x.user_sub, name: x.name || '', email: x.email || '', balance: Number(x.balance), at: x.updated_at,
            orders: x.orders, done: x.done, blocked: !!x.blocked, reason: x.reason || '' };
        })
      });
    }

    if (req.method === 'GET' && pathname === '/api/admin/user') {
      const sub = String(new URL(req.url, 'http://x').searchParams.get('sub') || '').slice(0, 200);
      if (!sub) return sendJson(res, 400, { error: 'ইউজার পাওয়া যায়নি' });
      const o = await pool.query('SELECT id, product_title, pkg_label, price, player_uid, status, created_at FROM orders WHERE user_sub=$1 ORDER BY id DESC LIMIT 100', [sub]);
      const g = await pool.query("SELECT product_title, pkg_label, count(*)::int AS n, COALESCE(sum(price),0) AS total FROM orders WHERE user_sub=$1 AND status <> 'cancelled' GROUP BY product_title, pkg_label ORDER BY n DESC LIMIT 30", [sub]);
      const l = await pool.query('SELECT delta, balance_after, note, created_at FROM wallet_log WHERE user_sub=$1 ORDER BY id DESC LIMIT 15', [sub]);
      return sendJson(res, 200, {
        orders: o.rows.map(function (x) { return { id: Number(x.id), title: x.product_title, label: x.pkg_label, price: Number(x.price), uid: x.player_uid, status: x.status, at: x.created_at }; }),
        groups: g.rows.map(function (x) { return { title: x.product_title, label: x.pkg_label, n: x.n, total: Number(x.total) }; }),
        log: l.rows.map(function (x) { return { delta: Number(x.delta), after: Number(x.balance_after), note: x.note || '', at: x.created_at }; })
      });
    }

    if (req.method === 'POST' && pathname === '/api/admin/wallet-adjust') {
      const b = await readJson(req, 2048);
      const sub = String(b.sub || '').slice(0, 200), action = String(b.action || '');
      const note = String(b.note || '').slice(0, 120);
      if (!sub) return sendJson(res, 400, { error: 'ইউজার পাওয়া যায়নি' });
      let amt = Math.round(Number(b.amount) * 100) / 100;
      if (action !== 'zero' && !(amt > 0 && amt <= 1000000)) return sendJson(res, 400, { error: 'সঠিক টাকার পরিমাণ দিন' });
      const c = await pool.connect();
      try {
        await c.query('BEGIN');
        const cur = await c.query('SELECT balance FROM wallets WHERE user_sub=$1 FOR UPDATE', [sub]);
        if (!cur.rowCount) { await c.query('ROLLBACK'); return sendJson(res, 404, { error: 'ওয়ালেট পাওয়া যায়নি' }); }
        const before = Number(cur.rows[0].balance);
        let after;
        if (action === 'add') after = before + amt;
        else if (action === 'sub') { if (amt > before) { await c.query('ROLLBACK'); return sendJson(res, 400, { error: 'ব্যালেন্সের (৳' + before + ') চেয়ে বেশি কমানো যাবে না' }); } after = before - amt; }
        else if (action === 'zero') after = 0;
        else { await c.query('ROLLBACK'); return sendJson(res, 400, { error: 'ভুল কাজ' }); }
        after = Math.round(after * 100) / 100;
        await c.query('UPDATE wallets SET balance=$2, updated_at=now() WHERE user_sub=$1', [sub, after]);
        await c.query('INSERT INTO wallet_log (user_sub, delta, balance_after, note) VALUES ($1,$2,$3,$4)', [sub, Math.round((after - before) * 100) / 100, after, note || ('admin: ' + action)]);
        await c.query('COMMIT');
        return sendJson(res, 200, { ok: true, balance: after });
      } catch (e) {
        try { await c.query('ROLLBACK'); } catch (_) {}
        throw e;
      } finally { c.release(); }
    }

    if (req.method === 'POST' && pathname === '/api/admin/block') {
      const b = await readJson(req, 2048);
      const sub = String(b.sub || '').slice(0, 200);
      if (!sub) return sendJson(res, 400, { error: 'ইউজার পাওয়া যায়নি' });
      if (b.action === 'block') {
        const r = await pool.query(
          'INSERT INTO blocked_users (user_sub, email, name, reason) SELECT user_sub, email, name, $2 FROM wallets WHERE user_sub=$1 ' +
          'ON CONFLICT (user_sub) DO UPDATE SET reason = EXCLUDED.reason', [sub, String(b.reason || '').slice(0, 160)]);
        if (!r.rowCount) return sendJson(res, 404, { error: 'ইউজার পাওয়া যায়নি' });
        return sendJson(res, 200, { ok: true });
      }
      if (b.action === 'unblock') {
        await pool.query('DELETE FROM blocked_users WHERE user_sub=$1', [sub]);
        return sendJson(res, 200, { ok: true });
      }
      return sendJson(res, 400, { error: 'ভুল কাজ' });
    }

    if (req.method === 'GET' && pathname === '/api/admin/payments') {
      const r = await pool.query(
        'SELECT p.id, p.name, p.email, p.amount, p.method, p.sender, p.trxid, p.status, p.created_at, p.decided_at, ' +
        '(SELECT s.amount FROM sms_in s WHERE upper(s.trxid)=upper(p.trxid) AND s.ok LIMIT 1) AS sms_amount ' +
        'FROM payments p ' + (all ? '' : "WHERE p.status='pending' ") + 'ORDER BY p.id DESC LIMIT 100');
      return sendJson(res, 200, { payments: r.rows.map(function (x) { x.id = Number(x.id); x.amount = Number(x.amount); x.sms_amount = x.sms_amount == null ? null : Number(x.sms_amount); return x; }) });
    }

    if (req.method === 'GET' && pathname === '/api/admin/orders') {
      const r = await pool.query(
        'SELECT o.id, o.name, o.email, o.product_title, o.pkg_label, o.price, o.player_uid, o.status, o.created_at, o.done_at, v.code AS voucher ' +
        'FROM orders o LEFT JOIN vouchers v ON v.order_id = o.id ' +
        (all ? '' : "WHERE o.status='pending' ") + 'ORDER BY o.id DESC LIMIT 100');
      return sendJson(res, 200, { orders: r.rows.map(function (x) { return Object.assign(fmtOrder(x), { name: x.name, email: x.email, voucher: x.voucher || null }); }) });
    }

    if (req.method === 'GET' && pathname === '/api/admin/phone-events') {
      const r = await pool.query('SELECT id, kind, source, body, created_at FROM phone_events ORDER BY id DESC LIMIT 40');
      return sendJson(res, 200, { events: r.rows });
    }

    if (req.method === 'GET' && pathname === '/api/admin/sms') {
      const r = await pool.query('SELECT id, method, amount, trxid, sender, raw, ok, payment_id, created_at FROM sms_in ORDER BY id DESC LIMIT 40');
      return sendJson(res, 200, { sms: r.rows.map(function (x) { x.amount = x.amount == null ? null : Number(x.amount); return x; }), enabled: SMS_SECRET.length >= 12 });
    }

    if (req.method === 'POST' && pathname === '/api/admin/payment') {
      const b = await readJson(req, 2048);
      const id = Number(b.id);
      if (!Number.isInteger(id) || id < 1) return sendJson(res, 400, { error: 'ভুল আইডি' });
      if (b.action === 'reject') {
        const r = await pool.query("UPDATE payments SET status='rejected', decided_at=now() WHERE id=$1 AND status='pending'", [id]);
        if (!r.rowCount) return sendJson(res, 400, { error: 'এটা আগেই প্রসেস হয়ে গেছে' });
        return sendJson(res, 200, { ok: true });
      }
      if (b.action === 'approve') {
        const c = await pool.connect();
        try {
          await c.query('BEGIN');
          const r = await c.query("UPDATE payments SET status='approved', decided_at=now() WHERE id=$1 AND status IN ('pending','rejected') RETURNING user_sub, email, name, amount", [id]);
          if (!r.rowCount) { await c.query('ROLLBACK'); return sendJson(res, 400, { error: 'এটা আগেই প্রসেস হয়ে গেছে' }); }
          await creditWallet(c, r.rows[0], 'Deposit #' + id);
          await c.query('COMMIT');
          return sendJson(res, 200, { ok: true });
        } catch (e) {
          try { await c.query('ROLLBACK'); } catch (_) {}
          if (e && e.code === '23505') return sendJson(res, 400, { error: 'এই TrxID দিয়ে আরেকটা পেমেন্ট আগেই আছে, তাই এটা Approve করা যাচ্ছে না' });
          throw e;
        } finally { c.release(); }
      }
      return sendJson(res, 400, { error: 'ভুল কাজ' });
    }

    if (req.method === 'POST' && pathname === '/api/admin/order') {
      const b = await readJson(req, 2048);
      const id = Number(b.id);
      if (!Number.isInteger(id) || id < 1) return sendJson(res, 400, { error: 'ভুল আইডি' });
      if (b.action === 'complete') {
        const r = await pool.query("UPDATE orders SET status='completed', done_at=now() WHERE id=$1 AND status='pending'", [id]);
        if (!r.rowCount) return sendJson(res, 400, { error: 'এটা আগেই প্রসেস হয়ে গেছে' });
        return sendJson(res, 200, { ok: true });
      }
      if (b.action === 'cancel') {
        if (autoBusy.has(id)) return sendJson(res, 409, { error: 'অটো টপআপ চলছে, ১ মিনিট পরে আবার চেষ্টা করুন' });
        const c = await pool.connect();
        try {
          await c.query('BEGIN');
          const r = await c.query("UPDATE orders SET status='cancelled', done_at=now() WHERE id=$1 AND status='pending' RETURNING user_sub, email, name, price", [id]);
          if (!r.rowCount) { await c.query('ROLLBACK'); return sendJson(res, 400, { error: 'এটা আগেই প্রসেস হয়ে গেছে' }); }
          const o = r.rows[0];
          await creditWallet(c, { user_sub: o.user_sub, email: o.email, name: o.name, amount: o.price }, 'Refund order #' + id);
          await c.query("UPDATE vouchers SET status='free', order_id=NULL WHERE order_id=$1 AND status='reserved'", [id]);
          await c.query('COMMIT');
          return sendJson(res, 200, { ok: true });
        } catch (e) {
          try { await c.query('ROLLBACK'); } catch (_) {}
          throw e;
        } finally { c.release(); }
      }
      return sendJson(res, 400, { error: 'ভুল কাজ' });
    }
    return sendJson(res, 404, { error: 'Not found' });
  } catch (e) {
    console.log('admin pay error:', e && e.message);
    return sendJson(res, 500, { error: 'ডাটাবেস সমস্যা হয়েছে' });
  }
}


// ---------- SEO: আলাদা ল্যান্ডিং পেজ + sitemap.xml + robots.txt ----------
// হোম পেজের সার্ভিসগুলো #hash দিয়ে চলে, Google সেগুলো আলাদা পেজ ধরে না। তাই প্রতিটার জন্য আলাদা URL (দাম/প্যাকেজ অটো আপডেট হয়)।
const SEO_PAGES = {
  '/free-fire-diamond-topup': { key: 'uid', hash: 'uid-topup', name: 'Free Fire Diamond Topup',
    title: 'Free Fire Diamond Topup Bangladesh – UID দিয়ে ডায়মন্ড টপআপ | Kom TopUp',
    desc: 'বাংলাদেশে Free Fire UID টপআপ। শুধু প্লেয়ার UID দিয়ে ডায়মন্ড কিনুন, বিকাশ/নগদে পেমেন্ট। দাম ও প্যাকেজ দেখুন।',
    intro: 'Kom TopUp-এ আপনি শুধু আপনার Free Fire প্লেয়ার UID দিয়ে সরাসরি ডায়মন্ড টপআপ করতে পারবেন। পাসওয়ার্ড বা লগইন তথ্য দেওয়ার দরকার নেই। প্যাকেজ বেছে নিন, বিকাশ বা নগদে পেমেন্ট করুন, আর অর্ডারের অবস্থা "My Orders" থেকে দেখুন।' },
  '/free-fire-likes': { key: 'ff', hash: 'ff-likes', name: 'Free Fire Likes',
    title: 'Free Fire Likes কিনুন – FF Likes প্যাকেজ বাংলাদেশ | Kom TopUp',
    desc: 'Free Fire প্রোফাইলের জন্য FF Likes প্যাকেজ। শুধু UID দিয়ে অর্ডার করুন, বিকাশ/নগদে পেমেন্ট।',
    intro: 'আপনার Free Fire প্রোফাইলের জন্য Likes প্যাকেজ এখান থেকে অর্ডার করতে পারবেন। অর্ডার করতে শুধু প্লেয়ার UID লাগে। নিচের প্যাকেজ তালিকা থেকে পছন্দের প্যাকেজটি বেছে নিন।' },
  '/weekly-monthly-membership': { key: 'wm', hash: 'weekly-monthly', name: 'Weekly / Monthly Membership',
    title: 'Free Fire Weekly Monthly Membership কিনুন বাংলাদেশ | Kom TopUp',
    desc: 'Free Fire Weekly ও Monthly মেম্বারশিপ UID দিয়ে কিনুন। দাম দেখুন, বিকাশ/নগদে পেমেন্ট করুন।',
    intro: 'Free Fire-এর Weekly ও Monthly মেম্বারশিপ এখন আপনার UID দিয়েই অর্ডার করা যায়। নিচে বর্তমান দামসহ প্যাকেজগুলো দেখুন এবং পছন্দেরটি অর্ডার করুন।' },
  '/weekly-lite-membership': { key: 'wl', hash: 'weekly-lite', name: 'Weekly Lite Membership',
    title: 'Free Fire Weekly Lite Membership কিনুন | Kom TopUp',
    desc: 'Free Fire Weekly Lite মেম্বারশিপ কম দামে UID দিয়ে অর্ডার করুন। বিকাশ/নগদে পেমেন্ট।',
    intro: 'Weekly Lite মেম্বারশিপ কম খরচে নিয়মিত সুবিধা পেতে চাওয়া প্লেয়ারদের জন্য। শুধু UID দিয়ে অর্ডার করা যায়, প্যাকেজ ও দাম নিচে দেখুন।' },
  '/level-up-pass': { key: 'lu', hash: 'level-up-pass', name: 'Level Up Pass',
    title: 'Free Fire Level Up Pass কিনুন বাংলাদেশ | Kom TopUp',
    desc: 'Free Fire Level Up Pass UID দিয়ে কিনুন। প্যাকেজ ও দাম দেখুন, বিকাশ/নগদে পেমেন্ট করুন।',
    intro: 'Level Up Pass কিনতে আপনার Free Fire UID দিন, বাকি কাজ আমরা দেখব। নিচের তালিকায় বর্তমান প্যাকেজ ও দাম আছে।' },
  '/indonesia-server-topup': { key: 'in', hash: 'indonesia-server', name: 'Indonesia Server Topup',
    title: 'Free Fire Indonesia Server Topup বাংলাদেশ | Kom TopUp',
    desc: 'Free Fire Indonesia সার্ভারের জন্য ডায়মন্ড টপআপ। UID দিয়ে অর্ডার, বিকাশ/নগদে পেমেন্ট।',
    intro: 'আপনার অ্যাকাউন্ট Indonesia সার্ভারে হলে এখান থেকে সেই সার্ভারের জন্য টপআপ করতে পারবেন। অর্ডারের আগে UID ও সার্ভার ঠিক আছে কিনা মিলিয়ে নিন।' },
  '/free-fire-uid-checker': { key: 'uc', hash: 'uid-checker', name: 'Free Fire UID Checker',
    title: 'Free Fire UID Checker – UID দিয়ে প্লেয়ারের নাম দেখুন | Kom TopUp',
    desc: 'Free Fire UID দিয়ে প্লেয়ারের নাম চেক করুন। টপআপের আগে UID ঠিক আছে কিনা মিলিয়ে নিন।',
    intro: 'অর্ডারের আগে UID ভুল হয়েছে কিনা দেখতে UID Checker ব্যবহার করুন। UID লিখলে প্লেয়ারের নাম দেখা যাবে, তাই ভুল অ্যাকাউন্টে টপআপের ঝুঁকি কমে।' }
};
const seoEsc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

function sendSeoPage(req, res, slug) {
  const pg = SEO_PAGES[slug], base = baseUrl(req), url = base + slug;
  const pkgs = pg.key === 'uc' ? [] : productPackages(pg.key).filter(function (p) { return !p.off && Number(p.price) > 0; });
  const rows = pkgs.map(function (p) { return '<tr><td>' + seoEsc(p.label || p.name) + '</td><td>৳ ' + seoEsc(Number(p.price)) + '</td></tr>'; }).join('');
  const faq = [
    ['কীভাবে ' + pg.name + ' অর্ডার করব?', 'নিচের "অর্ডার করুন" বাটনে চাপ দিয়ে Google দিয়ে লগইন করুন, প্যাকেজ ও প্লেয়ার UID দিন। ওয়ালেটে ব্যালেন্স না থাকলে আগে Add Money করুন।'],
    ['কোন পেমেন্ট মেথডে টাকা দেওয়া যায়?', 'বিকাশ ও নগদের মাধ্যমে Add Money করা যায়। টাকা পাঠানোর পর ট্রানজেকশন আইডি (TrxID) দিয়ে ভেরিফাই করতে হয়।'],
    ['অ্যাকাউন্টের পাসওয়ার্ড দিতে হবে কি?', 'না। অর্ডারের জন্য শুধু প্লেয়ার UID লাগে, পাসওয়ার্ড বা ওটিপি কখনো চাওয়া হয় না।']
  ];
  const others = Object.keys(SEO_PAGES).filter(function (k) { return k !== slug; }).map(function (k) { return '<a href="' + k + '">' + seoEsc(SEO_PAGES[k].name) + '</a>'; }).join('');
  const ld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Kom TopUp', item: base + '/' },
      { '@type': 'ListItem', position: 2, name: pg.name, item: url } ] },
    { '@type': 'FAQPage', mainEntity: faq.map(function (f) { return { '@type': 'Question', name: f[0], acceptedAnswer: { '@type': 'Answer', text: f[1] } }; }) }
  ] };
  const html = '<!DOCTYPE html><html lang="bn"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>' + seoEsc(pg.title) + '</title><meta name="description" content="' + seoEsc(pg.desc) + '">' +
    '<link rel="canonical" href="' + seoEsc(url) + '"><meta name="robots" content="index,follow">' +
    '<meta property="og:type" content="website"><meta property="og:image" content="' + seoEsc(base + '/Main%20logo.jpg') + '"><meta property="og:title" content="' + seoEsc(pg.title) + '"><meta property="og:description" content="' + seoEsc(pg.desc) + '"><meta property="og:url" content="' + seoEsc(url) + '">' +
    '<link rel="icon" type="image/jpeg" href="/Main%20logo.jpg">' +
    '<script type="application/ld+json">' + JSON.stringify(ld).replace(/</g, '\\u003c') + '</script>' +
    '<style>:root{--bg:#f5f8ff;--card:#fff;--bd:#e1e8f5;--v:#2563eb;--tx:#0f172a;--mu:#555c75}*{box-sizing:border-box}body{margin:0;font-family:Inter,"Noto Sans Bengali",Roboto,system-ui,sans-serif;background:var(--bg);color:var(--tx);line-height:1.8}main{max-width:720px;margin:0 auto;padding:18px 16px 60px}' +
    'a{color:var(--v)}.bc{font-size:13px;color:var(--mu)}.box{background:var(--card);border:1px solid var(--bd);border-radius:18px;padding:6px 20px 22px;margin:12px 0}h1{font-size:22px;margin:14px 0 4px}h2{font-size:17px;margin:20px 0 4px}p{margin:6px 0;color:var(--mu);font-size:15px}' +
    'table{width:100%;border-collapse:collapse;font-size:15px}td{padding:9px 6px;border-bottom:1px solid var(--bd)}td:last-child{text-align:right;font-weight:700}.cta{display:block;text-align:center;background:var(--v);color:#fff;text-decoration:none;font-weight:800;padding:14px;border-radius:14px;margin:16px 0}.links a{display:inline-block;margin:4px 10px 4px 0;font-size:14px}</style></head><body><main>' +
    '<div class="bc"><a href="/">Kom TopUp</a> › ' + seoEsc(pg.name) + '</div>' +
    '<div class="box"><h1>' + seoEsc(pg.name) + ' – বাংলাদেশ</h1><p>' + seoEsc(pg.intro) + '</p>' +
    (rows ? '<h2>প্যাকেজ ও দাম</h2><table>' + rows + '</table>' : '') +
    '<a class="cta" href="/#' + pg.hash + '">অর্ডার করুন →</a>' +
    '<h2>অর্ডার করার ধাপ</h2><p>১. Google দিয়ে লগইন করুন। ২. Add Money থেকে বিকাশ বা নগদে ব্যালেন্স যোগ করুন। ৩. প্যাকেজ ও প্লেয়ার UID দিয়ে অর্ডার করুন। ৪. "My Orders" থেকে অবস্থা দেখুন।</p>' +
    '<h2>সাধারণ প্রশ্ন</h2>' + faq.map(function (f) { return '<p><b>' + seoEsc(f[0]) + '</b><br>' + seoEsc(f[1]) + '</p>'; }).join('') + '</div>' +
    '<div class="box links"><h2>আরও সার্ভিস</h2>' + others + '<a href="/">হোম</a><a href="/legal.html#terms">Terms</a><a href="/legal.html#privacy">Privacy</a></div></main></body></html>';
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' });
  res.end(req.method === 'HEAD' ? undefined : html);
}
function sendSitemap(req, res) {
  const base = baseUrl(req);
  const urls = ['/'].concat(Object.keys(SEO_PAGES), ['/legal.html']);
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map(function (u) { return '  <url><loc>' + seoEsc(base + u) + '</loc></url>'; }).join('\n') + '\n</urlset>\n';
  res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
  res.end(req.method === 'HEAD' ? undefined : xml);
}
function sendRobots(req, res) {
  const txt = 'User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nDisallow: /auth/\n\nSitemap: ' + baseUrl(req) + '/sitemap.xml\n';
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
  res.end(req.method === 'HEAD' ? undefined : txt);
}

const server = http.createServer((req, res) => {
  ready.then(function () { handle(req, res); }).catch(function () {
    try { res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('500 Internal Server Error'); } catch (e) {}
  });
});

function send404(res) {
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('404 Not Found');
}

function handle(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Strict-Transport-Security', 'max-age=15552000');
  if (req.url === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(req.method === 'HEAD' ? undefined : 'ok');
  }
  let pathname;
  try {
    pathname = decodeURI(req.url.split('?')[0]);
  } catch (e) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('400 Bad Request');
  }

  if (pathname.startsWith('/api/')) {
    return handleApi(req, res, pathname);
  }

  if (pathname === '/admin/site' || pathname === '/admin/site/') {
    return fs.readFile(path.join(ROOT_DIR, 'admin.html'), function (err, data) {
      if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('admin.html পাওয়া যায়নি'); }
      res.writeHead(200, { 'Content-Type': MIME_TYPES['.html'], 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' });
      res.end(data);
    });
  }

  if (pathname === '/admin' || pathname === '/admin/') {
    const f = path.join(ROOT_DIR, 'panel.html');
    return fs.readFile(f, function (err, data) {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('panel.html পাওয়া যায়নি');
      }
      res.writeHead(200, {
        'Content-Type': MIME_TYPES['.html'],
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex, nofollow',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'no-referrer'
      });
      res.end(data);
    });
  }

  if (pathname === '/admin/payments' || pathname === '/admin/payments/') {
    return fs.readFile(path.join(ROOT_DIR, 'payments.html'), function (err, data) {
      if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('payments.html পাওয়া যায়নি'); }
      res.writeHead(200, { 'Content-Type': MIME_TYPES['.html'], 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' });
      res.end(data);
    });
  }

  if (pathname.startsWith('/auth/')) {
    return handleAuth(req, res, pathname).catch(function () { try { redirect(res, '/?login=failed#login'); } catch (e) {} });
  }

  if (pathname === '/me.js') {
    const site = req.headers['sec-fetch-site'];
    const u = (site && site !== 'same-origin' && site !== 'none') ? null : getUser(req);
    const me = u ? { loggedIn: true, name: u.name, email: u.email, picture: u.picture } : { loggedIn: false };
    res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end('window.__ME=' + JSON.stringify(me).replace(/</g, '\\u003c') + ';');
  }

  if (pathname.startsWith('/uploads/')) {
    const name = pathname.slice('/uploads/'.length);
    if (!SAFE_FILE.test(name)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 Not Found');
    }
    return serveFile(path.join(UPLOAD_DIR, name), res, 'public, max-age=31536000, immutable');
  }

  if (pathname === '/' || pathname === '' || pathname === '/index.html' || pathname === '/FFX.html') {
    return sendHome(req, res);
  }

  if (req.method === 'GET' || req.method === 'HEAD') {
    if (pathname === '/robots.txt') return sendRobots(req, res);
    if (pathname === '/sitemap.xml') return sendSitemap(req, res);
    const slug = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
    if (slug === '/free-fire-uid-checker') {
      return fs.readFile(path.join(ROOT_DIR, 'uid-checker.html'), function (e, buf) {
        if (e) return sendSeoPage(req, res, slug);
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' });
        res.end(req.method === 'HEAD' ? undefined : buf);
      });
    }
    if (Object.prototype.hasOwnProperty.call(SEO_PAGES, slug)) return sendSeoPage(req, res, slug);
  }

  const filePath = path.normalize(path.join(ROOT_DIR, pathname));
  const rel = path.relative(ROOT_DIR, filePath);
  const base = path.basename(filePath).toLowerCase();
  const insideData = filePath === DATA_DIR || filePath.startsWith(DATA_DIR + path.sep);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('403 Forbidden');
  }
  if (insideData || BLOCKED_NAMES.has(base) || base.startsWith('.') || rel.split(path.sep).some(function (p) { return p === 'node_modules' || p.startsWith('.'); })) {
    return send404(res);
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) return send404(res);
    serveFile(filePath, res, 'public, max-age=3600');
  });
}

function serveFile(filePath, res, cache) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  const stream = fs.createReadStream(filePath);
  stream.on('open', () => {
    res.setHeader('Content-Type', contentType);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', cache || 'public, max-age=3600');
    stream.pipe(res);
  });
  stream.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
    } else {
      res.end();
    }
  });
}

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
  setupTgWebhook();
  startPayExpiry();
  if (!ADMIN_PASSWORD) console.log('⚠️  FFX-PASS সেট করা নেই — /admin লগইন বন্ধ থাকবে');
  if (!USE_GH && !process.env.DATA_DIR) console.log('⚠️  FFX-G বা DATA_DIR সেট নেই — Render এ restart/deploy হলে আপলোড ও সেটিংস মুছে যাবে');
  if (pool && SMS_SECRET.length >= 12) console.log('SMS অটো ভেরিফাই চালু — বিশ্বস্ত প্রেরক: ' + SMS_SENDERS.join(', ') + ' | অটো Approve সীমা: ৳' + AUTO_MAX);
  console.log(GOOGLE_READY ? 'Google login: চালু' : '⚠️  Google login বন্ধ — ' + [
    G_ID ? 'GOOGLE-ID আছে' : 'GOOGLE-ID নেই/ফাঁকা',
    G_SECRET ? 'GOOGLE-SECRET আছে' : 'GOOGLE-SECRET নেই/ফাঁকা',
    SESSION_SECRET.length >= 16 ? 'SESSION_SECRET আছে' : (SESSION_SECRET ? 'SESSION_SECRET খুব ছোট (' + SESSION_SECRET.length + ' অক্ষর, ১৬+ লাগবে)' : 'SESSION_SECRET নেই/ফাঁকা')
  ].join(', '));
  console.log(USE_GH ? 'Storage: GitHub (' + (GH_REPO || '?') + ' @ ' + GH_BRANCH + ')' : 'Storage: লোকাল (FFX-G সেট করা নেই)');
});
