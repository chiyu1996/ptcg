const test=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {mkdtemp,readFile,readdir,rm}=require('node:fs/promises');
const {tmpdir}=require('node:os');
const path=require('node:path');
const {createExtensionManager}=require('../../../desktop/extensions.cjs');

const bytes=Buffer.from('524946460400000057454250','hex'),sha256=createHash('sha256').update(bytes).digest('hex');
const url='https://assets.tcgdex.net/ja/S/SV8a/001/high.webp',key=createHash('sha256').update(url).digest('hex');
const pack={id:'SV8a-hd',setId:'SV8a',title:'SV8a · 示例扩展包',bytes:bytes.length,sha256,file:'packs/SV8a-hd.ptcg-art',entries:{[key]:['SV8a-hd',0,bytes.length,'image/webp',sha256]}};

test('card art extensions download into the player directory with progress and can be removed',async()=>{
 const directory=await mkdtemp(path.join(tmpdir(),'ptcg-extension-'));test.after(()=>rm(directory,{recursive:true,force:true}));
 const requested=[],progress=[];let changed=0;
 const manager=createExtensionManager({directory,baseUrl:'https://example.test/ptcg/extensions/',onChange:()=>changed++,fetchImpl:async input=>{requested.push(String(input));return String(input).endsWith('catalog.json')?new Response(JSON.stringify({schema:1,packs:[pack]}),{headers:{'content-type':'application/json'}}):new Response(bytes,{headers:{'content-length':String(bytes.length)}});}});
 const initial=await manager.getState();assert.equal(initial.available,true);assert.equal(initial.packs[0].installed,false);
 const installed=await manager.install(pack.id,value=>progress.push(value));assert.equal(installed.packs[0].installed,true);assert.equal(progress.at(-1).received,bytes.length);assert.equal(changed,1);
 assert.deepEqual(await readFile(path.join(directory,'packs',pack.id+'.ptcg-art')),bytes);
 const record=JSON.parse(await readFile(path.join(directory,'installed',pack.id+'.json'),'utf8'));assert.equal(record.sha256,sha256);assert.deepEqual(record.entries,pack.entries);
 assert.equal(requested.length,2);assert.ok(requested.every(value=>value.startsWith('https://example.test/ptcg/extensions/')));
 const removed=await manager.remove(pack.id);assert.equal(removed.packs[0].installed,false);assert.deepEqual(await readdir(path.join(directory,'installed')),[]);
});

test('card art extensions reject mismatched archives and leave no installed record',async()=>{
 const directory=await mkdtemp(path.join(tmpdir(),'ptcg-extension-'));test.after(()=>rm(directory,{recursive:true,force:true}));
 const tampered=Buffer.from(bytes);tampered[11]^=1;
 const manager=createExtensionManager({directory,baseUrl:'https://example.test/ptcg/extensions/',fetchImpl:async input=>String(input).endsWith('catalog.json')?new Response(JSON.stringify({schema:1,packs:[pack]})):new Response(tampered)});
 await assert.rejects(manager.install(pack.id),/校验失败/);
 assert.deepEqual(await readdir(path.join(directory,'packs')),[]);assert.deepEqual(await readdir(path.join(directory,'installed')),[]);
});

test('card art extension catalogs cannot escape the configured download directory',async()=>{
 const directory=await mkdtemp(path.join(tmpdir(),'ptcg-extension-'));test.after(()=>rm(directory,{recursive:true,force:true}));
 const bad={...pack,file:'../outside.ptcg-art'};
 const manager=createExtensionManager({directory,baseUrl:'https://example.test/ptcg/extensions/',fetchImpl:async()=>new Response(JSON.stringify({schema:1,packs:[bad]}))});
 const state=await manager.getState();assert.equal(state.available,false);assert.match(state.error,/无效/);
});
