'use strict';
const fs=require('node:fs');const path=require('node:path');const crypto=require('node:crypto');
const {db,save,FILES_DIR,TMP_DIR}=require('./store');const {processUpload}=require('./convert');const pricing=require('./pricing');const QRCode=require('qrcode');
const MAX_BYTES=25*1048576;
const {duplexAllowed}=require('./printer-routing');
function createOnline(){
  const origin=(process.env.RELAY_URL||'https://toolshoppy-print-relay-production.up.railway.app').replace(/\/$/,'');
  const u=new URL(origin);if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)))throw new Error('Relay must use HTTPS');
  db.online ||= {};let busy=false,lastOk=0,error='',timer;
  const auth=()=>({'x-shop-id':db.online.id,authorization:'Bearer '+db.online.secret});
  async function request(p,body,authenticated=true){const r=await fetch(origin+p,{method:'POST',headers:{'content-type':'application/json',...(authenticated?auth():{})},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});let data;try{data=await r.json();}catch{throw new Error('Relay unavailable');}if(!r.ok){const e=new Error(data.error||'Relay unavailable');e.status=r.status;throw e;}return data;}
  function cleanup(now=Date.now()){
    let changed=false;
    for(const o of Object.values(db.orders))if(o.source==='online'&&now>=o.expiresAt){
      for(const f of o.files)fs.rmSync(path.join(FILES_DIR,f.id+'.pdf'),{force:true});
      const dir=path.join(TMP_DIR,'online-'+o.id);fs.rmSync(dir,{recursive:true,force:true});
      delete db.orders[o.id];changed=true;
    }
    if(changed)save();
  }
  function settings(){const s=db.settings;return {name:s.shopName,accepting:!!s.onlineEnabled&&!s.onlinePaused&&/^[\w.\-]+@[\w]+$/.test(s.upiId),color:!!s.colorPrinter,duplex:{bw:duplexAllowed(s,false),color:duplexAllowed(s,true)},maxFileMB:Math.min(25,s.maxFileMB),prices:s.prices};}
  async function download(remote,f,o){
    const fileId=crypto.createHash('sha256').update(remote.id+f.id).digest('hex').slice(0,16);
    const tmp=path.join(TMP_DIR,'online-'+o.id);fs.mkdirSync(tmp,{recursive:true});const input=path.join(tmp,f.id);
    const r=await fetch(origin+'/api/orders/'+remote.id+'/files/'+f.id+'/download',{headers:auth(),signal:AbortSignal.timeout(120000)});
    if(!r.ok)throw new Error('Could not collect file');let received=0;const fd=fs.openSync(input,'w');
    try{for await(const chunk of r.body){received+=chunk.length;if(received>MAX_BYTES||Date.now()>=o.expiresAt)throw new Error('Upload expired or too large');fs.writeSync(fd,chunk);}}finally{fs.closeSync(fd);}
    try{if(received!==f.size)throw new Error('Incomplete download');const converted=await processUpload(input,f.name,db.settings.maxPagesPerFile,{online:true,fileId});if(Date.now()>=o.expiresAt||!db.orders[o.id]){fs.rmSync(path.join(FILES_DIR,fileId+'.pdf'),{force:true});throw new Error('Order expired');}return {...converted,id:fileId,name:f.name,remoteId:f.id,...f.options};}finally{fs.rmSync(input,{force:true});}
  }
  async function quote(o){const totalPaise=pricing.orderPaise(db.settings.prices,o);const q=new URLSearchParams({pa:db.settings.upiId,pn:db.settings.payeeName||db.settings.shopName,am:(totalPaise/100).toFixed(2),cu:'INR',tn:'Print '+o.code,tr:o.code});const upi='upi://pay?'+q;return {totalPaise,upi,qr:await QRCode.toDataURL(upi,{width:240,margin:1}),files:o.files.map(f=>({remoteId:f.remoteId,pages:f.pages,costPaise:pricing.filePaise(db.settings.prices,f)}))};}
  async function tick(){
    if(busy)return;cleanup();if(!db.settings.onlineEnabled&&!db.online.id)return;busy=true;
    try{
      if(!db.online.secret){db.online.secret=crypto.randomBytes(32).toString('hex');save();}
      if(!db.online.id){Object.assign(db.online,await request('/api/register',{secret:db.online.secret},false));save();}
      // Publish local decisions first. A stale relay snapshot must never undo an approval.
      for(const o of Object.values(db.orders).filter(o=>o.source==='online'&&!['draft','awaiting_payment'].includes(o.status))){
        try{await request('/api/orders/'+o.id+'/shop-update',{revision:o.onlineRevision,status:o.status,dryRun:o.dryRun});}catch(e){if(e.status!==410&&e.status!==409)throw e;}
      }
      const result=await request('/api/shop/sync',{settings:settings()});db.online.link=result.link;lastOk=Date.now();error='';save();
      for(const remote of result.orders){
        if(remote.expiresAt<=result.serverTime)continue;
        let o=db.orders[remote.id];
        if(!o){o=db.orders[remote.id]={id:remote.id,code:remote.code,source:'online',status:'draft',files:[],createdAt:Date.now(),updatedAt:Date.now(),expiresAt:Date.now()+Math.max(0,remote.expiresAt-result.serverTime),onlineRevision:remote.revision};save();}
        if(remote.uploadedAt && !o.uploadedAt){o.uploadedAt=remote.uploadedAt;o.expiresAt=Date.now()+Math.max(0,remote.expiresAt-result.serverTime);save();}
        // Never extend the deadline when clocks or settings change.
        o.expiresAt=Math.min(o.expiresAt,Date.now()+Math.max(0,remote.expiresAt-result.serverTime));
        if(!['draft','awaiting_payment','paid_claimed'].includes(o.status))continue;
        if(remote.status==='draft'){
          if(o.status!=='draft')continue;
          try{
            for(const f of remote.files){let local=o.files.find(x=>x.remoteId===f.id);if(!local){local=await download(remote,f,o);o.files.push(local);save();}Object.assign(local,f.options);}
            if(remote.files.length&&o.files.length===remote.files.length){o.onlineRevision=remote.revision;o.priceSnapshot=JSON.parse(JSON.stringify(db.settings.prices));save();await request('/api/orders/'+o.id+'/shop-update',{revision:remote.revision,quote:await quote(o)});}
          }catch(e){if(db.orders[o.id])await request('/api/orders/'+o.id+'/shop-update',{revision:remote.revision,error:'This file could not be processed. Ask the shop for help or start a new order with a PDF.'}).catch(()=>{});}
        }else if(remote.status==='awaiting_payment'&&o.status==='draft'){o.status='awaiting_payment';o.onlineRevision=remote.revision;o.updatedAt=Date.now();save();}
        else if(remote.status==='paid_claimed'&&['draft','awaiting_payment'].includes(o.status)){o.status='paid_claimed';o.onlineRevision=remote.revision;o.paidClaimedAt=Date.now();o.paidMethod=remote.paidMethod||'upi';o.updatedAt=Date.now();save();}
      }
    }catch{error='Relay cannot be reached. Wi-Fi orders still work.';}finally{busy=false;}
  }
  function view(){return {enabled:!!db.settings.onlineEnabled,paused:!!db.settings.onlinePaused,connected:Date.now()-lastOk<30000,error,url:db.online.link?origin+'/s/'+db.online.link:'',lastOk};}
  async function rotate(){if(!db.online.id)throw new Error('Enable online orders first');db.online.rotationKey ||=crypto.randomBytes(16).toString('hex');save();const r=await request('/api/shop/rotate',{key:db.online.rotationKey});db.online.link=r.link;delete db.online.rotationKey;save();return view();}
  function start(){cleanup();tick();timer=setInterval(tick,3000);timer.unref();const expiry=setInterval(()=>{try{cleanup();}catch{console.error('Online retention cleanup failed');process.exit(1);}},1000);expiry.unref();}
  return {start,tick,view,rotate,cleanup};
}
module.exports={createOnline};
