// Exercise the current title screen, day-end save boundary and both Windows builds in clean profiles.
const { chromium, _electron, expect } = require('@playwright/test')
const fs = require('node:fs/promises')
const path = require('node:path')
const { spawn } = require('node:child_process')
const { once } = require('node:events')
const { setTimeout: delay } = require('node:timers/promises')
const root = path.resolve(__dirname, '..')
const web = process.argv.includes('--web'), portable = process.argv.includes('--portable')
const dev = process.argv.includes('--development')
const run = 'session-'+(web?'web':portable?'portable':'desktop')+'-'+Date.now()
const archive = path.join(root,'test','shop-ui')
const output = path.join(archive,'screenshots',run)
const release = process.env.PTCG_RELEASE_DIR || path.join(root,'release')
const errors = []
const imageRequests = []
let page, profile, quit, application
const button = name => page.getByRole('button',{ name, exact:typeof name==='string' })
const click = name => button(name).click()
const esc = () => page.keyboard.press('Escape')
const shot = async name => {
  await delay(300)
  const file=path.join(output,name+'.png')
  if(web)await page.screenshot({path:file,timeout:5000})
  else if(application){
    const png=await application.evaluate(async({BrowserWindow})=>(await BrowserWindow.getAllWindows()[0].webContents.capturePage(undefined,{stayHidden:true,stayAwake:true})).toDataURL())
    await fs.writeFile(file,Buffer.from(png.split(',')[1],'base64'))
  }
}
const save = () => page.evaluate(()=>JSON.parse(localStorage.getItem('pokemart-save-v1')))
async function launch(){
  const env={...process.env,POKEMART_USER_DATA_DIR:profile,POKEMART_TEST_HIDE_WINDOW:'1'}
  delete env.ELECTRON_RUN_AS_NODE
  if(web){
    const context=await chromium.launchPersistentContext(profile,{headless:true,viewport:{width:1440,height:900},executablePath:chromium.executablePath()})
    quit=()=>context.close()
    page=context.pages()[0]
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto(process.env.PTCG_TEST_WEB_URL || 'http://127.0.0.1:5188/',{waitUntil:'domcontentloaded',timeout:90000})
  }else if(portable){
    const exe=path.join(release,'PTCG-Portable-'+require('../package.json').version+'-x64.exe')
    const child=spawn(exe,['--remote-debugging-port=0','--remote-debugging-address=127.0.0.1'],{env,windowsHide:true,stdio:'ignore'})
    const exited=once(child,'exit')
    quit=async()=>{
      if(page&&!page.isClosed())await page.close()
      const result=await Promise.race([exited,delay(20000,null,{ref:false})])
      expect(result?.[0]).toBe(0)
    }
    const file=path.join(profile,'DevToolsActivePort')
    let browser
    for(let i=0;i<180&&!browser;i++){
      if(child.exitCode!==null)throw Error('Portable exited early')
      const port=(await fs.readFile(file,'utf8').catch(()=>'')).split('\n')[0]
      if(port)browser=await chromium.connectOverCDP('http://127.0.0.1:'+Number(port),{timeout:1000}).catch(()=>null)
      if(!browser)await delay(250)
    }
    if(!browser)throw Error('Portable did not boot')
    page=browser.contexts()[0].pages()[0]
  }else{
    const app=await _electron.launch({executablePath:dev?require('electron'):path.join(release,'win-unpacked','PTCG.exe'),args:dev?[root]:[],env,timeout:60000})
    application=app
    quit=()=>app.close()
    page=await app.firstWindow()
    const meta=await app.evaluate(({app,BrowserWindow})=>{
      const contents=BrowserWindow.getAllWindows()[0].webContents
      contents.setBackgroundThrottling(false)
      return {packaged:app.isPackaged,profile:app.getPath('userData'),prefs:contents.getLastWebPreferences()}
    })
    expect(meta).toMatchObject({packaged:!dev,profile,prefs:{nodeIntegration:false,contextIsolation:true,sandbox:true}})
  }
  if(!web)page.on('pageerror',e=>errors.push(e.message))
  page.on('request',request=>{if(request.url().includes('/api/image?'))imageRequests.push(decodeURIComponent(request.url()))})
  page.setDefaultTimeout(10000)
  await expect(button('新建游戏')).toBeVisible({timeout:30000})
  if(!web)expect(page.url()).toBe('pokemart://app/')
  expect(await page.evaluate(async()=>isSecureContext&&typeof window.require==='undefined'&&(await (await fetch('/api/health')).json()).ok)).toBe(true)
}
async function checkShopObjects(count){
  const objects=page.locator('.shop-objects button')
  await expect(objects).toHaveCount(count)
  await expect(page.locator('.game-dock')).toHaveCount(0)
  await expect.poll(()=>objects.evaluateAll(nodes=>nodes.every(node=>{
    const rect=node.getBoundingClientRect(),art=node.querySelector('img')
    return rect.width>=44&&rect.height>=44&&(!art||art.naturalWidth>0)&&
      node.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2))
  }))).toBe(true)
}
async function scan(){
  const box=await page.locator('.card-3d-scene').boundingBox()
  await page.mouse.move(box.x+box.width*.48,box.y+box.height*.48)
  await page.mouse.move(box.x+box.width*.5,box.y+box.height*.5,{steps:3})
  await delay(150)
}
async function play(){
  await click('新建游戏')
  await click('开始经营')
  await click('暂不显示')
  await page.locator('.morning-open-sign').click({timeout:30000})
  await click('暂停迎客')
  await checkShopObjects(5)
  await shot('shop')
  await click('开包时刻')
  await click('打开一盒')
  imageRequests.length=0
  await click('拆开卡包')
  const slots=page.locator('.box-slot')
  await expect(slots).toHaveCount(10,{timeout:15000})
  for(const slot of await slots.all()){
    await expect(slot.locator('.box-hover > button:first-child')).toBeEnabled()
    if(await slot.getAttribute('data-waiting')!=='true')continue
    await expect(slot.locator('.foil-frame')).toBeVisible()
    await slot.locator('.box-hover').hover()
    await expect(slot).toHaveAttribute('data-up','true')
  }
  await expect(page.locator('.box-slot[data-up=true]')).toHaveCount(10,{timeout:15000})
  await delay(1150)
  await shot('opening')
  const fits=await page.locator('.box-area').evaluate(el=>{
    const box=el.getBoundingClientRect()
    return [...el.querySelectorAll('.box-slot')].every(node=>{
      const slot=node.getBoundingClientRect(),face=node.querySelector('.box-hover').getBoundingClientRect()
      return slot.left>=box.left-1&&slot.right<=box.right+1&&slot.top>=box.top-1&&slot.bottom<=box.bottom+1&&Math.abs(face.width/face.height-63/88)<.01
    })
  })
  expect(fits).toBe(true)
  expect(imageRequests.filter(url=>url.endsWith('/high.webp'))).toHaveLength(0)
  await page.locator('.box-hover button').first().click()
  await expect.poll(()=>imageRequests.filter(url=>url.endsWith('/high.webp')).length).toBeGreaterThan(0)
  await expect(page.locator('.card-inspector .accuse-seller')).toHaveCount(0)
  await scan()
  await expect(page.locator('.card-3d-controls')).toHaveCount(0)
  await page.locator('.card-3d-scene').press('Space')
  await expect(page.locator('.card-3d-solid')).toHaveAttribute('data-visible-face','back')
  await scan()
  await expect(page.locator('[data-inspected-estimate]')).toBeVisible()
  await esc()
  await click('关闭开包结果')
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  await click('查看收藏册')
  await expect.poll(()=>page.locator('.album-pocket img.card-image').evaluateAll(images=>images.filter(img=>img.complete&&img.naturalWidth>0).length),{timeout:12000}).toBe(8)
  if(!web){
    const source=await page.locator('.album-pocket img.card-image').first().evaluate(async img=>(await fetch(img.src)).headers.get('X-Image-Cache'))
    expect(source).toBe('bundled')
  }
  await shot('album')
  const visible=await page.locator('.album-pocket .collection-image > .condition-card').evaluateAll(list=>list.filter(el=>el.clientWidth>50&&el.clientHeight>70).length)
  expect(visible).toBe(8)
  await click('一键出售')
  const input=page.getByLabel('出售价格上限')
  await input.fill('1')
  await expect(button(/确认出售/)).toBeDisabled()
  await input.fill('10')
  await expect(button(/确认出售/)).toBeEnabled()
  await shot('quote')
  const [units,total]=await page.locator('.bulk-sale output b').evaluateAll(nodes=>nodes.map(n=>Number(n.textContent.replace(/\D/g,''))))
  await click(/确认出售/)
  const receipt=page.locator('.trade-profit-toast').first()
  await expect(receipt).toContainText('成交 ¥'+total.toLocaleString('zh-CN'))
  await expect(receipt.locator('strong')).toContainText(/利润|亏损/)
  await expect(page.locator('.bulk-sale')).toHaveCount(0)
  await shot('receipt')
  await esc()
  await click('打烊')
  await click('收下名片，回柜台')
  await click('打烊')
  await click('每日结算')
  await expect(page.locator('.statistics-trade-counts')).toContainText('售出 '+units)
  const closed=await save()
  expect(closed).toMatchObject({day:2,cash:2000+total,revenue:total,packsOpened:20,achievements:{turnover:total}})
  expect(closed.cards).toHaveLength(200-units)
  expect(closed.history[0]).toMatchObject({units,revenue:total})
  await shot('settlement')
  console.log({units,total,remaining:closed.cards.length})
  await quit()
  await launch()
  await click(/继续游戏/)
  await expect(page.locator('.closing-statistics')).toBeVisible()
  expect(await save()).toEqual(closed)
  console.log('Restart and save verified')
  return closed
}

async function advanced(s){
  await page.reload()
  await click('加载存档')
  delete s.pendingDayReport
  delete s.business
  delete s.reception
  s.randomSeed='ui-55'
  s.xp=s.revenue=7000
  s.cash=15000
  s.premises={tier:4,movedDay:1}
  s.resident={lastRentDay:0,debt:0,introducedLevel:4,visits:[]}
  const raw={...s.cards[0],uid:'scan',condition:{version:1,defects:[{id:'edge',kind:'dent',face:'back',severity:2,x:50,y:50,size:3,angle:0}]}}
  s.cards=[...s.cards,{...raw,uid:'slab',grade:8,gradingAgency:'CCIC'},raw]
  const stock=s.cards.shift()
  s.listings=[{id:'fixture-card',name:stock.name,kind:'card',card:stock,quantity:1,basePrice:stock.value,price:50}]
  s.reception={day:2,queue:[{id:'buyer',kind:'buy',customer:1,insight:2,taste:2,wallet:125,scrutiny:.9,requestsAdvice:true}],completed:[]}
  s.shelfThreshold=450
  await page.getByLabel('选择导入存档文件').setInputFiles({name:'store.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(s))})
  await click('确认导入')
  await click(/加载存档：store/)
  await page.locator('.morning-open-sign').click()
  await click('暂停迎客')
  await checkShopObjects(7)
  await click('继续迎客')
  const recommend=page.getByLabel('从出售柜推荐卡牌')
  await expect(recommend).toBeVisible()
  await expect(page.locator('.customer-speech')).toContainText('预算 ¥125')
  await expect(page.locator('.retail-counter-lane')).toHaveCount(0)
  await shot('request')
  await recommend.selectOption('fixture-card')
  await expect(page.locator('.trade-item-name')).toContainText('预算 ¥125')
  await shot('recommend')
  await click('接受出价')
  await click('暂停迎客')
  await click('收起交易窗口')
  for(const name of ['＋ 补货','后台工作室','成就册','卡片评级','查看店铺与登顶主线','经营账本']){
    await click(name)
    await delay(250)
    const panel=page.locator('dialog[open]')
    const info=await panel.locator('.scene-workspace:visible').evaluate(work=>{
      return {width:work.clientWidth,overflow:work.scrollWidth-work.clientWidth,height:work.clientHeight,scroll:work.scrollHeight-work.clientHeight}
    })
    console.log(name,info)
    if(info.overflow>2)errors.push(name+' horizontal overflow')
    if(name==='＋ 补货'){
      await expect(button('单卡收藏')).toHaveAttribute('aria-pressed','true')
      await click('出售柜')
      await expect(button('出售柜')).toHaveAttribute('aria-pressed','true')
      await shot('cabinet')
      await expect(button('理货与预约')).toHaveCount(0)
      await click('自动理货')
      await expect(page.getByLabel('高价保护上限（含）')).toHaveValue('450')
      await page.getByLabel('高价保护上限（含）').fill('350')
      await click('保存理货指令')
      await expect(button('保存理货指令')).toBeDisabled()
      await esc()
    }
    if(name==='后台工作室'){
      await expect(panel.locator('.workshop-makers button')).toHaveCount(3)
      await expect(panel.locator('.workshop-nav button').filter({hasText:'制假师'})).toBeDisabled()
      await click('仅拆壳')
      await click('从收藏册选卡')
      await panel.locator('.pocket-pick').first().click()
      await click('完成选卡')
      await click('核对委托')
      await expect(page.locator('.workshop-confirm')).toContainText('立即返还')
      await esc()
      await click('委托记录')
      await expect(panel.locator('.workshop-book')).toContainText('在途 · 0 张')
    }
    if(name!=='经营账本')await esc()
  }
  await expect(page.getByRole('button',{name:'投资和贷款'})).toHaveCount(0)
  await esc()
  await click('查看收藏册')
  await page.locator('[data-card-uid=scan] .collection-image').click()
  await expect(page.locator('.authenticity-panel')).toBeVisible()
  await page.locator('.card-3d-scene').press('Space')
  await scan()
  await expect(page.locator('.inspection-records button')).toHaveCount(1)
  await page.locator('.card-3d-scene').press('Space')
  await page.locator('.inspection-records button').click()
  await expect(page.locator('.card-3d-solid')).toHaveAttribute('data-visible-face','back')
  await expect(page.locator('.card-3d-back .defect-pin[data-focused=true]').first()).toBeVisible()
  await shot('inspection')
  await click('估值明细')
  await expect(page.locator('.price-reference-body')).toBeVisible()
  await esc()
  await page.locator('.desk-tabs [data-room="grading"]').click()
  await click('最近入册')
  await page.locator('[data-card-uid=scan] .card-art-button').click()
  await page.locator('.mail-options label').last().click()
  await click('邮寄送评')
  await scan()
  await page.locator('.card-3d-scene').press('Space')
  await scan()
  await click(/邮寄送评 · CCIC/)
  await expect(page.locator('.grading-desk')).toHaveCount(0)
  await page.locator('.desk-tabs [data-room="inventory"]').click()
  await click(/评级收藏/)
  await page.locator('[data-card-uid=slab] .collection-image').click()
  await expect(page.locator('.condition-verdict')).toContainText('CCIC')
  await expect(page.locator('.inspection-records')).toContainText('分项')
  await esc()
  await esc()
  await click('继续与季姐交谈')
  await click('婉拒同行')
  await click('打烊')
  await expect(page.locator('.night-page')).toBeVisible()
  await esc()
  await click('每日结算')
  await expect(page.locator('.closing-statistics')).toBeVisible()
  const stored=await save()
  expect(stored.gradingJobs[0]).toMatchObject({dueDay:5,fee:60})
  expect(stored.bank).toBeUndefined()
  expect(stored.shelfThreshold).toBe(350)
  console.log('Ledger and grading verified')
}

async function main(){
  await fs.mkdir(output,{recursive:true})
  await fs.mkdir(path.join(archive,'logs'),{recursive:true})
  profile=await fs.mkdtemp(path.join(archive,'logs',run+'-profile-'))
  try{
    await launch()
    const closed=await play()
    if(web)await advanced(closed)
    expect(errors).toEqual([])
  }catch(error){
    console.error(errors)
    if(page&&!page.isClosed()){
      console.log((await page.locator('body').innerText()).slice(-650))
      await shot('failure').catch(()=>{})
    }
    throw error
  }finally{await quit?.()}
}
main().catch(error=>{console.error(error);process.exitCode=1})
