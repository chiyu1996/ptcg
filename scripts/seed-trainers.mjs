import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspectTrainerPng, trainerCandidates } from './trainer-assets.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const folder=path.join(root,'public/trainers'),manifestFile=path.join(root,'src/data/trainer-sprites.json');
const source='https://play.pokemonshowdown.com/sprites/trainers/',target=400;
const refresh=process.argv.includes('--refresh');
await mkdir(folder,{recursive:true});
const index=await fetch(source,{signal:AbortSignal.timeout(20000)});
if(!index.ok)throw Error(`Trainer index HTTP ${index.status}`);
const candidates=trainerCandidates(await index.text()),sprites=[],seen=new Set();let bytesTotal=0,skipped=0;
async function load(id){
  const file=path.join(folder,`${id}.png`);
  if(!refresh){try{const bytes=await readFile(file);return {id,bytes,info:inspectTrainerPng(bytes)}}catch{ /* Retry a missing or invalid local file. */ }}
  for(let attempt=0;attempt<2;attempt++){
    try{
      const response=await fetch(`${source}${id}.png`,{signal:AbortSignal.timeout(15000)});
      if(!response.ok||!response.headers.get('content-type')?.startsWith('image/png'))throw Error(`HTTP ${response.status}`);
      const bytes=Buffer.from(await response.arrayBuffer()),info=inspectTrainerPng(bytes);
      return {id,bytes,info};
    }catch(error){if(attempt)console.warn(`Skip ${id}: ${error.message}`)}
  }
}
for(let start=0;start<candidates.length&&sprites.length<target;){
  const batch=candidates.slice(start,start+Math.min(6,target-sprites.length));start+=batch.length;
  const results=await Promise.all(batch.map(load));
  for(const result of results){
    if(!result||seen.has(result.info.visualHash)){skipped++;continue}
    seen.add(result.info.visualHash);bytesTotal+=result.bytes.length;
    await writeFile(path.join(folder,`${result.id}.png`),result.bytes);
    sprites.push({id:result.id,...result.info});
  }
  if(sprites.length&&sprites.length%50<6)console.log(`Verified ${sprites.length}/${target}`);
}
if(sprites.length!==target)throw Error(`Only ${sprites.length}/${target} distinct valid trainer sprites; previous manifest kept.`);
await writeFile(manifestFile,JSON.stringify({version:1,source,count:sprites.length,sprites},null,2)+'\n');
await writeFile(path.join(folder,'SOURCES.md'),`# 训练家像素素材\n\n本地保存 ${sprites.length} 张经过 PNG、透明边界及可见像素去重验证的训练家图片，总计 ${bytesTotal} 字节。\n\n来源：[Pokémon Showdown 训练家目录](${source})，同 poke 项目采用的图源。目录包含游戏人物及社区像素重绘，图片身份沿用来源文件名；不代表全部由本项目原创。Pokémon 角色与商标属于各权利人，社区重绘的权利归对应作者。\n\n逐文件来源为目录地址加 \`<id>.png\`；尺寸、裁切边界、文件 SHA-256 和可见像素哈希记录在 \`src/data/trainer-sprites.json\`。未将重复像素、换文件名或代际后缀算作新增素材。\n\n运行 \`node scripts/seed-trainers.mjs\` 补齐并验证本地资源；加 \`--refresh\` 重新下载。并发最多 6 个请求，最多重试一次；只有完整取得 ${target} 张后才更新清单。正常游玩只访问本地图片，不请求外部图源。\n`);
console.log(JSON.stringify({count:sprites.length,bytes:bytesTotal,skipped,source}));
