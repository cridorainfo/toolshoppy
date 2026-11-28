'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const net = require('node:net');
const SIX_HOURS = 6 * 3600000;
const MAX_FILE = 25 * 1024 * 1024;
const hash = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const id = () => crypto.randomBytes(16).toString('hex');
const validId = s => /^[a-f0-9]{32}$/.test(s || '');
const validSecret = s => /^[a-f0-9]{64}$/.test(s || '');
function fail(status, message) { const e = new Error(message); e.status = status; throw e; }
function kind(b) {
  if (b.subarray(0,5).toString() === '%PDF-') return 'pdf';
  if (b[0] === 255 && b[1] === 216 && b[2] === 255) return 'jpg';
  if (b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return 'png';
  if (b.subarray(0,4).toString() === 'RIFF' && b.subarray(8,12).toString() === 'WEBP') return 'webp';
  return null;
}
function visitor(req, railway) {
  // Railway overwrites X-Real-IP. Only enable in Railway's HTTP ingress, never a public TCP proxy.
  let ip = railway ? req.headers['x-real-ip'] : req.socket.remoteAddress;
  if (typeof ip !== 'string' || !net.isIP(ip)) fail(400, 'Invalid network address.');
  if (railway && require('./cloudflare-ips')(ip)) {
    const cf = req.headers['cf-connecting-ip'];
    if (typeof cf !== 'string' || !net.isIP(cf)) fail(400, 'Invalid edge address.');
    ip = cf;
  }
  return ip;
}
function createRelay({ dataDir, now = Date.now, storageCap = 1024 * 1024 * 1024, railway = false, limits = {} }) {
  if (!dataDir || !Number.isSafeInteger(storageCap) || storageCap < MAX_FILE) throw new Error('Invalid storage configuration');
  fs.mkdirSync(dataDir, { recursive: true });
  const filesDir = path.join(dataDir, 'files'); fs.mkdirSync(filesDir, { recursive: true });
  const dbPath = path.join(dataDir, 'state.json');
  let db = { shops: {}, orders: {}, limits: {} };
  if (fs.existsSync(dbPath)) db = JSON.parse(fs.readFileSync(dbPath, 'utf8')); // Fail closed on corruption.
  db.limits ||= {};
  const active = new Map();
  const save = () => { fs.writeFileSync(dbPath + '.tmp', JSON.stringify(db)); fs.renameSync(dbPath + '.tmp', dbPath); };
  const filePath = (o, f) => path.join(filesDir, o.id + '-' + f.id);
  function cleanup() {
    for (const o of Object.values(db.orders)) if (now() >= o.expiresAt) {
      for (const f of o.files) { active.get(o.id + '-' + f.id)?.destroy(); fs.rmSync(filePath(o, f), { force: true }); fs.rmSync(filePath(o, f) + '.part', { force: true }); }
      delete db.orders[o.id];
    }
    for (const [k,v] of Object.entries(db.limits)) if (v.until <= now()) delete db.limits[k];
    save();
  }
  cleanup();
  // At startup no upload can still be active. Remove incomplete and orphan files.
  const known = new Set(Object.values(db.orders).flatMap(o => o.files.filter(f => f.ready).map(f => path.basename(filePath(o,f)))));
  for (const f of fs.readdirSync(filesDir)) if (!known.has(f)) fs.rmSync(path.join(filesDir,f), { force:true });
  for (const o of Object.values(db.orders)) o.files = o.files.filter(f => f.ready);
  save();
  function limit(req, scope, maximum, window = 60000) {
    const key = scope + ':' + hash(visitor(req,railway));
    let v = db.limits[key]; if (!v || v.until <= now()) v = db.limits[key] = { n:0, until:now()+window };
    if (++v.n > (limits[scope] || maximum)) fail(429, 'Too many requests. Try again later.');
    save();
  }
  function authShop(req) {
    const s = db.shops[req.headers['x-shop-id']];
    const secret = (req.headers.authorization || '').replace(/^Bearer /,'');
    if (!s || !validSecret(secret) || s.secretHash !== hash(secret)) fail(401,'Shop authorization failed.');
    return s;
  }
  function getOrder(oid) {
    const o = validId(oid) && db.orders[oid];
    if (!o) fail(410,'Order expired or unavailable.');
    if (now() >= o.expiresAt) { cleanup(); fail(410,'Order expired.'); }
    return o;
  }
  function authOrder(req,oid) {
    const o = getOrder(oid); const secret = (req.headers.authorization || '').replace(/^Bearer /,'');
    if (!validSecret(secret) || hash(secret) !== o.tokenHash) fail(404,'Order unavailable.');
    return o;
  }
  const online = s => now() - s.seenAt < 30000;
  function accepting(s) { if (!s || !online(s)) fail(503,'Shop offline. Please try later.'); if (!s.settings?.accepting) fail(503,'Shop paused online orders. Please try later.'); }
  const publicOrder = o => ({ id:o.id, code:o.code, status:o.status, revision:o.revision, quote:o.quote, files:o.files.filter(f=>f.ready).map(({id,name,size,kind,options})=>({id,name,size,kind,options})), expiresAt:o.expiresAt, error:o.error || '', dryRun:!!o.dryRun });
  const shopOrder = o => ({ ...publicOrder(o), uploadedAt:o.uploadedAt, files:o.files.filter(f=>f.ready).map(f=>({...f})), paidMethod:o.paidMethod });
  async function json(req) {
    let b = ''; for await (const c of req) { b += c; if (Buffer.byteLength(b)>32768) fail(413,'Request too large.'); }
    try { return JSON.parse(b || '{}'); } catch { fail(400,'Invalid request.'); }
  }
  const send = (res,data,status=200) => { res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'}); res.end(JSON.stringify(data)); };
  async function route(req,res) {
    const p = new URL(req.url,'http://local').pathname;
    if (p === '/health') return send(res,{ok:true});
    if (p === '/api/register' && req.method === 'POST') {
      limit(req,'registration',5,3600000); const b=await json(req);
      if (!validSecret(b.secret)) fail(400,'Invalid registration.');
      const sid=hash(b.secret).slice(0,32);
      if (!db.shops[sid]) { if(Object.keys(db.shops).length>=10000)fail(503,'Service busy. Please try later.'); db.shops[sid]={id:sid,secretHash:hash(b.secret),link:id(),seenAt:0,settings:{}}; save(); }
      const s=db.shops[sid]; return send(res,{id:s.id,secret:b.secret,link:s.link});
    }
    if (p === '/api/shop/sync' && req.method === 'POST') {
      const s=authShop(req); const b=await json(req); const v=b.settings || {};
      s.seenAt=now(); s.settings={ name:String(v.name||'Print shop').slice(0,60), accepting:v.accepting===true, color:v.color===true, duplex:{bw:v.duplex?.bw===true,color:v.duplex?.color===true}, maxFileMB:Math.max(1,Math.min(25,Number(v.maxFileMB)||25)), prices:v.prices||{} };
      cleanup(); save(); return send(res,{link:s.link,serverTime:now(),orders:Object.values(db.orders).filter(o=>o.shopId===s.id).map(shopOrder)});
    }
    if (p === '/api/shop/rotate' && req.method === 'POST') { const s=authShop(req); const b=await json(req); if(!validId(b.key)) fail(400,'Invalid operation.'); if(s.rotationKey!==b.key){s.link=id();s.rotationKey=b.key;save();} return send(res,{link:s.link}); }
    const sm=p.match(/^\/api\/shops\/([a-f0-9]{32})$/);
    if(sm && req.method==='GET') { const s=Object.values(db.shops).find(s=>s.link===sm[1]); if(!s) fail(404,'Shop link unavailable. Ask the shop for its new QR.'); return send(res,{...s.settings,online:online(s)}); }
    if(p==='/api/orders' && req.method==='POST') {
      const b=await json(req); const s=Object.values(db.shops).find(s=>s.link===b.link); accepting(s);
      if(!validSecret(b.token)||!validId(b.key)) fail(400,'Invalid order request.');
      const oid=hash(s.id+b.key).slice(0,32); const existing=db.orders[oid];
      if(existing) {if(existing.tokenHash!==hash(b.token)) fail(409,'Operation already used.');return send(res,publicOrder(getOrder(oid)));}
      limit(req,'create',30,3600000);
      if(Object.keys(db.orders).length>=10000)fail(503,'Service busy. Please try later.');
      const o={id:oid,shopId:s.id,tokenHash:hash(b.token),code:'ON-'+oid.slice(0,8).toUpperCase(),status:'draft',revision:0,files:[],createdAt:now(),expiresAt:now()+SIX_HOURS};db.orders[oid]=o;save();return send(res,publicOrder(o),201);
    }
    const m=p.match(/^\/api\/orders\/([a-f0-9]{32})(?:\/(.*))?$/);
    if(!m) return false;
    const suffix=m[2]||'';
    if(suffix==='shop-update' && req.method==='POST') {
      const s=authShop(req),o=getOrder(m[1]); if(o.shopId!==s.id) fail(404,'Order unavailable.');const b=await json(req);
      if(b.revision!==o.revision) fail(409,'Order changed.');
      if(b.quote && o.status==='draft') { if(!Number.isSafeInteger(b.quote.totalPaise)||b.quote.totalPaise<0||b.quote.totalPaise>100000000 || typeof b.quote.upi !== 'string' || !b.quote.upi.startsWith('upi://pay?')) fail(400,'Invalid quote.'); o.quote=b.quote;o.quote.revision=o.revision; }
      if(b.error && o.status==='draft') o.error=String(b.error).slice(0,160);
      const permitted={awaiting_payment:['paid_claimed','printing','printed','failed','rejected'],paid_claimed:['printing','printed','rejected','failed'],printing:['printed','failed'],printed:['printing'],failed:['printing','rejected']};
      if(b.status && b.status!==o.status && permitted[o.status]?.includes(b.status)) {o.status=b.status;o.dryRun=!!b.dryRun;}
      save();return send(res,publicOrder(o));
    }
    const download=suffix.match(/^files\/([a-f0-9]{32})\/download$/);
    if(download && req.method==='GET') { const s=authShop(req),o=getOrder(m[1]);if(o.shopId!==s.id) fail(404,'File unavailable.');const f=o.files.find(f=>f.id===download[1]&&f.ready);if(!f)fail(404,'File unavailable.');res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':f.size,'Cache-Control':'no-store','Content-Disposition':'attachment; filename="document"'});fs.createReadStream(filePath(o,f)).pipe(res);return true; }
    const o=authOrder(req,m[1]);
    if(!suffix && req.method==='GET') return send(res,publicOrder(o));
    const fm=suffix.match(/^files\/([a-f0-9]{32})$/);
    if(fm && req.method==='PUT') {
      accepting(db.shops[o.shopId]); if(o.status!=='draft')fail(409,'Order is already submitted.');
      const prior=o.files.find(f=>f.id===fm[1]);if(prior?.ready){req.resume();return send(res,publicOrder(o));} if(prior)fail(409,'Upload already in progress.');
      limit(req,'upload',40); const size=Number(req.headers['content-length']);const max=Math.min(MAX_FILE,db.shops[o.shopId].settings.maxFileMB*1048576);
      if(!Number.isSafeInteger(size)||size<1||size>max)fail(413,'File too large. Maximum '+Math.round(max/1048576)+' MB.');
      if(o.files.length>=10)fail(400,'Maximum 10 files per order.');
      const used=Object.values(db.orders).reduce((n,x)=>n+x.files.reduce((a,f)=>a+f.size,0),0);
      if(used+size>storageCap)fail(507,'Storage full. Please try later.');
      let name;try{name=decodeURIComponent(req.headers['x-file-name']||'document');}catch{fail(400,'Invalid filename.');}
      if(!o.uploadedAt){o.uploadedAt=now();o.expiresAt=now()+SIX_HOURS;}
      const f={id:fm[1],name:String(name).replace(/[\x00-\x1f\x7f]/g,'').slice(0,120),size,ready:false,options:{color:false,duplex:false,copies:1}};
      o.files.push(f);o.revision++;o.quote=null;o.error='';save(); const target=filePath(o,f);active.set(o.id+'-'+f.id,req);
      let handle,received=0,head=Buffer.alloc(0);
      try {
        handle=await fs.promises.open(target+'.part','wx');
        for await(const chunk of req){if(now()>=o.expiresAt||!db.orders[o.id])fail(410,'Order expired.');received+=chunk.length;if(received>size)fail(413,'File too large.');if(head.length<16)head=Buffer.concat([head,chunk]).subarray(0,16);await handle.write(chunk);}
        await handle.close();handle=null;if(received!==size)fail(400,'Upload interrupted. Retry this file.');f.kind=kind(head);if(!f.kind)fail(415,'Wrong type. Use PDF, JPG, PNG or WebP.');
        getOrder(o.id);fs.renameSync(target+'.part',target);f.ready=true;save();return send(res,publicOrder(o));
      } catch(e) {if(handle)await handle.close();fs.rmSync(target+'.part',{force:true});o.files=o.files.filter(x=>x!==f);save();throw e;} finally {active.delete(o.id+'-'+f.id);}
    }
    if(fm && req.method==='PATCH') {
      accepting(db.shops[o.shopId]);if(o.status!=='draft')fail(409,'Order already submitted.');const f=o.files.find(f=>f.id===fm[1]&&f.ready);if(!f)fail(404,'File unavailable.');const b=await json(req);const s=db.shops[o.shopId].settings;
      if(typeof b.color!=='boolean'||typeof b.duplex!=='boolean'||!Number.isInteger(b.copies)||b.copies<1||b.copies>99)fail(400,'Invalid print options.');
      if(b.color&&!s.color||b.duplex&&!s.duplex[b.color?'color':'bw'])fail(400,'That print option is unavailable.');
      if(JSON.stringify(f.options)!==JSON.stringify(b)){f.options={color:b.color,duplex:b.duplex,copies:b.copies};o.revision++;o.quote=null;o.error='';save();}return send(res,publicOrder(o));
    }
    if(suffix==='checkout'&&req.method==='POST') {accepting(db.shops[o.shopId]);if(o.status==='awaiting_payment')return send(res,publicOrder(o));if(o.status!=='draft'||!o.files.length||o.files.some(f=>!f.ready)||!o.quote||o.quote.revision!==o.revision||o.quote.totalPaise<100)fail(409,'Wait for the shop to calculate your price.');o.status='awaiting_payment';save();return send(res,publicOrder(o));}
    if(suffix==='paid'&&req.method==='POST') {if(o.status==='awaiting_payment'){o.status='paid_claimed';o.paidMethod='upi';save();}else if(!['paid_claimed','printing','printed'].includes(o.status))fail(409,'Order is not waiting for payment.');return send(res,publicOrder(o));}
    fail(405,'Action unavailable.');
  }
  return { route,cleanup,db,save,filesDir };
}
module.exports={createRelay,SIX_HOURS,MAX_FILE,kind,visitor};
