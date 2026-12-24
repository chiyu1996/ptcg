import { createHash } from 'node:crypto';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile, stat, readdir, unlink, rename } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { artKey, hasImageSignature } from './bundled-art.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const TYPES=new Set(['image/png','image/webp','image/jpeg']);
const fail=(message,status=502)=>Object.assign(new Error(message),{status});

export function validateImageUrl(input){
 if(typeof input!=='string'||input.length>2048)throw fail('圖片網址無效。',400);
 if(/\\|%(?:2f|5c)/i.test(input)||/(?:^|\/)(?:\.|%2e){1,2}(?:\/|$)/i.test(input))throw fail('圖片路徑無效。',400);
 let url;try{url=new URL(input);}catch{throw fail('圖片網址無效。',400);}
 let safeProductFilename=false;
 if(url.hostname==='asia.pokemon-card.com'&&url.pathname.startsWith('/tw/card-img/products/')){
  try{const filename=decodeURIComponent(url.pathname.slice('/tw/card-img/products/'.length));safeProductFilename=/^[A-Za-z0-9][A-Za-z0-9_.() -]*\.(?:png|webp|jpe?g)$/i.test(filename)&&!filename.includes('..');}catch{}
 }
 if(url.protocol!=='https:'||url.port||url.username||url.password||url.hash||url.search||(!/^\/[A-Za-z0-9_./-]+$/.test(url.pathname)&&!safeProductFilename))throw fail('圖片網址不在允許來源。',400);
 const imageFile=/\.(png|webp|jpe?g)$/i.test(url.pathname);
 const allowed=imageFile&&(
  url.hostname==='assets.tcgdex.net'&&/^\/(ja|zh-tw)\/[A-Za-z0-9_./-]+$/.test(url.pathname)||
  url.hostname==='asia.pokemon-card.com'&&url.pathname.startsWith('/tw/card-img/')||
  url.hostname==='www.pokemon-card.com'&&(url.pathname.startsWith('/assets/images/card_images/')||url.pathname==='/ex/sv8a/assets/images/hero-pack.png')
 );
 if(!allowed)throw fail('圖片網址不在允許來源。',400);return url.href;
}

export function createImageCache({fetchImpl=globalThis.fetch,resolveFallback,bundled,cacheDir=path.join(ROOT,'.cache/images'),ttlMs=Infinity,timeoutMs=15000,maxBytes=8*1024*1024,maxDiskBytes=Infinity,maxEntries=Infinity,concurrency=6,maxQueue=96,retryDelayMs=250,onWarning=message=>console.warn(message)}={}){
 const limit=Math.max(1,Math.min(6,concurrency));let active=0;const waiting=[];const inflight=new Map();let pruning;
 const keyOf=url=>createHash('sha256').update(url).digest('hex');
 async function acquire(){if(active<limit){active++;return;}if(waiting.length>=maxQueue)throw fail('圖片載入繁忙，請稍後重試。',503);await new Promise(resolve=>waiting.push(resolve));}
 function release(){const next=waiting.shift();if(next)next();else active--;}
 async function fromDisk(key){
  try{
   const meta=JSON.parse(await readFile(path.join(cacheDir,key+'.json'),'utf8'));
   if(!TYPES.has(meta.contentType)||!Number.isFinite(meta.storedAt)||Date.now()-meta.storedAt>=ttlMs||meta.bytes>maxBytes||!Number.isInteger(meta.bytes)||meta.bytes<=0)return;
   const file=path.join(cacheDir,key+'.bin');const info=await stat(file);if(info.size!==meta.bytes||info.size>maxBytes)return;
   const buffer=await readFile(file);
   if(!hasImageSignature(buffer,meta.contentType)||(meta.checksum&&artKey(buffer)!==meta.checksum))return;
   return {buffer,contentType:meta.contentType,cacheStatus:'disk'};
  }catch{return;}
 }
 async function prune(){
  if(pruning)return pruning;
  pruning=(async()=>{
   const files=await readdir(cacheDir);const entries=[];
   for(const name of files){if(!/^[a-f0-9]{64}\.json$/.test(name))continue;try{const meta=JSON.parse(await readFile(path.join(cacheDir,name),'utf8'));entries.push({key:name.slice(0,-5),bytes:Number(meta.bytes)||0,time:Number(meta.storedAt)||0});}catch{}}
   entries.sort((a,b)=>a.time-b.time);let bytes=entries.reduce((sum,entry)=>sum+entry.bytes,0),count=entries.length;
   for(const entry of entries){if(bytes<=maxDiskBytes&&count<=maxEntries&&Date.now()-entry.time<ttlMs)break;await Promise.allSettled([unlink(path.join(cacheDir,entry.key+'.json')),unlink(path.join(cacheDir,entry.key+'.bin'))]);bytes-=entry.bytes;count--;}
  })();try{await pruning;}finally{pruning=undefined;}
 }
 async function download(input){
  const signal=AbortSignal.timeout(timeoutMs);let url=input,retryable=false,missingSize=false;
  try{
   for(let redirect=0;redirect<=3;redirect++){
    retryable=true;
    const response=await fetchImpl(url,{signal,redirect:'manual',headers:{Accept:'image/webp,image/png,image/jpeg'}});retryable=false;
    if([301,302,303,307,308].includes(response.status)){
     await response.body?.cancel();const location=response.headers.get('location');if(!location||redirect===3)throw Error('圖片轉址次數過多。');
     try{url=validateImageUrl(new URL(location,url).href);}catch{throw Error('圖片轉址來源不被允許。');}continue;
    }
    if(!response.ok){retryable=[408,429,500,502,503,504].includes(response.status);missingSize=[404,410].includes(response.status);await response.body?.cancel();throw Error(`HTTP ${response.status}`);}
    const contentType=(response.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
    if(!TYPES.has(contentType)){await response.body?.cancel();throw Error('來源未回傳有效圖片。');}
    const declared=Number(response.headers.get('content-length'));if(declared>maxBytes){await response.body?.cancel();throw Error('圖片超出大小上限。');}
    if(!response.body)throw Error('來源未回傳圖片內容。');
    const reader=response.body.getReader(),chunks=[];let size=0;
    try{while(true){retryable=true;const {done,value}=await reader.read();retryable=false;if(done)break;size+=value.byteLength;if(size>maxBytes){await reader.cancel();throw Error('圖片超出大小上限。');}chunks.push(Buffer.from(value));}}
    finally{reader.releaseLock();}
    const buffer=Buffer.concat(chunks,size);
    if(!hasImageSignature(buffer,contentType))throw Error('来源返回的图片数据不完整。');
    return {buffer,contentType};
   }
   throw Error('圖片轉址失敗。');
  }catch(error){throw Object.assign(fail(`图片来源暂时无法载入：${error.message}`),{retryable,missingSize});}
 }
 async function downloadWithRetry(url){
  try{return await download(url);}catch(error){
   if(!error.retryable)throw error;
   if(retryDelayMs>0)await new Promise(resolve=>setTimeout(resolve,retryDelayMs));
   return download(url);
  }
 }
 async function persist(key,result){
  const temporary=path.join(cacheDir,`${key}.${randomUUID()}.tmp`);
  try{
   await mkdir(cacheDir,{recursive:true});
   // Never publish half a download. Old .bin/.json records remain compatible.
   await writeFile(temporary,result.buffer);await rename(temporary,path.join(cacheDir,key+'.bin'));
   await writeFile(temporary,JSON.stringify({storedAt:Date.now(),bytes:result.buffer.length,contentType:result.contentType,checksum:artKey(result.buffer)}));await rename(temporary,path.join(cacheDir,key+'.json'));
   if(Number.isFinite(ttlMs)||Number.isFinite(maxDiskBytes)||Number.isFinite(maxEntries))await prune();
  }catch(error){onWarning(`卡图已加载，但无法保存本地副本：${error.code||error.message}`);}
  finally{await unlink(temporary).catch(()=>{});}
 }
 async function get(input,{resolution}={}){
  const variant=resolution==='high'?'#high':'',cacheKey=(source,includeVariant=true)=>keyOf(source+(includeVariant?variant:''));
  const url=validateImageUrl(input),key=cacheKey(url);if(inflight.has(key))return inflight.get(key);
  const pending=(async()=>{
   const local=async source=>await fromDisk(cacheKey(source))||await bundled?.(source+variant);
   const thumbnail=async source=>variant&&(await fromDisk(cacheKey(source,false))||await bundled?.(source));
   const stored=await local(url);if(stored)return stored;
   const isTcgArtwork=/^https:\/\/assets\.tcgdex\.net\/(ja|zh-tw)\/.+\/(low|high)\.webp$/.test(url);
   // A saved high image can serve its thumbnail without another upstream fetch.
   if(isTcgArtwork&&url.endsWith('/low.webp')){
    const high=await local(url.replace(/\/low\.webp$/,'/high.webp'));if(high)return {...high,cacheStatus:'local-fallback'};
   }
   await acquire();try{
    let result;
    try{result=await downloadWithRetry(url);}catch(originalError){
     if(variant){const saved=await thumbnail(url);if(saved)return {...saved,cacheStatus:'local-fallback',degraded:true};}
     if(isTcgArtwork){
      const wantsHigh=url.endsWith('/high.webp');
      const other=wantsHigh?url.replace(/\/high\.webp$/,'/low.webp'):url.replace(/\/low\.webp$/,'/high.webp');
      const saved=await local(other);
      if(saved)return {...saved,cacheStatus:'local-fallback',degraded:wantsHigh};
      if(originalError.missingSize){
       try{const alternate=await downloadWithRetry(other);await persist(keyOf(other),alternate);return {...alternate,cacheStatus:'alternate-size',degraded:wantsHigh};}catch{/* Keep the original failure if no equivalent image is available. */}
      }
     }
     try{const backup=await resolveFallback?.(url);if(!backup||backup===url)throw originalError;const backupUrl=validateImageUrl(backup);result=await local(backupUrl)||await downloadWithRetry(backupUrl);}catch{throw originalError;}
    }
    await persist(key,result);return {...result,cacheStatus:result.cacheStatus||'download'};
   }finally{release();}
  })();inflight.set(key,pending);try{return await pending;}finally{inflight.delete(key);}
 }
 return {get};
}
