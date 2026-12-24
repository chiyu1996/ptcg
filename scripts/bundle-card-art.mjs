import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { artKey, createBundledArt, hasImageSignature } from '../server/bundled-art.mjs';
import { validateImageUrl } from '../server/image-cache.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const seeds = path.join(root,'public/data'), cache = path.join(root,'.cache/images');
const target = path.join(root,'public/card-art');
const allowNetwork = process.argv.includes('--fetch');
const originals = process.argv.includes('--originals');
const bundled = createBundledArt(target);
const index = await readFile(path.join(target,'index.json'),'utf8').then(JSON.parse).catch(()=>({}));
await mkdir(target,{recursive:true});

async function local(url) {
  const key=artKey(url);
  try {
    const [meta, buffer] = await Promise.all([readFile(path.join(cache,key+'.json'),'utf8').then(JSON.parse),readFile(path.join(cache,key+'.bin'))]);
    if(buffer.length === meta.bytes && hasImageSignature(buffer,meta.contentType)) return {buffer,contentType:meta.contentType};
  } catch {}
  return bundled(url);
}

async function download(url) {
  try {
    const response = await fetch(validateImageUrl(url), {signal:AbortSignal.timeout(12000),redirect:'error'});
    if(!response.ok) { await response.body?.cancel(); return; }
    const contentType=(response.headers.get('content-type') ?? '').split(';')[0];
    const buffer=Buffer.from(await response.arrayBuffer());
    if(buffer.length < 8*1024*1024 && hasImageSignature(buffer,contentType)) return {buffer,contentType};
  } catch {}
}

for(const name of (await readdir(seeds)).filter(name=>/^ja-[\w-]+\.json$/.test(name)).sort()) {
  const {set,cards} = JSON.parse(await readFile(path.join(seeds,name),'utf8'));
  const group=originals?set.id+'-hd':set.id;
  const records=Array(cards.length);
  let cursor=0;
  const workers=Array.from({length:6},async()=>{
    while(cursor < cards.length) {
      const i=cursor++, source=cards[i].image;
      if(!source) continue;
      const original=validateImageUrl(source);
      const thumb=original.replace(/\/high\.webp$/,'/low.webp');
      const urls=originals?[original]:[...new Set([thumb,original])];
      for(const url of urls) {
        const result=await local(url);
        if(result) { records[i]={url,...result}; break; }
      }
      if(allowNetwork && !records[i]) {
        for(const url of urls) {
          const result=await download(url);
          if(result) { records[i]={url,...result}; break; }
        }
      }
    }
  });
  await Promise.all(workers);
  const available=records.filter(Boolean);
  const chunks=[]; let offset=0;
  for(const {url,buffer,contentType} of available) {
    const highKey=originals && !/^https:\/\/assets\.tcgdex\.net\/.+\/high\.webp$/.test(url) ? url+'#high' : url
    if(originals && index[artKey(highKey)]?.[0]===set.id)continue;
    index[artKey(highKey)]=[group,offset,buffer.length,contentType,artKey(buffer)];
    chunks.push(buffer); offset+=buffer.length;
  }
  const archive=path.join(target,group+'.bin');
  if(chunks.length) { await writeFile(archive+'.tmp',Buffer.concat(chunks)); await rename(archive+'.tmp',archive); }
  const missing=cards.filter((_,i)=>!records[i]).map(card=>card.localId);
  console.log(set.id, available.length + '/' + cards.length, missing.length ? 'missing: '+missing.join(', ') : '');
}
await writeFile(path.join(target,'index.json.tmp'),JSON.stringify(index)+'\n');
await rename(path.join(target,'index.json.tmp'),path.join(target,'index.json'));
