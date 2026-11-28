'use strict';
// Scanner API with a stand-in scanner (test/fake-scanner.js), so no hardware is needed.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { PDFDocument } = require('pdf-lib');

const PORT = 3700 + Math.floor(Math.random() * 90);
const BASE = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'printshop-scan-'));
let server;
let cookie = '';

async function req(method, url, { body, auth = true } = {}) {
  const headers = {};
  if (auth && cookie) headers.cookie = cookie;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const res = await fetch(BASE + url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const ct = res.headers.get('content-type') || '';
  return { status: res.status, headers: res.headers, data: ct.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer()) };
}

before(async () => {
  server = spawn(process.execPath, ['-r', './test/fake-scanner.js', 'server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA }, stdio: 'pipe' });
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(BASE + '/api/config'); if (r.ok) break; } catch (_) { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  const r = await req('POST', '/api/admin/setup', { body: { password: 'shop-secret-1' }, auth: false });
  cookie = r.headers.get('set-cookie').split(';')[0];
});
after(() => { server.kill(); try { fs.rmSync(DATA, { recursive: true, force: true }); } catch (_) { /* ignore */ } });

test('scanning is locked without a login', async () => {
  for (const [m, u] of [['GET', '/api/admin/scanners'], ['POST', '/api/admin/scan'], ['GET', '/api/admin/scans/0123456789abcdef/pdf'], ['POST', '/api/admin/scans/0123456789abcdef/print']]) {
    assert.equal((await req(m, u, { auth: false, body: m === 'POST' ? {} : undefined })).status, 401, `${m} ${u}`);
  }
});

test('scan, add pages, download, print, delete', async () => {
  const list = await req('GET', '/api/admin/scanners');
  assert.equal(list.data.scanners[0].name, 'Fake Scanner');
  const body = { device: 'fake-1', source: 'flatbed', color: 'gray' };
  const first = await req('POST', '/api/admin/scan', { body });
  assert.equal(first.status, 200, JSON.stringify(first.data));
  assert.equal(first.data.pages, 1);
  const more = await req('POST', '/api/admin/scan', { body: { ...body, source: 'feeder', id: first.data.id } });
  assert.equal(more.data.pages, 3);

  const pdf = await req('GET', `/api/admin/scans/${first.data.id}/pdf`);
  assert.equal(pdf.headers.get('content-type'), 'application/pdf');
  const doc = await PDFDocument.load(pdf.data);
  assert.equal(doc.getPageCount(), 3);
  // 1654 x 2339 pixels at 200 DPI is an A4 page.
  assert.ok(Math.abs(doc.getPage(0).getWidth() - 595.4) < 1);

  const printed = await req('POST', `/api/admin/scans/${first.data.id}/print`, { body: { copies: 2 } });
  assert.deepEqual(printed.data, { ok: true, dryRun: true });
  assert.equal((await req('POST', `/api/admin/scans/${first.data.id}/print`, { body: { copies: 0 } })).status, 400);
  assert.equal((await req('POST', `/api/admin/scans/${first.data.id}/print`, { body: { color: true } })).status, 400, 'no colour printer set');

  assert.equal((await req('DELETE', `/api/admin/scans/${first.data.id}`)).status, 200);
  assert.equal((await req('GET', `/api/admin/scans/${first.data.id}/pdf`)).status, 404);
});

test('bad scan requests and scanner errors are reported', async () => {
  const body = { device: 'fake-1', source: 'flatbed', color: 'gray' };
  for (const bad of [{ ...body, device: '' }, { ...body, source: 'x' }, { ...body, color: 'x' }, { ...body, id: '../../db' }]) {
    assert.equal((await req('POST', '/api/admin/scan', { body: bad })).status, 400, JSON.stringify(bad));
  }
  assert.equal((await req('POST', '/api/admin/scan', { body: { ...body, id: '0123456789abcdef' } })).status, 404);
  const r = await req('POST', '/api/admin/scan', { body: { ...body, device: 'broken' } });
  assert.equal(r.status, 500);
  assert.match(r.data.error, /not found/);
  // The failure must not leave the scanner marked as busy.
  assert.equal((await req('POST', '/api/admin/scan', { body })).status, 200);
});
