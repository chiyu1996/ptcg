const test=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {mkdtemp,mkdir,readFile,readdir,rm,writeFile}=require('node:fs/promises');
const {tmpdir}=require('node:os');
const path=require('node:path');
const {PACK_NAMES,createExtensionManager}=require('../../../desktop/extensions.cjs');

const bytes=Buffer.from('524946460400000057454250','hex'),id='SV8a-hd';
const image='https://assets.tcgdex.net/ja/SV/SV8a/001/high.webp';
const key=value=>createHash('sha256').update(value).digest('hex');

async function fixture(cardImage=image){
 const root=await mkdtemp(path.join(tmpdir(),'ptcg-extension-')),dataDir=path.join(root,'data'),artIndexPath=path.join(root,'index.json');
 await mkdir(dataDir,{recursive:true});
 await writeFile(path.join(dataDir,'ja-SV8a.json'),JSON.stringify({set:{id:'SV8a',name:'テラスタルフェスex'},cards:[{image:cardImage}]}));
 await writeFile(artIndexPath,JSON.stringify({[key(image)]:[id,0,bytes.length,'image/webp',key(bytes)]}));
 return {root,dataDir,artIndexPath};
}

test('card art extensions download high images from TCGdex, assemble an archive and can be removed',async()=>{
 const source=await fixture();test.after(()=>rm(source.root,{recursive:true,force:true}));const directory=path.join(source.root,'extensions'),requested=[],progress=[];let changed=0;
 const manager=createExtensionManager({directory,...source,assetOriginUrl:'https://tcgdex.test/',onChange:()=>changed++,fetchImpl:async input=>{requested.push(String(input));return new Response(bytes,{headers:{'content-type':'image/webp'}});}});
 const initial=await manager.getState();assert.equal(initial.available,true);assert.equal(initial.packs[0].title,'太晶庆典 ex');assert.equal(initial.packs[0].installed,false);
 const installed=await manager.install(id,value=>progress.push(value));assert.equal(installed.packs[0].installed,true);assert.deepEqual(progress.at(-1),{id,completed:1,total:1});assert.equal(changed,1);
 assert.deepEqual(await readFile(path.join(directory,'packs',id+'.ptcg-art')),bytes);assert.deepEqual(requested,['https://tcgdex.test/ja/SV/SV8a/001/high.webp']);
 const record=JSON.parse(await readFile(path.join(directory,'installed',id+'.json'),'utf8'));assert.equal(record.archive,id+'.ptcg-art');assert.deepEqual(record.entries[key(image)], [id,0,bytes.length,'image/webp',key(bytes)]);
 const removed=await manager.remove(id);assert.equal(removed.packs[0].installed,false);assert.deepEqual(await readdir(path.join(directory,'installed')),[]);
});

test('different card art series download concurrently through the shared TCGdex limit',async()=>{
 const root=await mkdtemp(path.join(tmpdir(),'ptcg-extension-multi-')),dataDir=path.join(root,'data'),artIndexPath=path.join(root,'index.json');test.after(()=>rm(root,{recursive:true,force:true}));
 await mkdir(dataDir,{recursive:true});
 const specs=[['SV8a','太晶庆典 ex'],['S12a','VSTAR 宇宙']],index={};
 for(const [set,name] of specs){const setId=set+'-hd',url='https://assets.tcgdex.net/ja/S/'+set+'/001/high.webp';await writeFile(path.join(dataDir,'ja-'+set+'.json'),JSON.stringify({set:{id:set,name},cards:[{image:url}]}));index[key(url)]=[setId,0,bytes.length,'image/webp',key(bytes)];}
 await writeFile(artIndexPath,JSON.stringify(index));
 let active=0,maximum=0,requests=0;const progress={};
 const manager=createExtensionManager({directory:path.join(root,'extensions'),dataDir,artIndexPath,assetOriginUrl:'https://tcgdex.test/',concurrency:2,fetchImpl:async()=>{requests++;active++;maximum=Math.max(maximum,active);await new Promise(resolve=>setTimeout(resolve,30));active--;return new Response(bytes,{headers:{'content-type':'image/webp'}});}});
 const results=await Promise.all(['SV8a-hd','S12a-hd'].map(id=>manager.install(id,item=>(progress[item.id]=item))));
 assert.equal(requests,2);assert.equal(maximum,2);assert.ok(results.every(result=>result.packs[0].installed));assert.deepEqual(progress['SV8a-hd'],{id:'SV8a-hd',completed:1,total:1});assert.deepEqual(progress['S12a-hd'],{id:'S12a-hd',completed:1,total:1});
});

test('card art extensions reject invalid TCGdex images and leave no installed record',async()=>{
 const source=await fixture();test.after(()=>rm(source.root,{recursive:true,force:true}));const directory=path.join(source.root,'extensions'),tampered=Buffer.from(bytes);tampered[11]^=1;
 const manager=createExtensionManager({directory,...source,assetOriginUrl:'https://tcgdex.test/',fetchImpl:async()=>new Response(tampered,{headers:{'content-type':'image/webp'}})});
 await assert.rejects(manager.install(id),/校验失败/);assert.equal((await manager.getState()).packs[0].installed,false);assert.equal(require('node:fs').existsSync(path.join(directory,'installed')),false);
});

test('card art extension lists only images hosted by TCGdex',async()=>{
 const source=await fixture('https://www.pokemon-card.com/assets/images/card_images/large/M6/050339.jpg');test.after(()=>rm(source.root,{recursive:true,force:true}));
 const manager=createExtensionManager({directory:path.join(source.root,'extensions'),...source,fetchImpl:async()=>{throw Error('should not fetch')}});const state=await manager.getState();assert.equal(state.available,false);assert.equal(state.packs.length,0);assert.match(state.error,/TCGdex/);
});

test('resource names and order match the in-game Chinese pack catalog',()=>{
 const catalog=require('../../../src/data/balance/packs.json').catalog;
 assert.deepEqual(Object.entries(PACK_NAMES),catalog.map(pack=>[pack.id,pack.name]));
});
