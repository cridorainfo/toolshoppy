'use strict';
// Printer routing and settings upgrade. The Windows print module is replaced by a fake, so nothing is printed.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const sent = [];
const modPath = require.resolve('pdf-to-printer');
require.cache[modPath] = {
  id: modPath,
  filename: modPath,
  loaded: true,
  exports: {
    print: async (file, options) => { sent.push(options); },
    getPrinters: async () => [],
    getDefaultPrinter: async () => null,
  },
};
const { printFile, parsePrinters, suggest } = require('../lib/printer');

const setup = { paper: 'A4', scale: 'fit', tray: '', duplex: true };
const settings = { dryRun: false, bwPrinter: 'HP LaserJet', colorPrinter: 'Colour Inkjet', bwSetup: setup, colorSetup: setup };
const file = (color) => ({ color, duplex: false, copies: 1, landscape: false });

test('B&W files go to the B&W printer, colour files to the colour printer', async () => {
  sent.length = 0;
  await printFile('a.pdf', file(false), settings);
  await printFile('b.pdf', file(true), settings);
  assert.deepEqual(sent.map((o) => [o.printer, o.monochrome]), [['HP LaserJet', true], ['Colour Inkjet', false]]);
});

test('an empty B&W printer means the Windows default', async () => {
  sent.length = 0;
  await printFile('a.pdf', file(false), { ...settings, bwPrinter: '' });
  assert.equal(sent[0].printer, undefined);
});

test('a colour file is never sent anywhere when no colour printer is set', async () => {
  sent.length = 0;
  await assert.rejects(printFile('a.pdf', file(true), { ...settings, colorPrinter: '' }), /colour printer/i);
  assert.equal(sent.length, 0);
});

test('settings saved by the old version keep their printer as the B&W printer', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'printshop-upgrade-'));
  try {
    fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify({ settings: { printerName: 'Old Printer' }, auth: {}, orders: {} }));
    const out = execFileSync(process.execPath, ['-e', "process.stdout.write(JSON.stringify(require('./lib/store').db.settings))"], {
      cwd: path.join(__dirname, '..'),
      env: { ...process.env, DATA_DIR: dir },
    });
    const s = JSON.parse(out.toString());
    assert.equal(s.bwPrinter, 'Old Printer');
    assert.equal(s.colorPrinter, '');
    assert.equal(s.duplexPrinter, '', 'upgrades keep the existing B&W/colour routing');
    assert.equal(s.duplexSetup.color, false, 'dedicated duplex colour must be explicitly enabled');
    assert.equal('printerName' in s, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('each printer gets its own paper, scaling and tray', async () => {
  sent.length = 0;
  const s = { ...settings, bwSetup: { paper: 'A4', scale: 'shrink', tray: 'Tray 2', duplex: true }, colorSetup: { paper: 'A3', scale: 'noscale', tray: '', duplex: true } };
  await printFile('a.pdf', file(false), s);
  await printFile('b.pdf', file(true), s);
  assert.deepEqual(sent.map((o) => [o.paperSize, o.scale, o.bin]), [['A4', 'shrink', 'Tray 2'], ['A3', 'noscale', undefined]]);
});

test('both sides is refused when turned off for that printer', async () => {
  sent.length = 0;
  const s = { ...settings, bwSetup: { ...setup, duplex: false } };
  await assert.rejects(printFile('a.pdf', { ...file(false), duplex: true }, s), /Both-sides/);
  assert.equal(sent.length, 0);
});

test('dedicated duplex assignment overrides both colour modes and uses its own setup', async () => {
  sent.length = 0;
  const s = { ...settings, duplexPrinter: 'Duplex Device', duplexSetup: { paper: 'A3', scale: 'shrink', tray: 'Tray 3', color: true } };
  for (const color of [false, true]) for (const duplex of [false, true]) {
    await printFile('a.pdf', {color, duplex, copies: 2, landscape: color}, s);
  }
  assert.deepEqual(sent.map(o=>[o.printer,o.monochrome,o.side,o.copies]), [
    ['HP LaserJet',true,'simplex',2],['Duplex Device',true,'duplexlong',2],
    ['Colour Inkjet',false,'simplex',2],['Duplex Device',false,'duplexshort',2],
  ]);
  assert.deepEqual([sent[1].paperSize,sent[1].scale,sent[1].bin],['A3','shrink','Tray 3']);
});

test('one capable printer can handle all four job types; empty duplex assignment preserves old routing', async () => {
  sent.length = 0;
  const s={...settings,bwPrinter:'All in one',colorPrinter:'All in one',duplexPrinter:'All in one',duplexSetup:{...setup,color:true}};
  for (const color of [false,true]) for (const duplex of [false,true]) await printFile('a.pdf',{...file(color),duplex},s);
  assert.equal(sent.length,4);assert.ok(sent.every(o=>o.printer==='All in one'));
  sent.length=0;
  for(const color of [false,true])await printFile('a.pdf',{...file(color),duplex:true},{...settings,duplexPrinter:''});
  assert.deepEqual(sent.map(o=>o.printer),['HP LaserJet','Colour Inkjet']);
});

test('mono duplex assignment refuses colour duplex without silently printing monochrome or falling back', async () => {
  sent.length=0;
  const s={...settings,duplexPrinter:'Mono duplex',duplexSetup:{color:false}};
  await assert.rejects(printFile('a.pdf',{...file(true),duplex:true},s),/Both-sides/);
  assert.equal(sent.length,0);
  await printFile('a.pdf',file(true),s);
  assert.equal(sent[0].printer,'Colour Inkjet');
  await assert.rejects(printFile('a.pdf',{...file(false),duplex:true},{...s,bwSetup:{duplex:false}}),/Both-sides/);
});

const win = (name, extra = {}) => ({ name, isDefault: false, offline: false, port: 'USB001', driver: name, capabilities: ['Copies'], papers: ['A4'], trays: [], ...extra });

test('Windows printer details are read, including capabilities and software printers', () => {
  const list = parsePrinters(JSON.stringify([
    win('HP LaserJet MFP 4104dw', { isDefault: true, capabilities: ['Copies', 'Duplex'], trays: ['Tray 1', 'Tray 2'] }),
    win('Microsoft Print to PDF', { port: 'PORTPROMPT:', capabilities: ['Copies', 'Color'] }),
  ]));
  assert.deepEqual([list[0].color, list[0].duplex, list[0].virtual, list[0].trays.length], [false, true, false, 2]);
  assert.equal(list[1].virtual, true);
  assert.equal(parsePrinters(JSON.stringify(win('Only One'))).length, 1, 'a single printer is not an array');
  assert.deepEqual(parsePrinters(''), []);
});

test('suggestion: mono printer for B&W, colour printer for colour, never a software printer', () => {
  const printers = parsePrinters(JSON.stringify([
    win('Canon Colour', { isDefault: true, capabilities: ['Color'] }),
    win('HP Mono'),
    win('Microsoft Print to PDF', { capabilities: ['Color'] }),
  ]));
  assert.deepEqual(suggest(printers), { bw: 'HP Mono', color: 'Canon Colour' });
  assert.deepEqual(suggest(parsePrinters(JSON.stringify([win('HP Mono')]))), { bw: 'HP Mono', color: '' });
  assert.deepEqual(suggest(parsePrinters(JSON.stringify([win('OneNote', { port: 'nul:' })]))), { bw: '', color: '' });
});

test('an old paper size setting is copied to both printers', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'printshop-paper-'));
  try {
    fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify({ settings: { paperSize: 'letter' }, auth: {}, orders: {} }));
    const out = execFileSync(process.execPath, ['-e', "process.stdout.write(JSON.stringify(require('./lib/store').db.settings))"], {
      cwd: path.join(__dirname, '..'), env: { ...process.env, DATA_DIR: dir },
    });
    const s = JSON.parse(out.toString());
    assert.deepEqual([s.bwSetup.paper, s.colorSetup.paper, 'paperSize' in s], ['letter', 'letter', false]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
