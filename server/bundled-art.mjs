import { createHash } from 'node:crypto';
import { open, readFile, stat } from 'node:fs/promises';
import path from 'node:path';

export const artKey = url => createHash('sha256').update(url).digest('hex');

export function hasImageSignature(bytes, type) {
  if(type === 'image/webp') return bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP' && bytes.readUInt32LE(4) + 8 === bytes.length;
  if(type === 'image/jpeg') return bytes.length >= 4 && bytes[0] === 255 && bytes[1] === 216 && bytes.at(-2) === 255 && bytes.at(-1) === 217;
  if(type === 'image/png') return bytes.length >= 32 && bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a','hex')) && bytes.toString('ascii',-8 + bytes.length,-4 + bytes.length) === 'IEND';
  return false;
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
    if(!/^[A-Za-z0-9_-]+$/.test(set) || !Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(length) || length < 1 || length > 8*1024*1024) return;
    let file;
    try {
      file = await open(path.join(directory, set + '.bin'), 'r');
      const buffer = Buffer.alloc(length);
      let received = 0;
      while(received < length) {
        const { bytesRead } = await file.read(buffer, received, length - received, offset + received);
        if(!bytesRead) return;
        received += bytesRead;
      }
      if(hasImageSignature(buffer, type) && artKey(buffer) === checksum) return {buffer, contentType: type, cacheStatus: 'bundled'};
    } catch { /* Older builds and incomplete installations can still use upstream. */ }
    finally { await file?.close(); }
  };
}
