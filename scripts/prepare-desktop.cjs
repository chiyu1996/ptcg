const fs=require('node:fs/promises');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');

async function prepare(){
  if(process.platform!=='win32'||process.arch!=='x64')throw new Error('当前桌面打包脚本支持 Windows x64，请在该环境运行。');
  const directory=path.join(root,'node_modules/electron'),{version}=require(path.join(directory,'package.json'));
  const destination=path.join(directory,'dist'),binary=path.join(destination,'electron.exe');
  try{if((await fs.readFile(path.join(destination,'version'),'utf8')).trim()===version){await fs.access(binary);return;}}catch{}
  const filename=`electron-v${version}-win32-x64.zip`,checksums=require(path.join(directory,'checksums.json'));
  const cache=process.env.electron_config_cache||path.join(process.env.LOCALAPPDATA,'electron/Cache');
  const folders=await fs.readdir(cache,{withFileTypes:true}).catch(()=>[]);
  for(const folder of folders.filter(f=>f.isDirectory())){
    try{
      const archive=path.join(cache,folder.name,filename),bytes=await fs.readFile(archive);
      if(createHash('sha256').update(bytes).digest('hex')!==checksums[filename])continue;
      await require('@electron-internal/extract-zip').extract(archive,{dir:destination});
      await fs.writeFile(path.join(directory,'path.txt'),'electron.exe');
      console.log(`Electron ${version}: restored verified local cache.`);return;
    }catch{}
  }
  const result=spawnSync(process.execPath,[path.join(directory,'install.js')],{cwd:root,stdio:'inherit',windowsHide:true});
  if(result.status!==0)throw new Error('Electron 运行时准备失败，请检查网络后重试。');
}
prepare().catch(error=>{console.error(error.message);process.exitCode=1;});
