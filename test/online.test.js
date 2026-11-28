'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'online-unit-'));process.env.DATA_DIR=dir;
const {db,FILES_DIR,TMP_DIR}=require('../lib/store');const {createOnline}=require('../lib/online');
test('online defaults off, credentials excluded from status, fixed cleanup ignores shop retention',()=>{
 assert.equal(db.settings.onlineEnabled,false);db.settings.retentionHours=720;db.online.secret='synthetic-test-secret';
 const o={id:'a'.repeat(32),source:'online',expiresAt:100,files:[{id:'b'.repeat(16)}]};db.orders[o.id]=o;
 const file=path.join(FILES_DIR,o.files[0].id+'.pdf');fs.writeFileSync(file,'synthetic');const tmp=path.join(TMP_DIR,'online-'+o.id);fs.mkdirSync(tmp);fs.writeFileSync(path.join(tmp,'partial'),'synthetic');
 const online=createOnline();assert.equal(JSON.stringify(online.view()).includes('synthetic-test-secret'),false);
 online.cleanup(99);assert.ok(fs.existsSync(file));online.cleanup(100);assert.equal(fs.existsSync(file),false);assert.equal(fs.existsSync(tmp),false);assert.equal(db.orders[o.id],undefined);
 fs.rmSync(dir,{recursive:true,force:true});
});
