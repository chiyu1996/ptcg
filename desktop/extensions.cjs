const {createHash,randomUUID}=require('node:crypto');
const {mkdir,open,readFile,readdir,rename,rm,stat,unlink,writeFile}=require('node:fs/promises');
const path=require('node:path');

const DEFAULT_BASE_URL='https://chiyu1996.github.io/ptcg/extensions/';
const MAX_CATALOG_BYTES=4*1024*1024,MAX_PACK_BYTES=64*1024*1024;
const safeId=/^[A-Za-z0-9_-]{1,64}$/,digest=/^[a-f0-9]{64}$/;

function extensionRoot(input){
  const root=new URL(input.endsWith('/')?input:input+'/');
  if(root.protocol!=='https:'&&!(root.protocol==='http:'&&['127.0.0.1','localhost'].includes(root.hostname)))throw Error('扩展包下载地址不安全。');
  if(root.username||root.password)throw Error('扩展包下载地址不安全。');
  return root;
}

function packUrl(root,relative){
  const target=new URL(relative,root);
  if(target.origin!==root.origin||!target.pathname.startsWith(root.pathname)||target.search||target.hash)throw Error('扩展包文件路径无效。');
  return target;
}

function normalizeCatalog(value){
  if(!value||value.schema!==1||!Array.isArray(value.packs))throw Error('扩展包目录格式无效。');
  if(value.packs.length>64)throw Error('扩展包目录项目过多。');
  const ids=new Set();
  return {schema:1,packs:value.packs.map(raw=>{
    if(!raw||!safeId.test(raw.id)||ids.has(raw.id)||!safeId.test(raw.setId)||typeof raw.title!=='string'||!raw.title.trim()||raw.title.length>80||!Number.isSafeInteger(raw.bytes)||raw.bytes<1||raw.bytes>MAX_PACK_BYTES||!digest.test(raw.sha256)||raw.file!==`packs/${raw.id}.ptcg-art`||!raw.entries||typeof raw.entries!=='object'||Array.isArray(raw.entries))throw Error('扩展包目录项目无效。');
    ids.add(raw.id);const entries={},ranges=[];
    for(const [key,entry] of Object.entries(raw.entries)){
      if(!digest.test(key)||!Array.isArray(entry)||entry.length!==5||entry[0]!==raw.id)throw Error('扩展包图片索引无效。');
      const [,offset,length,type,checksum]=entry;
      if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(length)||length<1||length>8*1024*1024||!['image/webp','image/jpeg','image/png'].includes(type)||!digest.test(checksum))throw Error('扩展包图片索引无效。');
      entries[key]=entry;ranges.push([offset,length]);
    }
    ranges.sort((a,b)=>a[0]-b[0]);let cursor=0;
    for(const [offset,length] of ranges){if(offset!==cursor)throw Error('扩展包图片索引不连续。');cursor+=length;}
    if(cursor!==raw.bytes)throw Error('扩展包图片索引与文件大小不符。');
    return {id:raw.id,setId:raw.setId,title:raw.title.trim(),bytes:raw.bytes,sha256:raw.sha256,file:raw.file,entries};
  })};
}

function createExtensionManager({directory,fetchImpl=globalThis.fetch,baseUrl=DEFAULT_BASE_URL,timeoutMs=10*60*1000,onChange=()=>{}}={}){
  if(typeof fetchImpl!=='function')throw Error('扩展包下载器不可用。');
  const root=extensionRoot(baseUrl),catalogUrl=packUrl(root,'catalog.json');
  const packsDir=path.join(directory,'packs'),installedDir=path.join(directory,'installed'),tmpDir=path.join(directory,'tmp');
  let catalog,lastCatalog=0,loadingCatalog,installing=new Set();

  async function responseBuffer(response,maxBytes){
    if(response.status>=300&&response.status<400)throw Error('扩展包下载来源发生了不受信任的跳转。');
    if(response.status!==200)throw Error('扩展包服务暂时无法使用。');
    const declared=Number(response.headers.get('content-length'));if(Number.isFinite(declared)&&declared>maxBytes)throw Error('扩展包目录超出大小上限。');
    if(!response.body)throw Error('扩展包目录为空。');const reader=response.body.getReader(),chunks=[];let size=0;
    try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>maxBytes){await reader.cancel();throw Error('扩展包目录超出大小上限。');}chunks.push(Buffer.from(value));}}
    finally{reader.releaseLock();}
    return Buffer.concat(chunks,size);
  }

  async function loadCatalog(refresh=false){
    if(!refresh&&catalog&&Date.now()-lastCatalog<10*60*1000)return catalog;
    if(loadingCatalog)return loadingCatalog;
    loadingCatalog=(async()=>{
      let response;
      try{response=await fetchImpl(catalogUrl,{redirect:'manual',signal:AbortSignal.timeout(15000),headers:{Accept:'application/json'}});}
      catch{throw Error('扩展包目录暂时无法连接，请检查网络后重试。');}
      const buffer=await responseBuffer(response,MAX_CATALOG_BYTES);
      let parsed;try{parsed=JSON.parse(buffer.toString('utf8'));}catch{throw Error('扩展包目录格式无效。');}
      catalog=normalizeCatalog(parsed);lastCatalog=Date.now();return catalog;
    })();
    try{return await loadingCatalog;}finally{loadingCatalog=undefined;}
  }

  async function scanInstalled(){
    const records=new Map();let names=[];try{names=(await readdir(installedDir)).filter(name=>/^[A-Za-z0-9_-]+\.json$/.test(name));}catch{}
    for(const name of names){try{
      const raw=JSON.parse(await readFile(path.join(installedDir,name),'utf8'));
      const checked=normalizeCatalog({schema:1,packs:[{...raw,file:`packs/${raw.id}.ptcg-art`}]}).packs[0];
      if(name!==checked.id+'.json'||raw.archive!==checked.id+'.ptcg-art')continue;
      const archive=path.join(packsDir,raw.archive),info=await stat(archive);if(!info.isFile()||info.size!==checked.bytes)continue;
      records.set(checked.id,{...checked,archive:raw.archive});
    }catch{}}
    return records;
  }

  function summarize(catalogData,installed,error){
    const available=catalogData?.packs.map(pack=>{
      const current=installed.get(pack.id),exact=current?.sha256===pack.sha256;
      return {id:pack.id,setId:pack.setId,title:pack.title,bytes:pack.bytes,sha256:pack.sha256,installed:exact,updateAvailable:!!current&&!exact};
    });
    const packs=available||[...installed.values()].map(pack=>({id:pack.id,setId:pack.setId,title:pack.title,bytes:pack.bytes,sha256:pack.sha256,installed:true,updateAvailable:false}));
    return {available:!!catalogData,packs,...(error?{error}:{})};
  }

  async function getState({refresh=false}={}){
    const installed=await scanInstalled();
    try{return summarize(await loadCatalog(refresh),installed);}
    catch(error){return summarize(catalog,installed,error.message||'扩展包目录暂时无法使用。');}
  }

  async function download(pack,onProgress){
    await Promise.all([mkdir(packsDir,{recursive:true}),mkdir(installedDir,{recursive:true}),mkdir(tmpDir,{recursive:true})]);
    const target=packUrl(root,pack.file),temporary=path.join(tmpDir,`${pack.id}-${randomUUID()}.part`);
    let response,file;
    try{
      try{response=await fetchImpl(target,{redirect:'manual',signal:AbortSignal.timeout(timeoutMs),headers:{Accept:'application/octet-stream'}});}
      catch{throw Error('扩展包下载失败，请检查网络后重试。');}
      if(response.status>=300&&response.status<400)throw Error('扩展包下载来源发生了不受信任的跳转。');
      if(response.status!==200||!response.body)throw Error('扩展包下载失败，服务暂时不可用。');
      const declaredHeader=response.headers.get('content-length'),declared=declaredHeader===null?NaN:Number(declaredHeader);if(Number.isFinite(declared)&&declared!==pack.bytes)throw Error('扩展包文件大小与目录不符。');
      file=await open(temporary,'wx');const reader=response.body.getReader(),hash=createHash('sha256');let received=0,lastReport=0;
      try{while(true){const {done,value}=await reader.read();if(done)break;received+=value.byteLength;if(received>pack.bytes){await reader.cancel();throw Error('扩展包文件超出声明大小。');}hash.update(value);let position=0;while(position<value.byteLength){const {bytesWritten}=await file.write(value,position,value.byteLength-position);if(!bytesWritten)throw Error('无法写入扩展包。');position+=bytesWritten;}if(Date.now()-lastReport>=100||received===pack.bytes){lastReport=Date.now();onProgress?.({id:pack.id,received,total:pack.bytes});}}}
      finally{reader.releaseLock();}
      await file.close();file=undefined;
      if(received!==pack.bytes||hash.digest('hex')!==pack.sha256)throw Error('扩展包校验失败，文件可能不完整或已损坏。');
      const archive=path.join(packsDir,pack.id+'.ptcg-art'),record=path.join(installedDir,pack.id+'.json'),temporaryRecord=record+'.tmp';
      await rm(archive,{force:true});await rename(temporary,archive);
      await writeFile(temporaryRecord,JSON.stringify({schema:1,id:pack.id,setId:pack.setId,title:pack.title,bytes:pack.bytes,sha256:pack.sha256,archive:path.basename(archive),entries:pack.entries}));
      await rm(record,{force:true});await rename(temporaryRecord,record);onProgress?.({id:pack.id,received:pack.bytes,total:pack.bytes});onChange();
    }finally{await file?.close().catch(()=>{});await unlink(temporary).catch(()=>{});}
  }

  async function install(id,onProgress){
    if(!safeId.test(String(id)))throw Error('扩展包编号无效。');
    if(installing.has(id))throw Error('此扩展包正在下载。');installing.add(id);
    try{
      const catalogData=await loadCatalog(),pack=catalogData.packs.find(item=>item.id===id);if(!pack)throw Error('找不到此扩展包。');
      if((await scanInstalled()).get(id)?.sha256===pack.sha256)return summarize(catalogData,await scanInstalled());
      await download(pack,onProgress);return summarize(catalogData,await scanInstalled());
    }finally{installing.delete(id);}
  }

  async function remove(id){
    if(!safeId.test(String(id)))throw Error('扩展包编号无效。');
    await rm(path.join(installedDir,id+'.json'),{force:true});await rm(path.join(packsDir,id+'.ptcg-art'),{force:true});onChange();return getState();
  }

  return {getState,install,remove};
}

module.exports={DEFAULT_BASE_URL,createExtensionManager};
