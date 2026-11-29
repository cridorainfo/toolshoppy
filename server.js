'use strict';
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
const os = require('os');
const crypto = require('crypto');
const { spawn } = require('child_process');
const express = require('express');
const multer = require('multer');
const QRCode = require('qrcode');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');

const { db, save, FILES_DIR, TMP_DIR, SCANS_DIR } = require('./lib/store');
const auth = require('./lib/auth');
const pricing = require('./lib/pricing');
const printer = require('./lib/printer');
const routing = require('./lib/printer-routing');
const scanner = require('./lib/scanner');
const { version } = require('./package.json');
const online = require('./lib/online').createOnline();
const { processUpload, docsSupported, UserError } = require('./lib/convert');

const PORT = Number(process.env.PORT) || 3000;
const MAX_FILES_PER_ORDER = 15;
const HISTORY_DAYS = 60;
const UPI_RE = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,63}$/;
const ID_RE = /^[a-f0-9]{32}$/;
const FID_RE = /^[a-f0-9]{16}$/;
const TERMINAL = new Set(['printed', 'rejected', 'expired', 'failed']);

const app = express();
app.disable('x-powered-by');

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
  );
  next();
});
app.use(express.json({ limit: '50kb' }));

// ---------- helpers ----------
function limiter({ windowMs, max }) {
  const hits = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
  }, 60000).unref();
  return (req, res, next) => {
    const key = req.ip;
    const now = Date.now();
    let h = hits.get(key);
    if (!h || h.reset < now) {
      h = { n: 0, reset: now + windowMs };
      hits.set(key, h);
    }
    if (++h.n > max) return res.status(429).json({ error: 'Too many requests. Please wait a moment.' });
    next();
  };
}
const createLimit = limiter({ windowMs: 60 * 60 * 1000, max: 40 });
const uploadLimit = limiter({ windowMs: 60 * 1000, max: 30 });
const loginLimit = limiter({ windowMs: 5 * 60 * 1000, max: 10 });

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const touch = (o) => { o.updatedAt = Date.now(); };

function newCode() {
  const used = new Set(Object.values(db.orders).map((o) => o.code));
  for (let digits = 4; digits <= 6; digits++) {
    for (let i = 0; i < 30; i++) {
      const n = crypto.randomInt(10 ** (digits - 1), 10 ** digits);
      const code = 'PS-' + n;
      if (!used.has(code)) return code;
    }
  }
  return 'PS-' + Date.now();
}

function getOrder(req, res) {
  const o = ID_RE.test(req.params.id) ? db.orders[req.params.id] : null;
  if (o && o.source === 'online' && !req.path.startsWith('/api/admin/')) { res.status(404).json({ error: 'Order not found.' }); return null; }
  if (o && o.source === 'online' && Date.now() >= o.expiresAt) { online.cleanup(); res.status(410).json({ error: 'Order expired.' }); return null; }
  if (!o) {
    res.status(404).json({ error: 'Order not found.' });
    return null;
  }
  return o;
}

const prices = (o) => o.priceSnapshot || db.settings.prices;
const colorEnabled = () => !!db.settings.colorPrinter;
const NO_COLOR = 'Colour printing is not available at this shop. Choose Black & white.';
const NO_DUPLEX = 'Both-sides printing is not available for this choice. Choose One side.';
const duplexAllowed = (color) => routing.duplexAllowed(db.settings, color);

function viewFile(o, f) {
  const p = prices(o);
  return {
    id: f.id,
    name: f.name,
    pages: f.pages,
    color: f.color,
    duplex: f.duplex,
    copies: f.copies,
    sheets: pricing.sheetsFor(f),
    rate: pricing.ratePaise(p, f) / 100,
    cost: pricing.filePaise(p, f) / 100,
    deleted: !!f.deleted,
  };
}

function viewOrder(o) {
  const p = prices(o);
  return {
    id: o.id,
    source: o.source || 'wifi',
    expiresAt: o.expiresAt || null,
    code: o.code,
    status: o.status,
    customerName: o.customerName || '',
    files: o.files.map((f) => viewFile(o, f)),
    total: pricing.orderPaise(p, o) / 100,
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
    paidClaimedAt: o.paidClaimedAt || null,
    approvedAt: o.approvedAt || null,
    printedAt: o.printedAt || null,
    paidMethod: o.paidMethod || '',
    dryRun: !!o.dryRun,
    error: o.error || '',
    rejectReason: o.rejectReason || '',
  };
}

function upiQuery(o) {
  const s = db.settings;
  const e = encodeURIComponent;
  const amount = (pricing.orderPaise(prices(o), o) / 100).toFixed(2);
  return `pa=${s.upiId}&pn=${e(s.payeeName || s.shopName)}&am=${amount}&cu=INR&tn=${e('Print ' + o.code)}&tr=${e(o.code)}`;
}

async function customerView(o) {
  const v = viewOrder(o);
  delete v.error;
  if (o.status === 'awaiting_payment') {
    const q = upiQuery(o);
    const upi = `upi://pay?${q}`;
    v.upi = {
      id: db.settings.upiId,
      link: upi,
      gpay: `tez://upi/pay?${q}`,
      phonepe: `phonepe://pay?${q}`,
      paytm: `paytmmp://pay?${q}`,
      qr: await QRCode.toDataURL(upi, { margin: 1, width: 360, errorCorrectionLevel: 'M' }),
    };
  }
  return v;
}

function deleteFiles(o) {
  for (const f of o.files) {
    if (!f.deleted) {
      fsp.unlink(path.join(FILES_DIR, f.id + '.pdf')).catch(() => {});
      f.deleted = true;
    }
  }
}

function fixName(n) {
  // busboy hands over UTF-8 names as latin1; undo that unless it is already decoded
  let name = String(n || 'file');
  if (!/[^\x00-\xff]/.test(name)) name = Buffer.from(name, 'latin1').toString('utf8');
  name = name.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return name.slice(0, 120) || 'file';
}

function startPrint(o) {
  if (o.source === 'online' && Date.now() >= o.expiresAt) { online.cleanup(); return; }
  o.status = 'printing';
  o.approvedAt = o.approvedAt || Date.now();
  o.error = '';
  touch(o);
  save();
  (async () => {
    try {
      // Check before the first page goes out, so a mixed order is not left half printed.
      if (!colorEnabled() && o.files.some((f) => f.color)) {
        throw new Error('This order has colour pages but no colour printer is set. Choose one in Settings, then print again.');
      }
      if (o.files.some((f) => f.duplex && !duplexAllowed(f.color))) {
        throw new Error('This order asks for both sides, which is turned off for that printer. Change it in Settings, then print again.');
      }
      for (const f of o.files) {
        if (o.source === 'online' && Date.now() >= o.expiresAt) throw new Error('Online order expired.');
        if (f.deleted) throw new Error('Files were already deleted, so this order cannot be printed again.');
        await printer.printFile(path.join(FILES_DIR, f.id + '.pdf'), { ...f, expiresAt: o.source === 'online' ? o.expiresAt : undefined }, db.settings);
      }
      o.status = 'printed';
      o.printedAt = Date.now();
      o.dryRun = !!db.settings.dryRun;
    } catch (e) {
      o.status = 'failed';
      o.error = String((e && e.message) || e).slice(0, 300);
      console.error(`Print failed for ${o.code}:`, o.error);
    }
    touch(o);
    save();
  })();
}

// ---------- network addresses ----------
function lanAddresses() {
  const bad = /virtual|vethernet|vmware|vbox|wsl|docker|hyper-v|loopback|bluetooth|tailscale|zerotier/i;
  const good = /wi-?fi|wlan|wireless|ethernet/i;
  const out = [];
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    for (const a of addrs || []) {
      if (a.family === 'IPv4' && !a.internal) {
        out.push({ name, ip: a.address, score: (good.test(name) ? 2 : 0) - (bad.test(name) ? 3 : 0) });
      }
    }
  }
  return out.sort((a, b) => b.score - a.score).map(({ name, ip }) => ({ name, url: `http://${ip}:${PORT}/` }));
}

function customerUrl() {
  if (db.settings.publicUrl) return db.settings.publicUrl.replace(/\/?$/, '/');
  const l = lanAddresses();
  return l.length ? l[0].url : `http://localhost:${PORT}/`;
}

// ---------- public (customer) API ----------
app.get('/api/config', (req, res) => {
  const s = db.settings;
  res.json({
    shopName: s.shopName,
    prices: s.prices,
    colorEnabled: colorEnabled(),
    duplex: { bw: duplexAllowed(false), color: duplexAllowed(true) },
    paymentsReady: UPI_RE.test(s.upiId),
    docsSupported: docsSupported(),
    maxFileMB: s.maxFileMB,
    maxPagesPerFile: s.maxPagesPerFile,
    maxFiles: MAX_FILES_PER_ORDER,
  });
});

app.post('/api/orders', createLimit, (req, res) => {
  const id = crypto.randomBytes(16).toString('hex');
  const o = {
    id,
    code: newCode(),
    status: 'draft',
    files: [],
    customerName: '',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  db.orders[id] = o;
  save();
  res.status(201).json(viewOrder(o));
});

app.get('/api/orders/:id', wrap(async (req, res) => {
  const o = getOrder(req, res);
  if (!o) return;
  res.json(await customerView(o));
}));

function uploadMw(req, res, next) {
  const m = multer({
    dest: TMP_DIR,
    limits: { fileSize: db.settings.maxFileMB * 1024 * 1024, files: 10 },
  }).array('files', 10);
  m(req, res, (err) => {
    if (!err) return next();
    let msg = 'Upload failed. Please try again.';
    if (err.code === 'LIMIT_FILE_SIZE') msg = `A file is too large. The limit is ${db.settings.maxFileMB} MB per file.`;
    else if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') msg = 'Please add up to 10 files at a time.';
    res.status(400).json({ error: msg });
  });
}

app.post('/api/orders/:id/files', uploadLimit, (req, res, next) => {
  const o = getOrder(req, res);
  if (!o) return;
  if (o.status !== 'draft') return res.status(409).json({ error: 'This order can no longer be changed.' });
  next();
}, uploadMw, wrap(async (req, res) => {
  const o = db.orders[req.params.id];
  const errors = [];
  for (const f of req.files || []) {
    const name = fixName(f.originalname);
    try {
      if (o.status !== 'draft') throw new UserError('This order can no longer be changed.');
      if (o.files.length >= MAX_FILES_PER_ORDER) throw new UserError(`You can add up to ${MAX_FILES_PER_ORDER} files per order.`);
      const r = await processUpload(f.path, name, db.settings.maxPagesPerFile);
      o.files.push({ id: r.fileId, name, pages: r.pages, landscape: r.landscape, color: false, duplex: false, copies: 1 });
    } catch (e) {
      if (!(e instanceof UserError)) console.error('Upload processing failed:', e);
      errors.push({ name, error: e instanceof UserError ? e.message : 'Could not process this file.' });
    } finally {
      fsp.unlink(f.path).catch(() => {});
    }
  }
  touch(o);
  save();
  res.json({ order: await customerView(o), errors });
}));

app.patch('/api/orders/:id/files/:fid', wrap(async (req, res) => {
  const o = getOrder(req, res);
  if (!o) return;
  if (o.status !== 'draft') return res.status(409).json({ error: 'This order can no longer be changed.' });
  const f = FID_RE.test(req.params.fid) && o.files.find((x) => x.id === req.params.fid);
  if (!f) return res.status(404).json({ error: 'File not found.' });
  const b = req.body || {};
  const wantColor = typeof b.color === 'boolean' ? b.color : f.color;
  if (b.duplex === true && !duplexAllowed(wantColor)) return res.status(400).json({ error: NO_DUPLEX });
  if ('color' in b) {
    if (typeof b.color !== 'boolean') return res.status(400).json({ error: 'Invalid colour option.' });
    if (b.color && !colorEnabled()) return res.status(400).json({ error: NO_COLOR });
    f.color = b.color;
  }
  if ('duplex' in b) {
    if (typeof b.duplex !== 'boolean') return res.status(400).json({ error: 'Invalid sides option.' });
    f.duplex = b.duplex;
  }
  // Switching to a printer that cannot do both sides drops back to one side.
  if (!duplexAllowed(f.color)) f.duplex = false;
  if ('copies' in b) {
    if (!Number.isInteger(b.copies) || b.copies < 1 || b.copies > 99) return res.status(400).json({ error: 'Copies must be 1 to 99.' });
    f.copies = b.copies;
  }
  touch(o);
  save();
  res.json(await customerView(o));
}));

app.delete('/api/orders/:id/files/:fid', wrap(async (req, res) => {
  const o = getOrder(req, res);
  if (!o) return;
  if (o.status !== 'draft') return res.status(409).json({ error: 'This order can no longer be changed.' });
  const i = FID_RE.test(req.params.fid) ? o.files.findIndex((x) => x.id === req.params.fid) : -1;
  if (i < 0) return res.status(404).json({ error: 'File not found.' });
  const [f] = o.files.splice(i, 1);
  fsp.unlink(path.join(FILES_DIR, f.id + '.pdf')).catch(() => {});
  touch(o);
  save();
  res.json(await customerView(o));
}));

app.post('/api/orders/:id/checkout', wrap(async (req, res) => {
  const o = getOrder(req, res);
  if (!o) return;
  if (o.status !== 'draft') return res.status(409).json({ error: 'This order was already submitted.' });
  if (!UPI_RE.test(db.settings.upiId)) return res.status(503).json({ error: 'Online payment is not set up yet. Please ask the shop.' });
  if (!o.files.length) return res.status(400).json({ error: 'Add at least one file first.' });
  if (!colorEnabled() && o.files.some((f) => f.color)) return res.status(400).json({ error: NO_COLOR });
  if (o.files.some((f) => f.duplex && !duplexAllowed(f.color))) return res.status(400).json({ error: NO_DUPLEX });
  const total = pricing.orderPaise(db.settings.prices, o);
  if (total < 100) return res.status(400).json({ error: 'The total must be at least ₹1.' });
  const name = String((req.body || {}).name || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 40);
  o.customerName = name;
  o.priceSnapshot = JSON.parse(JSON.stringify(db.settings.prices));
  o.status = 'awaiting_payment';
  touch(o);
  save();
  res.json(await customerView(o));
}));

// Customer goes back to change files/options (only before they have said they paid).
app.post('/api/orders/:id/reopen', wrap(async (req, res) => {
  const o = getOrder(req, res);
  if (!o) return;
  if (o.status !== 'awaiting_payment') return res.status(409).json({ error: 'This order can no longer be changed.' });
  o.status = 'draft';
  delete o.priceSnapshot;
  touch(o);
  save();
  res.json(await customerView(o));
}));

// "I have paid" - this is a claim. The shopkeeper checks their UPI app and approves.
app.post('/api/orders/:id/paid', wrap(async (req, res) => {
  const o = getOrder(req, res);
  if (!o) return;
  if (o.status === 'awaiting_payment') {
    o.status = 'paid_claimed';
    o.paidClaimedAt = Date.now();
    o.paidMethod = 'upi';
    touch(o);
    save();
    if (!db.settings.requireApproval) startPrint(o);
  } else if (o.status !== 'paid_claimed') {
    return res.status(409).json({ error: 'This order is not waiting for payment.' });
  }
  res.json(await customerView(o));
}));

// ---------- admin auth ----------
function isLocalRequest(req) {
  const a = req.socket.remoteAddress;
  const local = a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';
  return local && !req.headers['x-forwarded-for'] && !req.headers['cf-connecting-ip'] && !req.headers['x-real-ip'];
}

app.get('/api/admin/session', (req, res) => {
  const s = auth.sessionOf(req);
  const needsSetup = !db.auth.adminHash;
  res.json({ role: s ? s.role : null, needsSetup, canSetup: needsSetup && isLocalRequest(req) });
});

app.post('/api/admin/setup', loginLimit, (req, res) => {
  if (db.auth.adminHash) return res.status(409).json({ error: 'Already set up.' });
  if (!isLocalRequest(req)) return res.status(403).json({ error: 'First-time setup must be done on the shop laptop itself (open http://localhost:' + PORT + '/admin).' });
  const pw = String((req.body || {}).password || '');
  if (pw.length < 8) return res.status(400).json({ error: 'Use at least 8 characters.' });
  db.auth.adminHash = auth.hashPassword(pw);
  save();
  auth.setSession(res, 'admin');
  res.json({ role: 'admin' });
});

app.post('/api/admin/login', loginLimit, (req, res) => {
  const pw = String((req.body || {}).password || '');
  if (db.auth.adminHash && auth.checkPassword(pw, db.auth.adminHash)) {
    auth.setSession(res, 'admin');
    return res.json({ role: 'admin' });
  }
  if (db.auth.staffHash && auth.checkPassword(pw, db.auth.staffHash)) {
    auth.setSession(res, 'staff');
    return res.json({ role: 'staff' });
  }
  res.status(401).json({ error: 'Wrong password or PIN.' });
});

app.post('/api/admin/logout', (req, res) => {
  auth.clearSession(res);
  res.json({ ok: true });
});

app.post('/api/admin/password', auth.requireRole('admin'), (req, res) => {
  const { current, next } = req.body || {};
  if (!auth.checkPassword(String(current || ''), db.auth.adminHash)) return res.status(400).json({ error: 'Current password is wrong.' });
  if (String(next || '').length < 8) return res.status(400).json({ error: 'Use at least 8 characters.' });
  db.auth.adminHash = auth.hashPassword(String(next));
  save();
  res.json({ ok: true });
});

app.post('/api/admin/staff-pin', auth.requireRole('admin'), (req, res) => {
  const pin = (req.body || {}).pin;
  if (pin === null || pin === '') {
    db.auth.staffHash = '';
    save();
    return res.json({ hasStaffPin: false });
  }
  if (typeof pin !== 'string' || pin.length < 4 || pin.length > 64) return res.status(400).json({ error: 'Use at least 4 characters.' });
  if (auth.checkPassword(pin, db.auth.adminHash)) return res.status(400).json({ error: 'The staff PIN must differ from the admin password.' });
  db.auth.staffHash = auth.hashPassword(pin);
  save();
  res.json({ hasStaffPin: true });
});

// Online mutation keys survive retries and restart; they expire with the order.
app.use('/api/admin/orders/:id', auth.requireRole('staff'), (req,res,next)=>{
 const o=db.orders[req.params.id];
 if(req.method!=='POST'||o?.source!=='online') return next();
 const action=req.path;
 const key=req.headers['x-operation-id'];
 if(key && !/^[a-f0-9-]{32,36}$/.test(key)) return res.status(400).json({error:'Invalid operation ID.'});
 if(req.path==='/reprint'&&!key) return res.status(400).json({error:'An operation ID is required for reprints.'});
 if(key){o.operations ||= {};const prior=o.operations[key];if(prior){if(prior!==action)return res.status(409).json({error:'Operation already used.'});return res.json(viewOrder(o));}
 const original=res.json.bind(res);res.json=(body)=>{if(res.statusCode<400){o.operations[key]=action;save();}return original(body);};}
 next();
});
// ---------- admin: orders ----------
app.get('/api/admin/orders', auth.requireRole('staff'), (req, res) => {
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  const all = Object.values(db.orders).filter((o) => o.status !== 'draft' && o.status !== 'expired');
  let todayOrders = 0;
  let todayPaise = 0;
  let pending = 0;
  for (const o of all) {
    if (o.status === 'paid_claimed') pending++;
    if (['printing', 'printed', 'failed'].includes(o.status) && (o.approvedAt || 0) >= midnight.getTime()) {
      todayOrders++;
      todayPaise += pricing.orderPaise(prices(o), o);
    }
  }
  const orders = all.sort((a, b) => b.createdAt - a.createdAt).slice(0, 150).map(viewOrder);
  res.json({ role: req.session.role, online: online.view(), orders, stats: { todayOrders, todayRevenue: todayPaise / 100, pending } });
});

function adminOrder(req, res) {
  const o = getOrder(req, res);
  if (!o) return null;
  if (o.status === 'draft') {
    res.status(404).json({ error: 'Order not found.' });
    return null;
  }
  return o;
}

app.post('/api/admin/orders/:id/approve', auth.requireRole('staff'), (req, res) => {
  const o = adminOrder(req, res);
  if (!o) return;
  if (o.status !== 'paid_claimed') return res.status(409).json({ error: 'Only paid orders can be approved.' });
  startPrint(o);
  res.json(viewOrder(o));
});

app.post('/api/admin/orders/:id/mark-paid', auth.requireRole('staff'), (req, res) => {
  const o = adminOrder(req, res);
  if (!o) return;
  if (o.status !== 'awaiting_payment') return res.status(409).json({ error: 'This order is not waiting for payment.' });
  o.status = 'paid_claimed';
  o.paidClaimedAt = Date.now();
  o.paidMethod = 'cash/manual';
  touch(o);
  save();
  res.json(viewOrder(o));
});

app.post('/api/admin/orders/:id/reject', auth.requireRole('staff'), (req, res) => {
  const o = adminOrder(req, res);
  if (!o) return;
  if (!['awaiting_payment', 'paid_claimed', 'failed'].includes(o.status)) return res.status(409).json({ error: 'This order cannot be rejected now.' });
  o.status = 'rejected';
  o.rejectReason = String((req.body || {}).reason || '').slice(0, 120);
  deleteFiles(o);
  touch(o);
  save();
  res.json(viewOrder(o));
});

app.post('/api/admin/orders/:id/reprint', auth.requireRole('staff'), (req, res) => {
  const o = adminOrder(req, res);
  if (!o) return;
  if (!['printed', 'failed'].includes(o.status)) return res.status(409).json({ error: 'This order cannot be reprinted now.' });
  if (o.files.some((f) => f.deleted)) return res.status(410).json({ error: 'The files were already deleted.' });
  startPrint(o);
  res.json(viewOrder(o));
});

app.get('/api/admin/orders/:id/files/:fid/pdf', auth.requireRole('staff'), (req, res) => {
  const o = adminOrder(req, res);
  if (!o) return;
  const f = FID_RE.test(req.params.fid) && o.files.find((x) => x.id === req.params.fid);
  if (!f || f.deleted) return res.status(404).json({ error: 'File not available.' });
  res.sendFile(path.join(FILES_DIR, f.id + '.pdf'), {
    headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline; filename="preview.pdf"', 'Content-Security-Policy': 'sandbox' },
  });
});

app.get('/api/admin/online', auth.requireRole('staff'), (req,res)=>res.json(online.view()));
app.post('/api/admin/online/rotate', auth.requireRole('admin'), wrap(async(req,res)=>res.json(await online.rotate())));
app.get('/api/admin/online/qr.svg', auth.requireRole('staff'), wrap(async(req,res)=>{ const v=online.view(); if(!v.url)return res.status(409).json({error:'Enable online orders first.'}); res.type('svg').send(await QRCode.toString(v.url,{type:'svg',margin:2,width:400})); }));
// ---------- admin: settings ----------
function settingsView() {
  const s = db.settings;
  return {
    settings: s,
    online: online.view(),
    hasStaffPin: !!db.auth.staffHash,
    customerUrl: customerUrl(),
    lanUrls: lanAddresses(),
    docsSupported: docsSupported(),
    port: PORT,
    version,
  };
}

app.get('/api/admin/settings', auth.requireRole('admin'), (req, res) => res.json(settingsView()));

function num(v, min, max, label) {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new UserError(`${label} must be between ${min} and ${max}.`);
  return n;
}

app.put('/api/admin/settings', auth.requireRole('admin'), (req, res) => {
  const b = req.body || {};
  const s = db.settings;
  try {
    const next = JSON.parse(JSON.stringify(s));
    if ('shopName' in b) {
      const v = String(b.shopName).trim();
      if (!v || v.length > 60) throw new UserError('Shop name must be 1 to 60 characters.');
      next.shopName = v;
    }
    if ('upiId' in b) {
      const v = String(b.upiId).trim();
      if (v && !UPI_RE.test(v)) throw new UserError('That UPI ID does not look right. It should look like name@bank.');
      next.upiId = v;
    }
    if ('payeeName' in b) next.payeeName = String(b.payeeName).trim().slice(0, 60);
    if ('prices' in b) {
      for (const c of ['bw', 'color']) {
        for (const k of ['single', 'double']) {
          const v = b.prices && b.prices[c] && b.prices[c][k];
          next.prices[c][k] = Math.round(num(v, 0, 1000, `Price (${c} ${k})`) * 100) / 100;
        }
      }
    }
    if ('publicUrl' in b) {
      const v = String(b.publicUrl).trim();
      if (v) {
        let u;
        try { u = new URL(v); } catch (_) { throw new UserError('The shop link must be a full web address like http://192.168.1.5:3000'); }
        if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new UserError('The shop link must start with http:// or https://');
        next.publicUrl = u.origin + (u.pathname === '/' ? '' : u.pathname.replace(/\/$/, ''));
      } else next.publicUrl = '';
    }
    if ('bwPrinter' in b) next.bwPrinter = String(b.bwPrinter).slice(0, 200);
    if ('colorPrinter' in b) next.colorPrinter = String(b.colorPrinter).slice(0, 200);
    if ('duplexPrinter' in b) next.duplexPrinter = String(b.duplexPrinter).slice(0, 200);
    for (const key of ['bwSetup', 'colorSetup', 'duplexSetup']) {
      if (!(key in b)) continue;
      const v = b[key] || {};
      // Commas and quotes would add extra options to the print command, so they are removed.
      const clean = (x, n) => String(x).replace(/[,"'\u0000-\u001f]/g, '').trim().slice(0, n);
      if ('paper' in v) next[key].paper = clean(v.paper, 60);
      if ('tray' in v) next[key].tray = clean(v.tray, 80);
      if ('scale' in v) {
        if (!['fit', 'shrink', 'noscale'].includes(v.scale)) throw new UserError('Unknown page scaling choice.');
        next[key].scale = v.scale;
      }
      if ('duplex' in v) next[key].duplex = !!v.duplex;
      if (key === 'duplexSetup' && 'color' in v) {
        if (typeof v.color !== 'boolean') throw new UserError('Duplex printer colour support must be true or false.');
        next[key].color = v.color;
      }
    }
    if ('onlineEnabled' in b) next.onlineEnabled = b.onlineEnabled === true;
    if ('onlinePaused' in b) next.onlinePaused = b.onlinePaused === true;
    if ('dryRun' in b) next.dryRun = !!b.dryRun;
    if ('requireApproval' in b) next.requireApproval = !!b.requireApproval;
    if ('maxFileMB' in b) next.maxFileMB = Math.round(num(b.maxFileMB, 1, 200, 'Max file size'));
    if ('maxPagesPerFile' in b) next.maxPagesPerFile = Math.round(num(b.maxPagesPerFile, 1, 2000, 'Max pages per file'));
    if ('retentionHours' in b) next.retentionHours = num(b.retentionHours, 0.1, 720, 'Keep files for (hours)');
    db.settings = next;
    save();
    online.tick();
    res.json(settingsView());
  } catch (e) {
    if (e instanceof UserError) return res.status(400).json({ error: e.message });
    throw e;
  }
});

app.get('/api/admin/printers', auth.requireRole('admin'), wrap(async (req, res) => {
  try {
    res.json(await printer.detectPrinters());
  } catch (e) {
    console.error('Printer detection failed:', e.message);
    res.status(500).json({ error: 'Could not read the printer list from Windows.' });
  }
}));

app.post('/api/admin/test-print', auth.requireRole('admin'), wrap(async (req, res) => {
  if (!['bw', 'color', 'duplex'].includes((req.body || {}).target)) return res.status(400).json({ error: 'Choose B&W, colour or duplex for the test.' });
  const color = (req.body || {}).target === 'color';
  const duplex = (req.body || {}).target === 'duplex';
  if (duplex && !duplexAllowed(false)) return res.status(400).json({ error: NO_DUPLEX });
  if (color && !colorEnabled()) return res.status(400).json({ error: 'Choose a colour printer first.' });
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]);
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  page.drawText(color ? 'Colour printer test page' : 'Black & white printer test page', { x: 60, y: 760, size: 24, font });
  page.drawText(db.settings.shopName, { x: 60, y: 725, size: 14, font });
  page.drawRectangle({ x: 60, y: 600, width: 120, height: 60, color: rgb(0.1, 0.4, 0.9) });
  page.drawRectangle({ x: 200, y: 600, width: 120, height: 60, color: rgb(0.9, 0.2, 0.2) });
  page.drawRectangle({ x: 340, y: 600, width: 120, height: 60, color: rgb(0.1, 0.7, 0.3) });
  page.drawText(new Date().toLocaleString(), { x: 60, y: 570, size: 11, font });
  if (duplex) {
    page.drawText('Duplex test: FRONT', { x: 60, y: 520, size: 20, font });
    doc.addPage([595.28, 841.89]).drawText('Duplex test: BACK', { x: 60, y: 760, size: 24, font });
  }
  const file = path.join(TMP_DIR, 'test-' + crypto.randomBytes(4).toString('hex') + '.pdf');
  await fsp.writeFile(file, await doc.save());
  try {
    const r = await printer.printFile(file, { color, duplex, copies: 1, landscape: false }, db.settings);
    res.json({ ok: true, dryRun: r.dryRun });
  } catch (e) {
    res.status(500).json({ error: 'Printing failed: ' + String(e.message || e).slice(0, 200) });
  } finally {
    setTimeout(() => fsp.unlink(file).catch(() => {}), 30000).unref();
  }
}));

app.get('/api/admin/qr.svg', auth.requireRole('staff'), wrap(async (req, res) => {
  const svg = await QRCode.toString(customerUrl(), { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
  res.type('image/svg+xml').send(svg);
}));

app.get('/api/admin/poster-info', auth.requireRole('staff'), (req, res) => {
  res.json({ shopName: db.settings.shopName, url: customerUrl(), prices: db.settings.prices, colorEnabled: colorEnabled(), duplex: { bw: duplexAllowed(false), color: duplexAllowed(true) } });
});

// ---------- admin: scanning ----------
const SCAN_ID_RE = /^[a-f0-9]{16}$/;
const SCAN_DPI = 200;
let scanning = false;

function scanFile(req, res) {
  const file = SCAN_ID_RE.test(req.params.id) ? path.join(SCANS_DIR, req.params.id + '.pdf') : null;
  if (!file || !fs.existsSync(file)) {
    res.status(404).json({ error: 'That scan is no longer available.' });
    return null;
  }
  return file;
}

app.get('/api/admin/scanners', auth.requireRole('staff'), wrap(async (req, res) => {
  try {
    res.json({ scanners: await scanner.listScanners() });
  } catch (e) {
    console.error('Scanner detection failed:', e.message);
    res.status(500).json({ error: 'Could not ask Windows for scanners.' });
  }
}));

app.post('/api/admin/scan', auth.requireRole('staff'), wrap(async (req, res) => {
  const b = req.body || {};
  const device = typeof b.device === 'string' ? b.device.slice(0, 300) : '';
  if (!device) return res.status(400).json({ error: 'Choose a scanner first.' });
  if (!['flatbed', 'feeder'].includes(b.source)) return res.status(400).json({ error: 'Choose the glass or the feeder.' });
  if (!['color', 'gray'].includes(b.color)) return res.status(400).json({ error: 'Choose colour or grayscale.' });
  if (b.id !== undefined && !SCAN_ID_RE.test(String(b.id))) return res.status(400).json({ error: 'Bad scan.' });
  const id = b.id || crypto.randomBytes(8).toString('hex');
  const file = path.join(SCANS_DIR, id + '.pdf');
  if (b.id && !fs.existsSync(file)) return res.status(404).json({ error: 'That scan is no longer available. Start a new one.' });
  if (scanning) return res.status(409).json({ error: 'A scan is already running.' });
  scanning = true;
  let work;
  try {
    work = await fsp.mkdtemp(path.join(TMP_DIR, 'scan-'));
    const images = await scanner.scanImages({ device, source: b.source, color: b.color, dpi: SCAN_DPI }, work);
    const pages = await scanner.addPages(file, images, SCAN_DPI);
    res.json({ id, pages });
  } catch (e) {
    res.status(500).json({ error: 'Scan failed: ' + String(e.message || e).slice(0, 200) });
  } finally {
    scanning = false;
    if (work) fsp.rm(work, { recursive: true, force: true }).catch(() => {});
  }
}));

app.get('/api/admin/scans/:id/pdf', auth.requireRole('staff'), (req, res) => {
  const file = scanFile(req, res);
  if (!file) return;
  const how = req.query.download ? 'attachment' : 'inline';
  res.sendFile(file, { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `${how}; filename="scan.pdf"`, 'Content-Security-Policy': 'sandbox', 'Cache-Control': 'no-store' } });
});

app.post('/api/admin/scans/:id/print', auth.requireRole('staff'), wrap(async (req, res) => {
  const file = scanFile(req, res);
  if (!file) return;
  const b = req.body || {};
  const color = b.color === true;
  const copies = b.copies === undefined ? 1 : b.copies;
  if (!Number.isInteger(copies) || copies < 1 || copies > 99) return res.status(400).json({ error: 'Copies must be 1 to 99.' });
  if (color && !colorEnabled()) return res.status(400).json({ error: 'Choose a colour printer in Settings first.' });
  try {
    const r = await printer.printFile(file, { color, duplex: false, copies, landscape: false }, db.settings);
    res.json({ ok: true, dryRun: r.dryRun });
  } catch (e) {
    res.status(500).json({ error: 'Printing failed: ' + String(e.message || e).slice(0, 200) });
  }
}));

app.delete('/api/admin/scans/:id', auth.requireRole('staff'), (req, res) => {
  const file = scanFile(req, res);
  if (!file) return;
  fs.rmSync(file, { force: true });
  res.json({ ok: true });
});

// ---------- static pages ----------
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Bad request.' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the shop computer.' });
});

// ---------- housekeeping ----------
function cleanup() {
  online.cleanup();
  const now = Date.now();
  const keepMs = db.settings.retentionHours * 3600 * 1000;
  let changed = false;
  for (const o of Object.values(db.orders)) {
    if (o.source === 'online') continue;
    const age = now - o.updatedAt;
    if (o.status === 'draft' && age > 2 * 3600 * 1000) { o.status = 'expired'; deleteFiles(o); changed = true; }
    else if (o.status === 'awaiting_payment' && age > 3 * 3600 * 1000) { o.status = 'expired'; deleteFiles(o); changed = true; }
    else if (TERMINAL.has(o.status) && age > keepMs && o.files.some((f) => !f.deleted)) { deleteFiles(o); changed = true; }
    if (now - o.createdAt > HISTORY_DAYS * 86400 * 1000 && o.status !== 'paid_claimed') {
      deleteFiles(o);
      delete db.orders[o.id];
      changed = true;
    }
  }
  if (changed) save();
  // Scans are customers' documents too.
  for (const f of fs.readdirSync(SCANS_DIR)) {
    const file = path.join(SCANS_DIR, f);
    try { if (now - fs.statSync(file).mtimeMs > keepMs) fs.rmSync(file, { force: true }); } catch (_) { /* already gone */ }
  }
}

function startupRepair() {
  // Remove temp uploads from a previous run and mark half-printed orders as failed.
  for (const f of fs.readdirSync(TMP_DIR)) fs.rmSync(path.join(TMP_DIR, f), { recursive: true, force: true });
  const known = new Set();
  for (const o of Object.values(db.orders)) {
    if (o.status === 'printing') { o.status = 'failed'; o.error = 'The app was restarted while printing. Check the printer, then reprint.'; touch(o); }
    for (const f of o.files) if (!f.deleted) known.add(f.id + '.pdf');
  }
  for (const f of fs.readdirSync(FILES_DIR)) if (!known.has(f)) fs.rmSync(path.join(FILES_DIR, f), { force: true });
  save();
}

// Used by the installed shortcut.
function openDashboard() {
  if (process.env.OPEN_BROWSER !== '1' || process.platform !== 'win32') return;
  spawn('cmd', ['/c', 'start', '', `http://localhost:${PORT}/admin`], { detached: true, stdio: 'ignore' }).unref();
}

online.cleanup();
startupRepair();
cleanup();
online.start();
setInterval(cleanup, 10 * 60 * 1000).unref();

app.listen(PORT, '0.0.0.0', (err) => {
  if (err) {
    console.error(err.code === 'EADDRINUSE'
      ? `\n  Port ${PORT} is already in use. ToolShoppy Print is probably running already.\n  Open http://localhost:${PORT}/admin\n`
      : `\n  Could not start: ${err.message}\n`);
    // A second start (double-clicked shortcut) should still show the dashboard.
    if (err.code === 'EADDRINUSE') openDashboard();
    process.exit(1);
  }
  openDashboard();
  console.log(`\n  ToolShoppy Print ${version} is running. Keep this window open.\n`);
  console.log('  Admin dashboard (on this laptop):  http://localhost:' + PORT + '/admin');
  console.log('  Customer page (QR points here):    ' + customerUrl());
  if (!db.auth.adminHash) console.log('\n  First time: open the admin link above on this laptop and set your admin password.');
  if (db.settings.dryRun) console.log('\n  TEST MODE is ON: nothing is sent to the printer until you turn it off in Settings.');
  console.log('');
});
