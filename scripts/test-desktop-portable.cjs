// NSIS launches Electron as a child, so attach over CDP after its real self-extraction.
const {chromium,expect}=require('@playwright/test');
const fs=require('node:fs/promises'),path=require('node:path'),net=require('node:net');
const {spawn,spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),out=path.join(root,'.cache/desktop-qa-portable');
const version=require('../package.json').version;
const executable=path.join(root,`release/PokeMart-Portable-${version}-x64.exe`);
const key='pokemart-save-v1',errors=[],results=[];
let browser,child,exited,page;
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function launch(profile){
  const port=await new Promise((resolve,reject)=>{const socket=net.createServer();socket.once('error',reject);socket.listen(0,'127.0.0.1',()=>{const port=socket.address().port;socket.close(()=>resolve(port))});});
  const env={...process.env,POKEMART_USER_DATA_DIR:profile,POKEMART_TEST_HIDE_WINDOW:'1'};delete env.ELECTRON_RUN_AS_NODE;
  child=spawn(executable,[`--remote-debugging-port=${port}`,'--remote-debugging-address=127.0.0.1'],{env,windowsHide:true,stdio:'ignore'});
  exited=new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',code=>resolve(code));});
  let ready=false;
  for(let attempt=0;attempt<180;attempt++){
    if(child.exitCode!==null)throw new Error(`Portable launcher exited early: ${child.exitCode}`);
    try{const response=await fetch(`http://127.0.0.1:${port}/json/version`,{signal:AbortSignal.timeout(1000)});if(response.ok){ready=true;break}}catch{}
    await delay(250);
  }
  if(!ready)throw new Error('Portable Electron did not expose its test debugger after extraction');
  browser=await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  page=browser.contexts()[0].pages()[0];
  page.on('pageerror',error=>errors.push(error.message));
  await expect(page.locator('.hud-wallet')).toBeVisible({timeout:30000});expect(page.url()).toBe('pokemart://app/');
  if(await page.locator('.morning-dialog[open]').count()){
    await expect(page.getByRole('button',{name:/开始营业/})).toBeEnabled({timeout:30000});
    await page.getByRole('button',{name:/开始营业/}).click();
  }
  if(await page.getByRole('button',{name:'暂停迎客',exact:true}).count())await page.getByRole('button',{name:'暂停迎客',exact:true}).click();
  return page;
}
async function close(){
  if(page&&!page.isClosed())await page.close();page=undefined;
  if(child){
    let timeout;
    try{
      const code=await Promise.race([exited,new Promise((_resolve,reject)=>{timeout=setTimeout(()=>reject(new Error('Portable launcher did not exit after closing its window')),15000);})]);
      expect(code).toBe(0);child=undefined;
    }finally{clearTimeout(timeout);}
  }
  if(browser)await browser.close();browser=undefined;
}
(async()=>{
  await fs.mkdir(out,{recursive:true});const profile=await fs.mkdtemp(path.join(out,'profile-'));
  await fs.cp(path.join(root,'.cache/images'),path.join(profile,'cache/images'),{recursive:true}).catch(()=>{});
  try{
    await launch(profile);
    expect(await page.evaluate(()=>({secure:isSecureContext,node:typeof window.require,uuid:typeof crypto.randomUUID}))).toEqual({secure:true,node:'undefined',uuid:'function'});
    expect(await page.evaluate(async()=>(await(await fetch('/api/health')).json()).ok)).toBe(true);
    expect(await page.evaluate(async()=>(await(await fetch('/data/ja-SV8a.json')).json()).cards.length)).toBe(237);
    results.push({case:'self-extract-and-boot',version,stableOrigin:page.url(),bundledCards:237});
    await page.locator('.counter-scene').getByRole('button',{name:'开包时刻',exact:true}).click();
    await expect(page.getByRole('button',{name:'打开 1 包卡牌',exact:true})).toBeEnabled({timeout:30000});
    const before=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
    await page.getByRole('button',{name:'打开 1 包卡牌',exact:true}).click();await page.getByRole('button',{name:'全部揭晓',exact:true}).click();
    await expect(page.locator('.reveal-item.revealed')).toHaveCount(10);
    const after=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
    expect(after.packsOpened).toBe(before.packsOpened+1);expect(after.cards.length).toBe(before.cards.length+10);
    await page.getByRole('button',{name:'鉴赏',exact:true}).first().click();
    await expect(page.locator('.card-3d-scene')).toBeVisible();
    await page.locator('.card-3d-scene').press('Space');await expect(page.locator('.card-3d-solid')).toHaveAttribute('data-visible-face','back');
    await expect(page.locator('.card-3d-scene > .card-3d-solid .card-3d-back img')).toBeVisible();
    await expect(page.locator('.inspection-3d-lens')).toBeVisible();
    await expect(page.locator('.inspection-3d-lens')).toHaveAttribute('data-face','back');
    await page.keyboard.press('Escape');await page.keyboard.press('Escape');await page.keyboard.press('Escape');
    results.push({case:'pack-and-inspect',addedCards:10,packDebitedOnce:true,backFace:true});
    await close();await launch(profile);
    const restored=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
    expect(restored.packsOpened).toBe(after.packsOpened);expect(restored.cards.map(card=>card.uid)).toEqual(after.cards.map(card=>card.uid));expect(restored.cash).toBe(after.cash);
    results.push({case:'portable-restart',persisted:true,packsOpened:restored.packsOpened,cards:restored.cards.length});
    expect(errors).toEqual([]);
  }finally{
    try{await close()}finally{if(child&&child.exitCode===null)spawnSync('taskkill',['/PID',String(child.pid),'/T','/F'],{windowsHide:true});await fs.writeFile(path.join(out,'results.json'),JSON.stringify({results,errors},null,2));}
  }
  console.log(JSON.stringify({results,errors},null,2));
})().catch(error=>{console.error(error);process.exitCode=1;});
