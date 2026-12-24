import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {artKey,createInstalledArt} from '../../../server/bundled-art.mjs';

const url='https://assets.tcgdex.net/ja/S/SV8a/001/high.webp',bytes=Buffer.from('524946460400000057454250','hex'),checksum=createHash('sha256').update(bytes).digest('hex'),id='SV8a-hd';

test('installed card art extensions resolve verified byte ranges and invalid entries fall through',async t=>{
 const directory=await mkdtemp(path.join(tmpdir(),'ptcg-installed-art-'));t.after(()=>rm(directory,{recursive:true,force:true}));
 await mkdir(path.join(directory,'packs'),{recursive:true});await mkdir(path.join(directory,'installed'),{recursive:true});
 await writeFile(path.join(directory,'packs',id+'.ptcg-art'),bytes);
 const entries={[artKey(url+'#high')]:[id,0,bytes.length,'image/webp',checksum],['f'.repeat(64)]:[id,0,bytes.length,'image/webp','0'.repeat(64)]};
 await writeFile(path.join(directory,'installed',id+'.json'),JSON.stringify({schema:1,id,archive:id+'.ptcg-art',entries}));
 const installed=createInstalledArt(directory);
 const image=await installed(url+'#high');assert.deepEqual(image.buffer,bytes);assert.equal(image.contentType,'image/webp');assert.equal(image.cacheStatus,'extension');
 await writeFile(path.join(directory,'packs',id+'.ptcg-art'),Buffer.from('52494646050000005745425000','hex'));
 assert.equal(await installed(url+'#high'),undefined);
});
