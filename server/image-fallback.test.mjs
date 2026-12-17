import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createArtworkFallback } from './image-fallback.mjs';

const original='https://asia.pokemon-card.com/tw/card-img/tw00011181.png';
const card={id:'official-tw-11181',name:'蛋蛋',localId:'001',number:'001/106',image:original,language:'zh-tw',setId:'SV8'};
const data={id:'SV8',cards:[{id:'SV8-001',localId:'001',name:'蛋蛋',image:'https://assets.tcgdex.net/zh-tw/SV/SV8/001'}]};
async function resolver(cards=[card],upstream=data){
 const seedDir=await mkdtemp(path.join(tmpdir(),'ptcg-fallback-'));await writeFile(path.join(seedDir,'zh-tw-SV8.json'),JSON.stringify({cards}));
 let calls=0;const resolve=createArtworkFallback({seedDir,cacheDir:seedDir,fetchImpl:async input=>{calls++;assert.equal(input,'https://api.tcgdex.net/v2/zh-tw/sets/SV8');return Response.json(upstream)}});
 return {resolve,calls:()=>calls};
}

test('restores only catalogued artwork with matching language, set, number and name',async()=>{
 const {resolve,calls}=await resolver();const expected=data.cards[0].image+'/high.webp';
 assert.deepEqual(await Promise.all([resolve(original),resolve(original)]),[expected,expected]);assert.equal(calls(),1);
 assert.equal(await resolve('https://asia.pokemon-card.com/tw/card-img/unknown.png'),undefined);
});

test('does not replace parallel variants sharing the same printed number',async()=>{
 const variant={...card,id:'official-tw-12319',image:original.replace('11181','12319')};const {resolve,calls}=await resolver([card,variant]);
 assert.equal(await resolve(original),undefined);assert.equal(await resolve(variant.image),undefined);assert.equal(calls(),0);
});

test('rejects mismatched language, set, names, number and untrusted asset paths',async()=>{
 for(const upstream of [
  {...data,id:'SV9'},
  {...data,cards:[{...data.cards[0],name:'椰蛋樹'}]},
  {...data,cards:[{...data.cards[0],localId:'002'}]},
  {...data,cards:[{...data.cards[0],image:'https://assets.tcgdex.net/ja/SV/SV8/001'}]},
  {...data,cards:[{...data.cards[0],image:'https://assets.tcgdex.net/zh-tw/SV/SV9/001'}]},
  {...data,cards:[{...data.cards[0],image:'https://evil.test/zh-tw/SV/SV8/001'}]},
 ])assert.equal(await (await resolver([card],upstream)).resolve(original),undefined);
});

test('uses persisted catalog wrappers so newly loaded series and saved card URLs recover',async()=>{
 const cacheDir=await mkdtemp(path.join(tmpdir(),'ptcg-fallback-cache-'));
 await writeFile(path.join(cacheDir,'zh-tw-SV8.json'),JSON.stringify({time:Date.now(),value:{cards:[card]}}));
 const resolve=createArtworkFallback({seedDir:path.join(cacheDir,'missing'),cacheDir,fetchImpl:async()=>Response.json(data)});
 assert.equal(await resolve(original),data.cards[0].image+'/high.webp');
});
