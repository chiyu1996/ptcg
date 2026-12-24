const {createHash,randomUUID}=require('node:crypto');
const {mkdir,open,readFile,readdir,rename,rm,stat,unlink,writeFile}=require('node:fs/promises');
const path=require('node:path');

const DEFAULT_ASSET_ORIGIN='https://assets.tcgdex.net';
const MAX_IMAGE_BYTES=8*1024*1024,MAX_PACK_BYTES=64*1024*1024;
const safeId=/^[A-Za-z0-9_-]{1,64}$/,digest=/^[a-f0-9]{64}$/;
const keyOf=value=>createHash('sha256').update(value).digest('hex');
const isWebp=bytes=>bytes.length>=12&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP'&&bytes.readUInt32LE(4)+8===bytes.length;
const GAME_PACKS=[['SV8a','太晶庆典 ex'],['S12a','VSTAR 宇宙'],['S8b','VMAX 巅峰'],['SV2a','宝可梦 151'],['S6a','伊布英雄'],['SM11b','梦之联盟'],['SM12a','TAG TEAM GX 全明星']];
const PACK_NAMES=Object.fromEntries(GAME_PACKS),PACK_ORDER=new Map(GAME_PACKS.map(([id],index)=>[id,index]));

function assetOrigin(input){
  const origin=new URL(input);
  if(origin.protocol!=='https:'&&!(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname)))throw Error('TCGdex 图片地址不安全。');
  if(origin.username||origin.password||origin.search||origin.hash)throw Error('TCGdex 图片地址不安全。');
  return origin;
}

function highTcgdexUrl(input){
  try{
    const url=new URL(input);if(url.protocol!=='https:'||url.hostname!=='assets.tcgdex.net'||url.search||url.hash||url.username||url.password)return;
    const high=url.href.replace(/\/(?:low|high)\.webp$/i,'/high.webp');
    if(!/\/high\.webp$/i.test(high))return;
    return high;
  }catch{return;}
}

function createExtensionManager({directory,dataDir,artIndexPath,fetchImpl=globalThis.fetch,assetOriginUrl=DEFAULT_ASSET_ORIGIN,concurrency=6,timeoutMs=30000,onChange=()=>{}}={}){
  if(typeof fetchImpl!=='function')throw Error('扩展包下载器不可用。');
  const remoteOrigin=assetOrigin(assetOriginUrl),packsDir=path.join(directory,'packs'),installedDir=path.join(directory,'installed'),tmpDir=path.join(directory,'tmp');
  let catalog,catalogLoadedAt=0,loadingCatalog,activeImages=0;
  const installing=new Set(),waitingImages=[],activeDownloads=new Map();

  function releaseImageSlot(){
    const next=waitingImages.shift();if(next)next();else activeImages--;
  }
  async function withImageSlot(task){
    if(activeImages>=concurrency)await new Promise(resolve=>waitingImages.push(resolve));else activeImages++;
    try{return await task();}finally{releaseImageSlot();}
  }

  function fetchUrl(source){
    const original=new URL(source);if(original.origin!==DEFAULT_ASSET_ORIGIN||original.protocol!=='https:')throw Error('扩展包只从 TCGdex 下载卡图。');
    return new URL(original.pathname,remoteOrigin).href;
  }

  async function readCatalog(refresh=false){
    if(!refresh&&catalog&&Date.now()-catalogLoadedAt<10*60*1000)return catalog;
    if(loadingCatalog)return loadingCatalog;
    loadingCatalog=(async()=>{
      if(!dataDir||!artIndexPath)throw Error('缺少本地卡牌目录，无法建立扩展包列表。');
      const [names,index]=await Promise.all([readdir(dataDir),readFile(artIndexPath,'utf8').then(JSON.parse)]),packs=[];
      for(const name of names.filter(name=>/^ja-[A-Za-z0-9_-]+\.json$/.test(name)).sort()){
        let record;try{record=JSON.parse(await readFile(path.join(dataDir,name),'utf8'));}catch{continue;}
        const set=record.set??record.value?.set,cards=record.cards??record.value?.cards??[];if(!set?.id||!safeId.test(set.id)||!PACK_NAMES[set.id]||!Array.isArray(cards))continue;
        const images=cards.map(card=>highTcgdexUrl(card.image)).filter(Boolean);if(!images.length)continue;
        const id=set.id+'-hd',entries=images.map(url=>index[keyOf(url)]);
        if(entries.some(entry=>!Array.isArray(entry)))continue;
        const bytes=entries.reduce((sum,entry)=>sum+entry[2],0);if(!Number.isSafeInteger(bytes)||bytes<1||bytes>MAX_PACK_BYTES)continue;
        packs.push({id,setId:set.id,title:PACK_NAMES[set.id],bytes,urls:images,source:keyOf(images.join('\n'))});
      }
      packs.sort((a,b)=>PACK_ORDER.get(a.setId)-PACK_ORDER.get(b.setId));
      if(!packs.length)throw Error('当前卡牌目录中没有可从 TCGdex 下载的高清系列。');
      catalog=packs;catalogLoadedAt=Date.now();return packs;
    })();
    try{return await loadingCatalog;}finally{loadingCatalog=undefined;}
  }

  async function scanInstalled(){
    const records=new Map();let names=[];try{names=(await readdir(installedDir)).filter(name=>/^[A-Za-z0-9_-]+\.json$/.test(name));}catch{}
    for(const name of names){try{
      const raw=JSON.parse(await readFile(path.join(installedDir,name),'utf8'));
      if(raw.schema!==1||!safeId.test(raw.id)||name!==raw.id+'.json'||raw.archive!==raw.id+'.ptcg-art'||!Number.isSafeInteger(raw.bytes)||raw.bytes<1||raw.bytes>MAX_PACK_BYTES||!digest.test(raw.sha256)||!raw.entries||typeof raw.entries!=='object')continue;
      const archive=path.join(packsDir,raw.archive),info=await stat(archive);if(!info.isFile()||info.size!==raw.bytes)continue;
      const ranges=[];let valid=true;
      for(const [key,entry] of Object.entries(raw.entries)){if(!digest.test(key)||!Array.isArray(entry)||entry.length!==5||entry[0]!==raw.id||!Number.isSafeInteger(entry[1])||entry[1]<0||!Number.isSafeInteger(entry[2])||entry[2]<1||entry[2]>MAX_IMAGE_BYTES||entry[3]!=='image/webp'||!digest.test(entry[4])){valid=false;break;}ranges.push([entry[1],entry[2]]);}
      if(!valid)continue;ranges.sort((a,b)=>a[0]-b[0]);let cursor=0;for(const [offset,length] of ranges){if(offset!==cursor){valid=false;break;}cursor+=length;}if(!valid||cursor!==raw.bytes)continue;
      records.set(raw.id,{...raw,archive:undefined});
    }catch{}}
    return records;
  }

  function summarize(available,installed,error){
    const seen=new Set(),packs=[];
    for(const pack of available??[]){seen.add(pack.id);const current=installed.get(pack.id),same=current?.source===pack.source,legacy=current&&!current.source;
      packs.push({id:pack.id,setId:pack.setId,title:pack.title,bytes:pack.bytes,installed:!!current&&(same||legacy),updateAvailable:!!current&&!same&&!legacy});
    }
    for(const pack of installed.values())if(!seen.has(pack.id))packs.push({id:pack.id,setId:pack.setId??pack.id,title:pack.title??pack.id,bytes:pack.bytes,installed:true,updateAvailable:false});
    return {available:!!available,packs,downloads:[...activeDownloads.values()],...(error?{error}:{})};
  }

  async function getState({refresh=false}={}){
    const installed=await scanInstalled();
    try{return summarize(await readCatalog(refresh),installed);}
    catch(error){return summarize(catalog,installed,error.message||'无法读取扩展包目录。');}
  }

  async function fetchImageRequest(url,id){
    let lastError;
    for(let attempt=0;attempt<3;attempt++){
      let response;
      try{response=await fetchImpl(fetchUrl(url),{redirect:'manual',signal:AbortSignal.timeout(timeoutMs),headers:{Accept:'image/webp'}});}
      catch(error){lastError=error;if(attempt<2){await new Promise(resolve=>setTimeout(resolve,250*(attempt+1)));continue;}break;}
      if([429,500,502,503,504].includes(response.status)&&attempt<2){await response.body?.cancel();await new Promise(resolve=>setTimeout(resolve,250*(attempt+1)));continue;}
      if(response.status>=300&&response.status<400){await response.body?.cancel();throw Error('TCGdex 图片下载发生了不受信任的跳转。');}
      if(response.status!==200)throw Error('TCGdex 暂时无法提供 '+id+' 的高清卡图（HTTP '+response.status+'）。');
      if((response.headers.get('content-type')??'').split(';')[0].trim().toLowerCase()!=='image/webp')throw Error('TCGdex 返回了无效的 '+id+' 卡图。');
      const declared=response.headers.get('content-length');if(declared!==null&&Number(declared)>MAX_IMAGE_BYTES)throw Error('TCGdex 的 '+id+' 卡图超出大小限制。');
      if(!response.body)throw Error('TCGdex 没有返回 '+id+' 卡图内容。');
      const reader=response.body.getReader(),chunks=[];let size=0;try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_IMAGE_BYTES){await reader.cancel();throw Error('TCGdex 的 '+id+' 卡图超出大小限制。');}chunks.push(Buffer.from(value));}}finally{reader.releaseLock();}
      const bytes=Buffer.concat(chunks,size);if(!isWebp(bytes))throw Error('TCGdex 的 '+id+' 卡图校验失败。');return bytes;
    }
    throw Error('无法连接 TCGdex 下载 '+id+' 高清卡图'+(lastError?.message?'：'+lastError.message:''));
  }

  async function fetchImage(url,id){
    return withImageSlot(()=>fetchImageRequest(url,id));
  }

  async function download(pack,onProgress){
    const results=new Array(pack.urls.length);let cursor=0,completed=0,failed;
    const workers=Array.from({length:Math.min(Math.max(1,concurrency),pack.urls.length)},async()=>{
      while(!failed){const position=cursor++;if(position>=pack.urls.length)return;try{results[position]=await fetchImage(pack.urls[position],pack.id);completed++;onProgress?.({id:pack.id,completed,total:pack.urls.length});}catch(error){failed=error;return;}}
    });
    await Promise.all(workers);if(failed)throw failed;
    const chunks=[],entries={};let offset=0;const archiveHash=createHash('sha256');
    for(let i=0;i<results.length;i++){const bytes=results[i],checksum=keyOf(bytes);entries[keyOf(pack.urls[i])]=[pack.id,offset,bytes.length,'image/webp',checksum];chunks.push(bytes);archiveHash.update(bytes);offset+=bytes.length;}
    if(!Number.isSafeInteger(offset)||offset<1||offset>MAX_PACK_BYTES)throw Error('下载后的扩展包超出大小限制。');
    const temporary=path.join(tmpDir,pack.id+'-'+randomUUID()+'.part');let file;
    try{
      await Promise.all([mkdir(packsDir,{recursive:true}),mkdir(installedDir,{recursive:true}),mkdir(tmpDir,{recursive:true})]);
      file=await open(temporary,'wx');let position=0;for(const bytes of chunks){let written=0;while(written<bytes.length){const result=await file.write(bytes,written,bytes.length-written,position+written);if(!result.bytesWritten)throw Error('无法写入扩展包。');written+=result.bytesWritten;}position+=bytes.length;}await file.close();file=undefined;
      const archive=path.join(packsDir,pack.id+'.ptcg-art'),record=path.join(installedDir,pack.id+'.json'),temporaryRecord=record+'.tmp';
      await rm(archive,{force:true});await rename(temporary,archive);
      await writeFile(temporaryRecord,JSON.stringify({schema:1,id:pack.id,setId:pack.setId,title:pack.title,source:pack.source,bytes:offset,sha256:archiveHash.digest('hex'),archive:path.basename(archive),entries}));
      await rm(record,{force:true});await rename(temporaryRecord,record);onProgress?.({id:pack.id,completed:pack.urls.length,total:pack.urls.length});onChange();
    }finally{await file?.close().catch(()=>{});await unlink(temporary).catch(()=>{});}
  }

  async function install(id,onProgress){
    if(!safeId.test(String(id)))throw Error('扩展包编号无效。');
    if(installing.has(id))throw Error('此扩展包正在下载。');installing.add(id);
    let pack;
    try{
      const available=await readCatalog();pack=available.find(item=>item.id===id);if(!pack)throw Error('当前卡牌目录中找不到此 TCGdex 扩展包。');
      const installed=(await scanInstalled()).get(id);if(installed?.source===pack.source)return summarize(available,await scanInstalled());
      const initial={id,completed:0,total:pack.urls.length};activeDownloads.set(id,initial);onProgress?.(initial);
      await download(pack,progress=>{activeDownloads.set(id,progress);onProgress?.(progress);});return summarize(available,await scanInstalled());
    }finally{activeDownloads.delete(id);installing.delete(id);}
  }

  async function remove(id){
    if(!safeId.test(String(id)))throw Error('扩展包编号无效。');
    await rm(path.join(installedDir,id+'.json'),{force:true});await rm(path.join(packsDir,id+'.ptcg-art'),{force:true});onChange();return getState();
  }

  return {getState,install,remove};
}

module.exports={DEFAULT_ASSET_ORIGIN,PACK_NAMES,createExtensionManager};
