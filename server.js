'use strict';
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {createRelay}=require('./lib/relay');
function createServer(options){
  const relay=createRelay(options);
  const server=http.createServer(async(req,res)=>{
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self' /assets/; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; object-src 'none'");
    // Absolute asset prefixes prevent same-origin injected tracking scripts outside /assets/.
    const origin=process.env.PUBLIC_ORIGIN;
    if(origin)res.setHeader('Content-Security-Policy',`default-src 'none'; script-src ${origin}/assets/; style-src ${origin}/assets/; img-src ${origin}/assets/ data:; font-src ${origin}/assets/; connect-src ${origin}/api/; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; object-src 'none'`);
    res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Cache-Control','no-store');
    try {
      const handled=await relay.route(req,res);if(handled!==false||res.writableEnded)return;
      const p=new URL(req.url,'http://local').pathname;
      let file;if(/^\/s\/[a-f0-9]{32}\/?$/.test(p)||p==='/')file='index.html';else if(/^\/assets\/[a-zA-Z0-9._/-]+$/.test(p)&&!p.includes('..'))file=p.slice(1);
      if(req.method!=='GET'||!file)throw Object.assign(new Error('Not found.'),{status:404});
      const target=path.join(__dirname,'public',file);if(!fs.existsSync(target))throw Object.assign(new Error('Not found.'),{status:404});
      res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream');fs.createReadStream(target).pipe(res);
    }catch(e){if(!res.headersSent){res.writeHead(e.status||500,{'Content-Type':'application/json'});res.end(JSON.stringify({error:e.status?e.message:'Service unavailable. Please retry.'}));}else res.destroy();}
  });
  server.requestTimeout=120000;server.headersTimeout=15000;
  const timer=setInterval(()=>{try{relay.cleanup();}catch{console.error('Retention cleanup failed');server.close();process.exitCode=1;}},1000);timer.unref();server.on('close',()=>clearInterval(timer));return {server,relay};
}
if(require.main===module){
  if(process.env.NODE_ENV==='production'&&!process.env.PUBLIC_ORIGIN)throw new Error('PUBLIC_ORIGIN required');
  const {server}=createServer({dataDir:process.env.DATA_DIR||path.join(__dirname,'data'),storageCap:Number(process.env.STORAGE_CAP_BYTES)||1073741824,railway:process.env.RAILWAY_INGRESS==='1'});
  server.listen(Number(process.env.PORT)||3100,'0.0.0.0',()=>console.log('Print relay ready'));
}
module.exports={createServer};
