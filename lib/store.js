'use strict';
// Tiny JSON-file database. Everything lives in ./data (settings, orders, uploaded PDFs).
const fs = require('fs');
const path = require('path');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const FILES_DIR = path.join(DATA_DIR, 'files');
const TMP_DIR = path.join(DATA_DIR, 'tmp');
const SCANS_DIR = path.join(DATA_DIR, 'scans');
for (const d of [DATA_DIR, FILES_DIR, TMP_DIR, SCANS_DIR]) fs.mkdirSync(d, { recursive: true });

const DEFAULT_SETTINGS = {
  onlineEnabled: false,
  onlinePaused: false,
  shopName: 'My Print Shop',
  upiId: '',
  payeeName: '',
  prices: {
    bw: { single: 2, double: 1.5 },
    color: { single: 10, double: 8 },
  },
  publicUrl: '',          // leave empty to use the laptop's LAN address
  bwPrinter: '',          // black & white jobs; empty = Windows default printer
  colorPrinter: '',       // colour jobs; empty = colour is not offered to customers
  duplexPrinter: '',      // both-sides jobs; empty = use the B&W/colour assignment
  // Per-printer choices. tray '' = printer default; duplex = offer both-sides printing.
  bwSetup: { paper: 'A4', scale: 'fit', tray: '', duplex: true },
  colorSetup: { paper: 'A4', scale: 'fit', tray: '', duplex: true },
  duplexSetup: { paper: 'A4', scale: 'fit', tray: '', color: false },
  dryRun: true,           // test mode: do everything except send to the printer
  requireApproval: true,  // true = shopkeeper approves every order before it prints
  maxFileMB: 25,
  maxPagesPerFile: 200,
  retentionHours: 6,      // uploaded files are deleted this long after an order finishes
};

const db = {
  settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)),
  auth: { secret: '', adminHash: '', staffHash: '' },
  orders: {},
  online: {},
};

function merge(target, src) {
  for (const k of Object.keys(src || {})) {
    if (src[k] && typeof src[k] === 'object' && !Array.isArray(src[k]) && target[k] && typeof target[k] === 'object') {
      merge(target[k], src[k]);
    } else {
      target[k] = src[k];
    }
  }
  return target;
}

function load() {
  try {
    const raw = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    merge(db.settings, raw.settings);
    merge(db.auth, raw.auth);
    // Older versions had a single printer. Keep it as the B&W printer.
    if ('printerName' in db.settings) {
      db.settings.bwPrinter = db.settings.bwPrinter || db.settings.printerName;
      delete db.settings.printerName;
    }
    // Older versions had one paper size for both printers.
    if ('paperSize' in db.settings) {
      db.settings.bwSetup.paper = db.settings.paperSize;
      db.settings.colorSetup.paper = db.settings.paperSize;
      delete db.settings.paperSize;
    }
    db.orders = raw.orders || {};
    db.online = raw.online || {};
  } catch (e) {
    if (e.code !== 'ENOENT') {
      // Corrupt file: keep a copy instead of silently overwriting it.
      try { fs.copyFileSync(DB_FILE, DB_FILE + '.corrupt-' + Date.now()); } catch (_) { /* ignore */ }
      console.error('Could not read db.json, starting fresh (old file kept):', e.message);
    }
  }
  if (!db.auth.secret) {
    db.auth.secret = require('crypto').randomBytes(32).toString('hex');
    save();
  }
}

function save() {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, DB_FILE);
}

load();

module.exports = { db, save, DATA_DIR, FILES_DIR, TMP_DIR, SCANS_DIR, DEFAULT_SETTINGS };
