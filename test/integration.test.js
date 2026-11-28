'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');const crypto=require('node:crypto');const {spawn}=require('node:child_process');const {once}=require('node:events');const {createServer}=require('../server');
const APP=process.env.PRINT_APP_DIR||path.resolve(__dirname,'../../print-shop');
test('real shop app: upload, reprice, mandatory approval, dry-run, restart and fixed expiry', {timeout:90000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'online-e2e-'));const shopDir=path.join(dir,'shop');let clock=Date.now();const {server,relay:relayState}=createServer({dataDir:path.join(dir,'relay'),now:()=>clock});await new Promise(r=>server.listen(0,'127.0.0.1',r));const relay='http://127.0.0.1:'+server.address().port;const port=4250+crypto.randomInt(100);const base='http://127.0.0.1:'+port;let child,cookie='';
 const call=async(url,method='GET',body,headers={})=>{const r=await fetch(url,{method,headers:{...(body?{'content-type':'application/json'}:{}),...headers},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')};};
 const admin=(p,m='GET',b,headers={})=>call(base+p,m,b,{cookie,...headers});
 const wait=async(fn)=>{for(let i=0;i<100;i++){const r=await fn().catch(()=>null);if(r)return r;await new Promise(r=>setTimeout(r,250));}throw new Error('Timed out waiting for transition');};
 const start=async()=>{child=spawn(process.execPath,['server.js'],{cwd:APP,env:{...process.env,DATA_DIR:shopDir,PORT:String(port),RELAY_URL:relay,OPEN_BROWSER:'0'},stdio:'ignore'});await wait(async()=> (await fetch(base+'/api/config')).ok);};
 const stop=async()=>{if(child){child.kill();await once(child,'exit');child=null;}};
 try{
  await start();cookie=(await admin('/api/admin/setup','POST',{password:'synthetic-test-password'})).cookie.split(';')[0];
  await admin('/api/admin/settings','PUT',{shopName:'Synthetic online test',upiId:'synthetic@bank',onlineEnabled:true,requireApproval:false,dryRun:true,retentionHours:720});
  const online=await wait(async()=>{const d=(await admin('/api/admin/online')).data;return d.url&&d.connected&&d;});const link=online.url.split('/').pop();
  const token=crypto.randomBytes(32).toString('hex');const headers={authorization:'Bearer '+token};
  const o=(await call(relay+'/api/orders','POST',{link,token,key:crypto.randomBytes(16).toString('hex')})).data;const endpoint=relay+'/api/orders/'+o.id;const fid=crypto.randomBytes(16).toString('hex');
  const {PDFDocument}=require(path.join(APP,'node_modules/pdf-lib'));const pdf=await PDFDocument.create();pdf.addPage().drawText('Synthetic print test');const bytes=await pdf.save();
  for(let i=0;i<2;i++)assert.equal((await fetch(endpoint+'/files/'+fid,{method:'PUT',headers:{...headers,'x-file-name':'synthetic.pdf'},body:bytes})).status,200);
  let priced=await wait(async()=>{const d=(await call(endpoint,'GET',null,headers)).data;return d.quote&&d;});assert.equal(priced.quote.totalPaise,200);assert.equal(priced.files.length,1);
  await call(endpoint+'/files/'+fid,'PATCH',{color:false,duplex:false,copies:2},headers);
  priced=await wait(async()=>{const d=(await call(endpoint,'GET',null,headers)).data;return d.quote?.totalPaise===400&&d;});
  assert.equal((await call(endpoint+'/checkout','POST',null,headers)).data.status,'awaiting_payment');
  await call(endpoint+'/paid','POST',null,headers);await call(endpoint+'/paid','POST',null,headers);
  await wait(async()=> (await admin('/api/admin/orders')).data.orders.find(x=>x.id===o.id&&x.status==='paid_claimed'));
  assert.equal((await call(base+'/api/orders/'+o.id)).status,404,'LAN customer endpoint cannot access online order');
  const approved=await admin('/api/admin/orders/'+o.id+'/approve','POST');assert.equal(approved.data.status,'printing');assert.equal((await admin('/api/admin/orders/'+o.id+'/approve','POST')).status,409);
  const printed=await wait(async()=>{const d=(await call(endpoint,'GET',null,headers)).data;return d.status==='printed'&&d;});assert.equal(printed.dryRun,true);
  const op=crypto.randomUUID();assert.equal((await admin('/api/admin/orders/'+o.id+'/reprint','POST',null,{'x-operation-id':op})).data.status,'printing');
  await wait(async()=> (await admin('/api/admin/orders')).data.orders.find(x=>x.id===o.id&&x.status==='printed'));
  assert.equal((await admin('/api/admin/orders/'+o.id+'/reprint','POST',null,{'x-operation-id':op})).data.status,'printed','replaying completed reprint does not print twice');
  await stop();clock+=6*3600000+1;relayState.cleanup();const dbPath=path.join(shopDir,'db.json');const db=JSON.parse(fs.readFileSync(dbPath));db.orders[o.id].expiresAt=Date.now()-1;const filePath=path.join(shopDir,'files',db.orders[o.id].files[0].id+'.pdf');assert.ok(fs.existsSync(filePath));fs.writeFileSync(dbPath,JSON.stringify(db));await start();
  assert.equal(fs.existsSync(filePath),false,'expired files deleted before server accepts work');assert.equal((await admin('/api/admin/orders/'+o.id+'/reprint','POST')).status,404);
  assert.equal((await call(base+'/api/orders','POST')).status,201,'Wi-Fi mode still works');
 }finally{await stop();await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true});}
});
