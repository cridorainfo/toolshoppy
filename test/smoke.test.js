'use strict';
// End-to-end test: starts the real server on a temp data folder and drives it over HTTP.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { PDFDocument } = require('pdf-lib');
const sharp = require('sharp');

const PORT = 3900 + Math.floor(Math.random() * 90);
const BASE = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'printshop-test-'));
let server;
let cookie = '';

async function req(method, url, { body, form, auth = true, cookieOverride } = {}) {
  const headers = {};
  const c = cookieOverride !== undefined ? cookieOverride : auth ? cookie : '';
  if (c) headers.cookie = c;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { payload = JSON.stringify(body); headers['content-type'] = 'application/json'; }
  const res = await fetch(BASE + url, { method, headers, body: payload });
  const sc = res.headers.get('set-cookie');
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('json') ? await res.json() : await res.arrayBuffer();
  return { status: res.status, data, sc, ct };
}

async function makePdf(pages) {
  const d = await PDFDocument.create();
  for (let i = 0; i < pages; i++) d.addPage([595, 842]).drawText('page ' + (i + 1));
  return Buffer.from(await d.save());
}

function fileForm(files) {
  const f = new FormData();
  for (const [name, buf, type] of files) f.append('files', new Blob([buf], { type }), name);
  return f;
}

before(async () => {
  server = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA }, stdio: 'pipe' });
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(BASE + '/api/config'); if (r.ok) return; } catch (_) { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('server did not start');
});

after(() => { server.kill(); try { fs.rmSync(DATA, { recursive: true, force: true }); } catch (_) { /* ignore */ } });

let order;
let pdf3;
let orderId;

test('admin endpoints are locked before login', async () => {
  for (const [m, u] of [['GET', '/api/admin/orders'], ['GET', '/api/admin/settings'], ['PUT', '/api/admin/settings'], ['GET', '/api/admin/qr.svg'], ['POST', '/api/admin/test-print']]) {
    const r = await req(m, u, { auth: false, body: m === 'PUT' ? {} : undefined });
    assert.equal(r.status, 401, `${m} ${u}`);
  }
});

test('first-run setup, wrong password rejected, login works', async () => {
  let r = await req('POST', '/api/admin/setup', { body: { password: 'short' }, auth: false });
  assert.equal(r.status, 400);
  r = await req('POST', '/api/admin/setup', { body: { password: 'shop-secret-1' }, auth: false });
  assert.equal(r.status, 200);
  assert.match(r.sc, /HttpOnly/);
  assert.match(r.sc, /SameSite=Strict/);
  cookie = r.sc.split(';')[0];
  r = await req('POST', '/api/admin/setup', { body: { password: 'another-pass-2' }, auth: false });
  assert.equal(r.status, 409, 'setup cannot be repeated');
  r = await req('POST', '/api/admin/login', { body: { password: 'wrong' }, auth: false });
  assert.equal(r.status, 401);
  r = await req('POST', '/api/admin/login', { body: { password: 'shop-secret-1' }, auth: false });
  assert.equal(r.status, 200);
});

test('a tampered session cookie is rejected', async () => {
  const bad = cookie.slice(0, -3) + 'abc';
  const r = await req('GET', '/api/admin/orders', { cookieOverride: bad });
  assert.equal(r.status, 401);
});

test('settings validation and save', async () => {
  let r = await req('PUT', '/api/admin/settings', { body: { upiId: 'not a upi id' } });
  assert.equal(r.status, 400);
  r = await req('PUT', '/api/admin/settings', { body: { prices: { bw: { single: -1, double: 1 }, color: { single: 1, double: 1 } } } });
  assert.equal(r.status, 400);
  r = await req('PUT', '/api/admin/settings', { body: { publicUrl: 'javascript:alert(1)' } });
  assert.equal(r.status, 400);
  r = await req('PUT', '/api/admin/settings', {
    body: { upiId: 'shop@okbank', payeeName: 'Test Shop', shopName: 'Test Print', prices: { bw: { single: 2, double: 1.5 }, color: { single: 10, double: 8 } }, dryRun: true, requireApproval: true, colorPrinter: 'Test Colour Printer' },
  });
  assert.equal(r.status, 200);
  assert.equal(r.data.settings.upiId, 'shop@okbank');
  assert.ok(!JSON.stringify(r.data).includes('scrypt$'), 'no password hashes in settings response');
  assert.ok(!JSON.stringify(r.data).includes('secret'), 'no signing secret in settings response');
});

test('checkout blocked until there is a file', async () => {
  const r0 = await req('POST', '/api/orders', { auth: false });
  assert.equal(r0.status, 201);
  const r = await req('POST', `/api/orders/${r0.data.id}/checkout`, { auth: false, body: {} });
  assert.equal(r.status, 400);
});

test('upload counts pages, converts photos, rejects junk', async () => {
  pdf3 = await makePdf(3);
  const png = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#3366ff' } }).png().toBuffer();
  const r0 = await req('POST', '/api/orders', { auth: false });
  orderId = r0.data.id;
  const fake = Buffer.from('this is not a pdf at all');
  const r = await req('POST', `/api/orders/${orderId}/files`, {
    auth: false,
    form: fileForm([['notes.pdf', pdf3, 'application/pdf'], ['photo.png', png, 'image/png'], ['evil.pdf', fake, 'application/pdf'], ['doc.docx', Buffer.from('PK\x03\x04junk'), 'application/octet-stream']]),
  });
  assert.equal(r.status, 200);
  order = r.data.order;
  assert.equal(order.files.length, 2);
  assert.equal(order.files.find((f) => f.name === 'notes.pdf').pages, 3);
  assert.equal(order.files.find((f) => f.name === 'photo.png').pages, 1);
  assert.equal(r.data.errors.length, 2);
  // defaults: B&W, one side, 1 copy => 3*2 + 1*2 = 8
  assert.equal(order.total, 8);
});

test('pricing follows colour / sides / copies', async () => {
  const f = order.files.find((x) => x.name === 'notes.pdf');
  let r = await req('PATCH', `/api/orders/${orderId}/files/${f.id}`, { auth: false, body: { color: true, duplex: true, copies: 2 } });
  assert.equal(r.status, 200);
  const nf = r.data.files.find((x) => x.id === f.id);
  assert.equal(nf.rate, 8);
  assert.equal(nf.cost, 48); // 3 pages * 2 copies * 8
  assert.equal(nf.sheets, 4); // ceil(3/2)=2 sheets * 2 copies
  assert.equal(r.data.total, 50); // + photo 1*2
  for (const body of [{ copies: 0 }, { copies: 100 }, { copies: 1.5 }, { copies: '2' }, { color: 'yes' }, { duplex: 1 }]) {
    r = await req('PATCH', `/api/orders/${orderId}/files/${f.id}`, { auth: false, body });
    assert.equal(r.status, 400, JSON.stringify(body));
  }
  order = r.data && r.data.files ? r.data : order;
});

test('checkout builds a correct UPI link; files locked afterwards', async () => {
  let r = await req('POST', `/api/orders/${orderId}/checkout`, { auth: false, body: { name: 'Asha <b>' } });
  assert.equal(r.status, 200);
  assert.equal(r.data.status, 'awaiting_payment');
  assert.equal(r.data.total, 50);
  const link = r.data.upi.link;
  assert.match(link, /^upi:\/\/pay\?pa=shop@okbank&pn=Test%20Shop&am=50\.00&cu=INR&tn=Print%20PS-\d+&tr=PS-\d+$/);
  assert.match(r.data.upi.qr, /^data:image\/png;base64,/);
  r = await req('POST', `/api/orders/${orderId}/files`, { auth: false, form: fileForm([['late.pdf', pdf3, 'application/pdf']]) });
  assert.equal(r.status, 409);
  r = await req('PATCH', `/api/orders/${orderId}/files/${order.files[0].id}`, { auth: false, body: { copies: 5 } });
  assert.equal(r.status, 409);
});

test('price changes after checkout do not change an open order', async () => {
  await req('PUT', '/api/admin/settings', { body: { prices: { bw: { single: 99, double: 99 }, color: { single: 99, double: 99 } } } });
  const r = await req('GET', `/api/orders/${orderId}`, { auth: false });
  assert.equal(r.data.total, 50);
  await req('PUT', '/api/admin/settings', { body: { prices: { bw: { single: 2, double: 1.5 }, color: { single: 10, double: 8 } } } });
});

test('customer cannot approve, and unknown order ids 404', async () => {
  let r = await req('POST', `/api/admin/orders/${orderId}/approve`, { auth: false });
  assert.equal(r.status, 401);
  r = await req('GET', '/api/orders/' + 'a'.repeat(32), { auth: false });
  assert.equal(r.status, 404);
  r = await req('GET', '/api/orders/../../etc/passwd', { auth: false });
  assert.ok([400, 404].includes(r.status));
});

test('admin cannot approve before the customer says paid; then paid -> approve -> printed', async () => {
  let r = await req('POST', `/api/admin/orders/${orderId}/approve`);
  assert.equal(r.status, 409);
  r = await req('POST', `/api/orders/${orderId}/paid`, { auth: false });
  assert.equal(r.status, 200);
  assert.equal(r.data.status, 'paid_claimed');
  r = await req('GET', '/api/admin/orders');
  assert.equal(r.data.stats.pending, 1);
  const o = r.data.orders.find((x) => x.id === orderId);
  assert.equal(o.files[0].name.length > 0, true);
  // admin can preview a file
  const pv = await req('GET', `/api/admin/orders/${orderId}/files/${o.files[0].id}/pdf`);
  assert.equal(pv.status, 200);
  assert.match(pv.ct, /application\/pdf/);
  const pvNo = await req('GET', `/api/admin/orders/${orderId}/files/${o.files[0].id}/pdf`, { auth: false });
  assert.equal(pvNo.status, 401);
  r = await req('POST', `/api/admin/orders/${orderId}/approve`);
  assert.equal(r.status, 200);
  let st = '';
  for (let i = 0; i < 30 && st !== 'printed'; i++) {
    await new Promise((x) => setTimeout(x, 300));
    st = (await req('GET', `/api/orders/${orderId}`, { auth: false })).data.status;
  }
  assert.equal(st, 'printed');
  r = await req('POST', `/api/admin/orders/${orderId}/approve`);
  assert.equal(r.status, 409, 'cannot approve twice');
});

test('real print path: a missing printer makes the order fail visibly, and reprint works after fixing', async () => {
  await req('PUT', '/api/admin/settings', { body: { dryRun: false, bwPrinter: 'No Such Printer 123' } });
  const r0 = await req('POST', '/api/orders', { auth: false });
  const id = r0.data.id;
  await req('POST', `/api/orders/${id}/files`, { auth: false, form: fileForm([['one.pdf', await makePdf(1), 'application/pdf']]) });
  await req('POST', `/api/orders/${id}/checkout`, { auth: false, body: {} });
  await req('POST', `/api/orders/${id}/paid`, { auth: false });
  await req('POST', `/api/admin/orders/${id}/approve`);
  let o;
  for (let i = 0; i < 40; i++) {
    await new Promise((x) => setTimeout(x, 400));
    o = (await req('GET', '/api/admin/orders')).data.orders.find((x) => x.id === id);
    if (o.status !== 'printing') break;
  }
  assert.equal(o.status, 'failed', 'expected failure for a printer that does not exist, got ' + o.status + ' ' + o.error);
  assert.ok(o.error.length > 0);
  const cust = await req('GET', `/api/orders/${id}`, { auth: false });
  assert.equal(cust.data.error, undefined, 'customers never see raw printer errors');
  await req('PUT', '/api/admin/settings', { body: { dryRun: true, bwPrinter: '' } });
  let r = await req('POST', `/api/admin/orders/${id}/reprint`);
  assert.equal(r.status, 200);
  for (let i = 0; i < 20 && o.status !== 'printed'; i++) {
    await new Promise((x) => setTimeout(x, 300));
    o = (await req('GET', '/api/admin/orders')).data.orders.find((x) => x.id === id);
  }
  assert.equal(o.status, 'printed');
});

test('staff PIN can approve but not open settings', async () => {
  let r = await req('POST', '/api/admin/staff-pin', { body: { pin: 'shop-secret-1' } });
  assert.equal(r.status, 400, 'PIN must differ from admin password');
  r = await req('POST', '/api/admin/staff-pin', { body: { pin: '4321' } });
  assert.equal(r.status, 200);
  r = await req('POST', '/api/admin/login', { body: { password: '4321' }, auth: false });
  assert.equal(r.status, 200);
  const staff = r.sc.split(';')[0];
  assert.equal((await req('GET', '/api/admin/orders', { cookieOverride: staff })).status, 200);
  assert.equal((await req('GET', '/api/admin/settings', { cookieOverride: staff })).status, 403);
  assert.equal((await req('PUT', '/api/admin/settings', { cookieOverride: staff, body: { upiId: 'evil@bank' } })).status, 403);
  assert.equal((await req('POST', '/api/admin/staff-pin', { cookieOverride: staff, body: { pin: '9999' } })).status, 403);
});

test('reject deletes files; cash payment path; auto-print setting', async () => {
  const mk = async () => {
    const r0 = await req('POST', '/api/orders', { auth: false });
    await req('POST', `/api/orders/${r0.data.id}/files`, { auth: false, form: fileForm([['a.pdf', await makePdf(2), 'application/pdf']]) });
    await req('POST', `/api/orders/${r0.data.id}/checkout`, { auth: false, body: {} });
    return r0.data.id;
  };
  const a = await mk();
  let r = await req('POST', `/api/admin/orders/${a}/reject`, { body: { reason: 'Not paid' } });
  assert.equal(r.status, 200);
  assert.equal(r.data.status, 'rejected');
  assert.equal(r.data.files[0].deleted, true);
  const b = await mk();
  r = await req('POST', `/api/admin/orders/${b}/mark-paid`);
  assert.equal(r.data.status, 'paid_claimed');
  assert.equal(r.data.paidMethod, 'cash/manual');
  // auto print mode
  await req('PUT', '/api/admin/settings', { body: { requireApproval: false } });
  const c = await mk();
  r = await req('POST', `/api/orders/${c}/paid`, { auth: false });
  assert.ok(['printing', 'paid_claimed', 'printed'].includes(r.data.status));
  let st = r.data.status;
  for (let i = 0; i < 20 && st !== 'printed'; i++) {
    await new Promise((x) => setTimeout(x, 300));
    st = (await req('GET', `/api/orders/${c}`, { auth: false })).data.status;
  }
  assert.equal(st, 'printed', 'auto mode prints without approval');
  await req('PUT', '/api/admin/settings', { body: { requireApproval: true } });
});

test('colour is offered only when a colour printer is chosen', async () => {
  const mkDraft = async () => {
    const r0 = await req('POST', '/api/orders', { auth: false });
    const up = await req('POST', `/api/orders/${r0.data.id}/files`, { auth: false, form: fileForm([['c.pdf', await makePdf(1), 'application/pdf']]) });
    return { id: r0.data.id, fid: up.data.order.files[0].id };
  };
  const setColour = (name) => req('PUT', '/api/admin/settings', { body: { colorPrinter: name } });
  const wantColour = (o) => req('PATCH', `/api/orders/${o.id}/files/${o.fid}`, { auth: false, body: { color: true } });
  const config = async () => (await req('GET', '/api/config', { auth: false })).data;

  await setColour('');
  assert.equal((await config()).colorEnabled, false);
  assert.equal((await req('GET', '/api/admin/poster-info')).data.colorEnabled, false);
  const a = await mkDraft();
  assert.equal((await wantColour(a)).status, 400, 'cannot pick colour');
  assert.equal((await req('POST', '/api/admin/test-print', { body: { target: 'color' } })).status, 400);
  assert.equal((await req('POST', '/api/admin/test-print', { body: { target: 'bw' } })).status, 200);

  await setColour('Test Colour Printer');
  assert.equal((await config()).colorEnabled, true);
  assert.equal((await wantColour(a)).status, 200);

  // colour removed while the customer is still building the order
  await setColour('');
  let r = await req('POST', `/api/orders/${a.id}/checkout`, { auth: false, body: {} });
  assert.equal(r.status, 400, 'cannot pay for colour that cannot be printed');

  // colour removed after the customer paid: nothing prints, the shop sees why
  await setColour('Test Colour Printer');
  await req('POST', `/api/orders/${a.id}/checkout`, { auth: false, body: {} });
  await req('POST', `/api/orders/${a.id}/paid`, { auth: false });
  await setColour('');
  r = await req('POST', `/api/admin/orders/${a.id}/approve`);
  assert.equal(r.status, 200);
  const o = (await req('GET', '/api/admin/orders')).data.orders.find((x) => x.id === a.id);
  assert.equal(o.status, 'failed');
  assert.match(o.error, /colour printer/i);
});

test('security headers and pages', async () => {
  const res = await fetch(BASE + '/');
  assert.match(res.headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  for (const p of ['/admin', '/poster']) assert.equal((await fetch(BASE + p)).status, 200);
  const qr = await req('GET', '/api/admin/qr.svg');
  assert.equal(qr.status, 200);
  assert.match(qr.ct, /svg/);
});

test('per-printer settings: both sides can be switched off, bad values are cleaned or refused', async () => {
  const mk = async () => {
    const r0 = await req('POST', '/api/orders', { auth: false });
    const up = await req('POST', `/api/orders/${r0.data.id}/files`, { auth: false, form: fileForm([['d.pdf', await makePdf(2), 'application/pdf']]) });
    return { id: r0.data.id, fid: up.data.order.files[0].id };
  };
  const patch = (o, body) => req('PATCH', `/api/orders/${o.id}/files/${o.fid}`, { auth: false, body });
  const o = await mk();
  assert.equal((await patch(o, { duplex: true })).status, 200);

  const r = await req('PUT', '/api/admin/settings', { body: { bwSetup: { duplex: false, paper: 'A4,duplex"', tray: 'Tray 1', scale: 'shrink' } } });
  assert.equal(r.status, 200);
  assert.equal(r.data.settings.bwSetup.paper, 'A4duplex', 'commas and quotes are removed');
  assert.equal((await req('GET', '/api/config', { auth: false })).data.duplex.bw, false);
  // chosen before the shop switched it off: cannot be submitted
  assert.equal((await req('POST', `/api/orders/${o.id}/checkout`, { auth: false, body: {} })).status, 400);
  assert.equal((await patch(o, { duplex: true })).status, 400);
  assert.equal((await patch(o, { duplex: false })).status, 200);
  assert.equal((await req('PUT', '/api/admin/settings', { body: { bwSetup: { scale: 'zoom' } } })).status, 400);
  await req('PUT', '/api/admin/settings', { body: { bwSetup: { duplex: true, paper: 'A4', tray: '', scale: 'fit' } } });
});

test('dashboard can be installed as an app', async () => {
  assert.equal((await req('GET', '/admin.webmanifest', { auth: false })).status, 200);
  assert.equal((await req('GET', '/sw-admin.js', { auth: false })).status, 200);
  for (const icon of ['/icon-192.png', '/icon-512.png']) assert.equal((await req('GET', icon, { auth: false })).status, 200);
});

test('duplex assignments persist, control customer availability and provide a two-page test', async () => {
  const body={bwPrinter:'Mono',colorPrinter:'Colour',duplexPrinter:'Dedicated',duplexSetup:{paper:'A3',scale:'shrink',tray:'Tray 2',color:false},dryRun:true};
  const saved=await req('PUT','/api/admin/settings',{body});
  assert.equal(saved.status,200);
  const s=(await req('GET','/api/admin/settings')).data.settings;
  assert.equal(s.duplexPrinter,'Dedicated');assert.deepEqual(s.duplexSetup,body.duplexSetup);
  assert.deepEqual((await req('GET','/api/config',{auth:false})).data.duplex,{bw:true,color:false});
  assert.equal((await req('PUT','/api/admin/settings',{body:{duplexSetup:{color:'false'}}})).status,400);
  assert.equal((await req('PUT','/api/admin/settings',{body:{duplexSetup:{scale:'bad'}}})).status,400);
  const d=(await req('POST','/api/orders',{auth:false})).data;
  const up=await req('POST',`/api/orders/${d.id}/files`,{auth:false,form:fileForm([['duplex.pdf',await makePdf(2),'application/pdf']])});
  const endpoint=`/api/orders/${d.id}/files/${up.data.order.files[0].id}`;
  assert.equal((await req('PATCH',endpoint,{auth:false,body:{color:true,duplex:true}})).status,400);
  await req('PUT','/api/admin/settings',{body:{duplexSetup:{color:true}}});
  assert.equal((await req('PATCH',endpoint,{auth:false,body:{color:true,duplex:true}})).status,200);
  const testPrint=await req('POST','/api/admin/test-print',{body:{target:'duplex'}});
  assert.equal(testPrint.status,200);assert.equal(testPrint.data.dryRun,true);
  const pdfs=fs.readdirSync(path.join(DATA,'tmp')).filter(x=>x.startsWith('test-'));
  assert.ok((await Promise.all(pdfs.map(async x=>(await PDFDocument.load(fs.readFileSync(path.join(DATA,'tmp',x)))).getPageCount()))).includes(2));
  assert.equal((await req('POST','/api/admin/test-print',{body:{target:'other'}})).status,400);
  await req('PUT','/api/admin/settings',{body:{duplexPrinter:'',duplexSetup:{color:false}}});
  assert.deepEqual((await req('GET','/api/config',{auth:false})).data.duplex,{bw:true,color:true});
});
