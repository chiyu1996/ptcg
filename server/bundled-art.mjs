import { createHash } from 'node:crypto';
import { open, readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';

export const artKey = url => createHash('sha256').update(url).digest('hex');

export function hasImageSignature(bytes, type) {
  if(type === 'image/webp') return bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP' && bytes.readUInt32LE(4) + 8 === bytes.length;
  if(type === 'image/jpeg') return bytes.length >= 4 && bytes[0] === 255 && bytes[1] === 216 && bytes.at(-2) === 255 && bytes.at(-1) === 217;
  if(type === 'image/png') return bytes.length >= 32 && bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a','hex')) && bytes.toString('ascii',-8 + bytes.length,-4 + bytes.length) === 'IEND';
  return false;
}

export async function readArchiveImage(file, entry, cacheStatus) {
  if(!Array.isArray(entry))return;
  const [set, offset, length, type, checksum] = entry;
  if(!/^[A-Za-z0-9_-]+$/.test(set)||!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(length)||length<1||length>8*1024*1024)return;
  let handle;
  try{
    handle=await open(file,'r');const buffer=Buffer.alloc(length);let received=0;
    while(received<length){const {bytesRead}=await handle.read(buffer,received,length-received,offset+received);if(!bytesRead)return;received+=bytesRead;}
    if(hasImageSignature(buffer,type)&&artKey(buffer)===checksum)return {buffer,contentType:type,cacheStatus};
  }catch{ /* Missing or partial archives fall through to the regular cache. */ }
  finally{await handle?.close();}
}

// Each entry identifies a single exact source URL and byte range in a read-only set archive.
export function createBundledArt(directory) {
  const manifest=path.join(directory,'index.json');
  let index={},lastCheck=0,mtime=-1,loading;
  return async function bundled(url) {
    if(Date.now()-lastCheck>=15000&&!loading) {
      lastCheck=Date.now();
      loading=stat(manifest).then(async info=>{
        if(info.mtimeMs===mtime)return;
        index=JSON.parse(await readFile(manifest,'utf8'));mtime=info.mtimeMs;
      }).catch(()=>{}).finally(()=>{loading=undefined});
    }
    if(loading)await loading;
    const entry = index[artKey(url)];
    if(!Array.isArray(entry)) return;
    const [set, offset, length, type, checksum] = entry;
    return readArchiveImage(path.join(directory,set+'.bin'),entry,'bundled');
  };
}

// Downloaded extensions live in the player's data directory. Each installed
// record contains its own exact URL-to-byte-range index and archive checksum.
export function createInstalledArt(directory) {
  let index=new Map(),lastCheck=0,loading;
  async function load() {
    if(Date.now()-lastCheck<1000&&!loading)return;
    if(loading)return loading;
    loading=(async()=>{
      const next=new Map(),folder=path.join(directory,'installed');let names=[];
      try{names=(await readdir(folder)).filter(name=>/^[A-Za-z0-9_-]+\.json$/.test(name));}catch{}
      for(const name of names){
        try{
          const record=JSON.parse(await readFile(path.join(folder,name),'utf8'));
          if(record.schema!==1||!/^[A-Za-z0-9_-]{1,64}$/.test(record.id)||name!==record.id+'.json'||record.archive!==record.id+'.ptcg-art'||!record.entries||typeof record.entries!=='object')continue;
          for(const [key,raw] of Object.entries(record.entries)){
            if(!/^[a-f0-9]{64}$/.test(key)||!Array.isArray(raw)||raw[0]!==record.id)continue;
            const [,offset,length,type,checksum]=raw;
            if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(length)||length<1||length>8*1024*1024||!['image/webp','image/jpeg','image/png'].includes(type)||!/^[a-f0-9]{64}$/.test(checksum))continue;
            next.set(key,{file:path.join(directory,'packs',record.archive),entry:raw});
          }
        }catch{}
      }
      index=next;lastCheck=Date.now();
    })().finally(()=>{loading=undefined;});
    return loading;
  }
  async function installed(url){await load();const hit=index.get(artKey(url));return hit&&readArchiveImage(hit.file,hit.entry,'extension');}
  installed.invalidate=()=>{lastCheck=0;};
  return installed;
}
