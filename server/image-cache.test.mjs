import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { createImageCache, validateImageUrl } from './image-cache.mjs';
import { createApp } from './index.mjs';

const url='https://assets.tcgdex.net/ja/SV/SV8a/001/low.webp';
const bytes=Buffer.from('524946460400000057454250','hex');
const picture=()=>new Response(bytes,{headers:{'Content-Type':'image/webp'}});
const folder=()=>mkdtemp(path.join(tmpdir(),'ptcg-images-'));
const keyOf=input=>createHash('sha256').update(input).digest('hex');

test('image allowlist accepts verified language artwork and product roots only',()=>{
 for(const input of [url,'https://assets.tcgdex.net/zh-tw/SV/SV8/001/high.webp','https://asia.pokemon-card.com/tw/card-img/products/tw_SV8aF_pkg.png','https://www.pokemon-card.com/assets/images/card_images/large/M6/card.jpg','https://www.pokemon-card.com/ex/sv8a/assets/images/hero-pack.png'])assert.equal(validateImageUrl(input),input);
 for(const input of ['http://assets.tcgdex.net/ja/x.webp','https://assets.tcgdex.net.evil.test/ja/x.webp','https://assets.tcgdex.net/en/x.webp','https://assets.tcgdex.net:444/ja/x.webp','https://user:pass@assets.tcgdex.net/ja/x.webp','https://www.pokemon-card.com/index.php','https://example.com/a.png','https://asia.pokemon-card.com/tw/card-img/../index.php',url+'?x='+ 'a'.repeat(2100)])assert.throws(()=>validateImageUrl(input),{status:400});
});
test('image cache buffers the full response, deduplicates requests and persists across restart',async()=>{
 const cacheDir=await folder();let requests=0;
 const cache=createImageCache({cacheDir,fetchImpl:async()=>{requests++;await new Promise(r=>setTimeout(r,5));return picture()}});
 const [a,b]=await Promise.all([cache.get(url),cache.get(url)]);assert.deepEqual(a.buffer,bytes);assert.deepEqual(b.buffer,bytes);assert.equal(a.contentType,'image/webp');assert.equal(requests,1);
 const restarted=createImageCache({cacheDir,fetchImpl:async()=>{throw Error('offline')}});assert.deepEqual((await restarted.get(url)).buffer,bytes);
});

test('saved images remain local-first after 30 days and an offline restart',async()=>{
 const cacheDir=await folder();await createImageCache({cacheDir,fetchImpl:async()=>picture()}).get(url);
 const file=path.join(cacheDir,keyOf(url)+'.json'),meta=JSON.parse(await readFile(file,'utf8'));
 await writeFile(file,JSON.stringify({...meta,storedAt:Date.now()-365*24*60*60*1000}));let calls=0;
 const restarted=createImageCache({cacheDir,fetchImpl:async()=>{calls++;throw Error('offline');}});
 assert.deepEqual((await restarted.get(url)).buffer,bytes);assert.equal(calls,0);
});

test('default local storage does not evict images when more than 512 have been viewed',async()=>{
 const cacheDir=await folder(),meta=JSON.stringify({storedAt:Date.now()-1000,bytes:bytes.length,contentType:'image/webp'});
 await Promise.all(Array.from({length:512},async(_,i)=>{
  const key=keyOf(url.replace('/001/',`/saved-${i}/`));await writeFile(path.join(cacheDir,key+'.json'),meta);
 }));
 await createImageCache({cacheDir,fetchImpl:async()=>picture()}).get(url);
 assert.equal((await readdir(cacheDir)).filter(f=>f.endsWith('.json')).length,513);
});

test('a locally saved high resolution image satisfies a thumbnail without network access',async()=>{
 const cacheDir=await folder(),high=url.replace('/low.webp','/high.webp');
 await createImageCache({cacheDir,fetchImpl:async()=>picture()}).get(high);let calls=0;
 const restarted=createImageCache({cacheDir,fetchImpl:async()=>{calls++;throw Error('offline');}});
 assert.deepEqual((await restarted.get(url)).buffer,bytes);assert.equal(calls,0);
});

test('temporary source failures retry once and persist only the successful image',async()=>{
 const cacheDir=await folder();let calls=0;
 const cache=createImageCache({cacheDir,retryDelayMs:0,fetchImpl:async()=>++calls===1?new Response('',{status:503}):picture()});
 const [a,b]=await Promise.all([cache.get(url),cache.get(url)]);
 assert.deepEqual(a.buffer,bytes);assert.deepEqual(b.buffer,bytes);assert.equal(calls,2);
 assert.deepEqual((await createImageCache({cacheDir,fetchImpl:async()=>{throw Error('offline');}}).get(url)).buffer,bytes);
});

test('invalid image content and permanent 404 responses on single-size sources are not retried or saved',async()=>{
 for(const response of [()=>new Response('<html>',{headers:{'content-type':'text/html'}}),()=>new Response('',{status:404})]){
  const cacheDir=await folder();let calls=0;
  await assert.rejects(createImageCache({cacheDir,retryDelayMs:0,fetchImpl:async()=>{calls++;return response();}}).get('https://www.pokemon-card.com/assets/images/card_images/large/M6/card.jpg'),{status:502});
  assert.equal(calls,1);assert.deepEqual(await readdir(cacheDir),[]);
 }
});

test('missing TCGdex thumbnail resolves only its own original and persists at the true resolution',async()=>{
 const cacheDir=await folder(),original=url.replace('/low.webp','/high.webp'),calls=[];
 const cache=createImageCache({cacheDir,fetchImpl:async input=>{calls.push(input);return input===url?new Response('',{status:404}):picture()}});
 assert.deepEqual((await cache.get(url)).buffer,bytes);
 assert.deepEqual(calls,[url,original]);assert.equal((await cache.get(original)).cacheStatus,'disk');assert.equal(calls.length,2);
});

test('failed high resolution downloads can display the matching local thumbnail without poisoning high resolution storage',async()=>{
 const cacheDir=await folder();await createImageCache({cacheDir,fetchImpl:async()=>picture()}).get(url);
 const high=url.replace('/low.webp','/high.webp');
 const offline=createImageCache({cacheDir,retryDelayMs:0,fetchImpl:async()=>new Response('',{status:503})});
 assert.deepEqual((await offline.get(high)).buffer,bytes);
 assert.equal((await readdir(cacheDir)).includes(keyOf(high)+'.bin'),false);
 let calls=0;await createImageCache({cacheDir,fetchImpl:async()=>{calls++;return picture();}}).get(high);assert.equal(calls,1);
});

test('a storage write failure does not turn a successfully downloaded image into a broken image',async()=>{
 const directory=await folder(),cacheDir=path.join(directory,'not-a-directory');await writeFile(cacheDir,'occupied');
 const warnings=[],cache=createImageCache({cacheDir,fetchImpl:async()=>picture(),onWarning:message=>warnings.push(message)});
 assert.deepEqual((await cache.get(url)).buffer,bytes);assert.equal(warnings.length,1);
});
test('image downloads never exceed configured concurrency',async()=>{
 let active=0,maximum=0;const cache=createImageCache({cacheDir:await folder(),concurrency:2,fetchImpl:async()=>{active++;maximum=Math.max(maximum,active);await new Promise(r=>setTimeout(r,5));active--;return picture();}});
 await Promise.all(Array.from({length:7},(_,i)=>cache.get(url.replace('/001/',`/00${i}/`))));assert.ok(maximum<=2);assert.ok(maximum>0);
});
test('upstream failures, non-image MIME and oversized bodies remain 502 failures',async()=>{
 for(const fetchImpl of [async()=>new Response('',{status:503}),async()=>new Response('<html>',{headers:{'content-type':'text/html'}}),async()=>new Response(bytes,{headers:{'content-type':'image/webp','content-length':'1000'}}),async()=>new Response(new Uint8Array(50),{headers:{'content-type':'image/png'}})]){
 const cache=createImageCache({cacheDir:await folder(),maxBytes:20,fetchImpl});await assert.rejects(cache.get(url),{status:502});
 }
});
test('redirects are manually checked before fetching the next origin',async()=>{
 let calls=0;const cache=createImageCache({cacheDir:await folder(),fetchImpl:async(_url,options)=>{calls++;assert.equal(options.redirect,'manual');return new Response('',{status:302,headers:{location:'https://evil.test/image.png'}})}});
 await assert.rejects(cache.get(url),{status:502});assert.equal(calls,1);
 const allowed=createImageCache({cacheDir:await folder(),fetchImpl:async input=>input===url?new Response('',{status:302,headers:{location:url.replace('low.webp','high.webp')}}):picture()});assert.deepEqual((await allowed.get(url)).buffer,bytes);
});
test('image HTTP route sends only a completed image with browser cache and nosniff headers',async t=>{
 const images=createImageCache({cacheDir:await folder(),fetchImpl:async()=>picture()});const server=createApp({images}).listen(0);t.after(()=>server.close());await new Promise(r=>server.once('listening',r));const base=`http://localhost:${server.address().port}`;
 const response=await fetch(base+'/api/image?url='+encodeURIComponent(url));assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),'image/webp');assert.equal(response.headers.get('x-content-type-options'),'nosniff');assert.match(response.headers.get('cache-control'),/max-age=/);assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes);assert.equal((await fetch(base+'/api/image?url='+encodeURIComponent('https://evil.test/a.png'))).status,400);
});

test('cache expires and refetches, and disk retention evicts older entries',async()=>{
 const cacheDir=await folder();let calls=0;const fetchImpl=async()=>{calls++;return picture()};
 const cache=createImageCache({cacheDir,fetchImpl,maxEntries:1});await cache.get(url);await cache.get(url.replace('/001/','/002/'));await cache.get(url);assert.equal(calls,3);
 const expired=createImageCache({cacheDir,fetchImpl,ttlMs:0});await expired.get(url);assert.equal(calls,4);
});
test('upstream request and body must complete inside the network timeout',async()=>{
 const cache=createImageCache({cacheDir:await folder(),timeoutMs:5,retryDelayMs:0,fetchImpl:async(_url,{signal})=>new Promise((_resolve,reject)=>{signal.addEventListener('abort',()=>reject(signal.reason),{once:true});})});
 await assert.rejects(cache.get(url),{status:502});
});

test('percent-encoded path separators cannot escape an allowed image directory',()=>{
 assert.throws(()=>validateImageUrl('https://asia.pokemon-card.com/tw/card-img/%2e%2e%2fother/card.png'),{status:400});
});

test('real Taiwan product filenames accept safely encoded spaces and parentheses',()=>{
 for(const input of ['https://asia.pokemon-card.com/tw/card-img/products/SC2%20DECK.png','https://asia.pokemon-card.com/tw/card-img/products/M2_pillow_img_TWHK%20(1).png','https://asia.pokemon-card.com/tw/card-img/products/M2_pillow_img_TWHK%20%281%29.png'])assert.equal(validateImageUrl(input),input);
 for(const input of ['https://asia.pokemon-card.com/tw/card-img/products/SC2%2fDECK.png','https://asia.pokemon-card.com/tw/card-img/products/SC2%5cDECK.png','https://asia.pokemon-card.com/tw/card-img/products/SC2%252fDECK.png','https://asia.pokemon-card.com/tw/card-img/products/../products/card.png','https://asia.pokemon-card.com/tw/card-img/products/%2e%2e/products/card.png','https://asia.pokemon-card.com/tw/card-img/products/bad%00name.png'])assert.throws(()=>validateImageUrl(input),{status:400});
});

test('failed official artwork uses a verified fallback and caches it for old saved URLs',async()=>{
 const original='https://asia.pokemon-card.com/tw/card-img/tw00011181.png';
 const backup='https://assets.tcgdex.net/zh-tw/SV/SV8/001/high.webp';
 const cacheDir=await folder();let calls=0;
 const cache=createImageCache({cacheDir,resolveFallback:async input=>input===original?backup:undefined,fetchImpl:async input=>{calls++;return input===original?new Response('',{status:302,headers:{location:'https://asia.pokemon-card.com/'}}):picture();}});
 assert.deepEqual((await cache.get(original)).buffer,bytes);assert.equal(calls,2);
 const restarted=createImageCache({cacheDir,fetchImpl:async()=>{throw Error('offline')}});
 assert.deepEqual((await restarted.get(original)).buffer,bytes);
});

test('fallback cannot bypass image validation and retains original errors when unavailable',async()=>{
 for(const backup of [undefined,'https://evil.test/a.png']){
  let calls=0;const cache=createImageCache({cacheDir:await folder(),retryDelayMs:0,resolveFallback:async()=>backup,fetchImpl:async()=>{calls++;return new Response('',{status:503});}});
  await assert.rejects(cache.get(url),error=>error.status===502&&error.message.includes('503'));assert.equal(calls,2);
 }
});

test('verified artwork fallback reuses its saved local image before contacting the backup host',async()=>{
 const cacheDir=await folder(),original='https://asia.pokemon-card.com/tw/card-img/tw00011181.png';
 await createImageCache({cacheDir,fetchImpl:async()=>picture()}).get(url);const contacted=[];
 const cache=createImageCache({cacheDir,retryDelayMs:0,resolveFallback:async()=>url,fetchImpl:async input=>{contacted.push(input);return new Response('',{status:404});}});
 assert.deepEqual((await cache.get(original)).buffer,bytes);assert.deepEqual(contacted,[original]);
});

test('a corrupt local file is re-downloaded and repaired rather than served forever',async()=>{
 const cacheDir=await folder();await createImageCache({cacheDir,fetchImpl:async()=>picture()}).get(url);
 await writeFile(path.join(cacheDir,keyOf(url)+'.bin'),'broken');let calls=0;
 const cache=createImageCache({cacheDir,fetchImpl:async()=>{calls++;return picture();}});
 assert.deepEqual((await cache.get(url)).buffer,bytes);assert.equal(calls,1);
 assert.deepEqual((await createImageCache({cacheDir,fetchImpl:async()=>{throw Error('offline');}}).get(url)).buffer,bytes);
 assert.equal((await readdir(cacheDir)).some(f=>f.endsWith('.tmp')),false);
});

test('HTTP identifies local disk hits and never browser-caches degraded images or errors',async t=>{
 const cacheDir=await folder();await createImageCache({cacheDir,fetchImpl:async()=>picture()}).get(url);
 const images=createImageCache({cacheDir,retryDelayMs:0,fetchImpl:async()=>new Response('',{status:503})});
 const server=createApp({images}).listen(0);t.after(()=>server.close());await new Promise(r=>server.once('listening',r));const base=`http://localhost:${server.address().port}/api/image?url=`;
 const hit=await fetch(base+encodeURIComponent(url));assert.equal(hit.headers.get('x-image-cache'),'disk');assert.equal(hit.status,200);await hit.arrayBuffer();
 const degraded=await fetch(base+encodeURIComponent(url.replace('/low.webp','/high.webp')));assert.equal(degraded.status,200);assert.equal(degraded.headers.get('x-image-cache'),'local-fallback');assert.equal(degraded.headers.get('cache-control'),'no-store');await degraded.arrayBuffer();
 const missing=await fetch(base+encodeURIComponent(url.replace('/001/','/unavailable/')));assert.equal(missing.status,502);assert.equal(missing.headers.get('cache-control'),'no-store');await missing.arrayBuffer();
});
