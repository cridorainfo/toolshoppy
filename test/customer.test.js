'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');

function browser(uploadResponse){
 const elements=new Map(), uploaded=[], urls=[];
 const element=id=>{if(!elements.has(id))elements.set(id,{hidden:true,disabled:false,value:'',files:[],textContent:'',innerHTML:'',handlers:{},addEventListener(event,fn){this.handlers[event]=fn;}});return elements.get(id);};
 const order={id:'order',code:'TEST',status:'draft',files:[],expiresAt:Date.now()+3600000};
 const storage=new Map();
 const fetch=async(url,init={})=>{
  let status=200,data;
  if(init.method==='PUT'){uploaded.push(init.headers['x-file-name']);urls.push(url);({status,data}=await uploadResponse(uploaded.length,init));}
  else if(url.startsWith('/api/shops/'))data={name:'Test',online:true,accepting:true,maxFileMB:25};
  else data=order;
  return {ok:status>=200&&status<300,status,json:async()=>data};
 };
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../public/assets/customer.js'),'utf8'),{document:{getElementById:element,activeElement:null},location:{pathname:'/s/test'},crypto:webcrypto,sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},fetch,AbortSignal,setInterval:()=>0});
 const settled=async()=>{for(let n=0;n<100;n++){await new Promise(r=>setImmediate(r));if(!element('files').disabled)return;}throw new Error('Upload did not settle');};
 const choose=async names=>{element('files').files=names.map(name=>({name,size:4,arrayBuffer:async()=>new Uint8Array(4).buffer}));element('files').handlers.change();await settled();};
 return {element,uploaded,urls,choose,settled};
}

test('a rejected file does not poison later files or the next selection',async()=>{
 const b=browser(async(_n,init)=>init.headers['x-file-name']==='bad.pdf'?{status:415,data:{error:'Wrong type'}}:{status:200,data:{}});
 await b.settled();await b.choose(['bad.pdf','valid.pdf']);
 assert.deepEqual(b.uploaded,['bad.pdf','valid.pdf']);
 assert.match(b.element('message').textContent,/bad.pdf: Wrong type/);
 assert.equal(b.element('retry').hidden,true);
 await b.choose(['next.pdf']);
 assert.deepEqual(b.uploaded,['bad.pdf','valid.pdf','next.pdf']);
});

test('interrupted upload retries the same file id without resending completed files',async()=>{
 const ids=[];
 const b=browser(async(n,init)=>{ids.push(init.headers['x-file-name']);if(n===2)throw new TypeError('Failed to fetch');return {status:200,data:{}};});
 await b.settled();await b.choose(['first.pdf','second.pdf']);
 assert.equal(b.element('retry').hidden,false);
 b.element('retry').onclick();await b.settled();
 assert.deepEqual(ids,['first.pdf','second.pdf','second.pdf']);
 assert.equal(b.urls[1],b.urls[2]);
 assert.equal(b.element('retry').hidden,true);
});
