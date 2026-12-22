// Exercise the real Electron program in a separate profile; never open the player's save.
const {_electron,expect}=require('@playwright/test');
const fs=require('node:fs/promises'),path=require('node:path');
const root=path.resolve(__dirname,'..'),out=path.join(root,'.cache/desktop-qa');
const key='pokemart-save-v1',errors=[],results=[];
const development=process.argv.includes('--development');
const executable=development?require('electron'):path.join(root,'release/win-unpacked/PokeMart.exe');
const saved=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
const dock=(page,name)=>page.locator('.counter-scene').getByRole('button',{name,exact:true});
let application;
async function launch(profile){
  const env={...process.env,POKEMART_USER_DATA_DIR:profile,POKEMART_TEST_HIDE_WINDOW:'1'};delete env.ELECTRON_RUN_AS_NODE;
  application=await _electron.launch({executablePath:executable,args:development?[root]:[],env,timeout:60000});
  const page=await application.firstWindow();
  await application.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].webContents.setBackgroundThrottling(false));
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!m.location().url.includes('fonts.googleapis.com')&&!m.location().url.includes('fonts.gstatic.com'))errors.push(m.text())});
  await expect(page.locator('.hud-wallet')).toBeVisible({timeout:30000});
  expect(page.url()).toBe('pokemart://app/');
  if(await page.locator('.morning-dialog[open]').count()){
    await expect(page.getByRole('button',{name:/开始营业/})).toBeEnabled({timeout:30000});
    await shot(page,'00-morning-newspaper');
    const before=await saved(page);await page.waitForTimeout(1800);expect((await saved(page)).reception).toEqual(before.reception);
    await page.getByRole('button',{name:/开始营业/}).click();
    results.push({case:'morning-newspaper',pausesGuests:true,explicitOpen:true});
  }
  if(await page.getByRole('button',{name:'暂停迎客',exact:true}).count())await page.getByRole('button',{name:'暂停迎客',exact:true}).click();
  return page;
}
async function shot(page,name){
  await page.waitForTimeout(300);
  // Electron's native capture supports hidden QA windows without depending on visibility.
  const png=await application.evaluate(async({BrowserWindow})=>(await BrowserWindow.getAllWindows()[0].webContents.capturePage(undefined,{stayHidden:true,stayAwake:true})).toDataURL());
  await fs.writeFile(path.join(out,name+'.png'),Buffer.from(png.split(',')[1],'base64'));
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);
}
async function close(){if(application){await application.close();application=undefined;}}

(async()=>{
  await fs.mkdir(out,{recursive:true});const profile=await fs.mkdtemp(path.join(out,'profile-'));
  // Reuse the project's actual image cache as test data, without replacing remote artwork.
  await fs.cp(path.join(root,'.cache/images'),path.join(profile,'cache/images'),{recursive:true}).catch(()=>{});
  try{
    let page=await launch(profile);
    const metadata=await application.evaluate(({app,BrowserWindow})=>({packaged:app.isPackaged,version:app.getVersion(),profile:app.getPath('userData'),preferences:BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences()}));
    expect(metadata.packaged).toBe(!development);expect(metadata.profile).toBe(profile);
    expect(metadata.preferences).toMatchObject({contextIsolation:true,nodeIntegration:false,sandbox:true,webSecurity:true});
    expect(await page.evaluate(()=>({secure:window.isSecureContext,node:typeof window.require,uuid:typeof crypto.randomUUID}))).toEqual({secure:true,node:'undefined',uuid:'function'});
    const health=await page.evaluate(async()=>await(await fetch('/api/health')).json());expect(health.ok).toBe(true);
    const cards=await page.evaluate(async()=>await(await fetch('/data/ja-SV8a.json')).json());expect(cards.cards.length).toBeGreaterThan(200);
    results.push({case:'boot',...metadata,preferences:undefined,secure:true,bundledCards:cards.cards.length});
    await shot(page,'01-packaged-counter');
    await dock(page,'开包时刻').click();await expect(page.locator('.game-panel[open]')).toBeVisible();await shot(page,'02-packs');await page.keyboard.press('Escape');
    await dock(page,'游戏百科').click();await expect(page.getByRole('searchbox',{name:'搜索游戏百科'})).toBeVisible();
    await page.getByRole('searchbox',{name:'搜索游戏百科'}).fill('人物档案');await expect(page.locator('[data-article="psychology"]')).toContainText('收藏家');await page.getByRole('button',{name:'关闭视窗',exact:true}).click();
    const initial=await saved(page),incoming=structuredClone(initial);incoming.cash=4321;incoming.day=4;incoming.businessOpenedDay=4;incoming.xp=1000;incoming.premises={tier:2,movedDay:1};incoming.revenue=1000;delete incoming.business;delete incoming.reception;incoming.resident={lastRentDay:0,introducedLevel:2,debt:0,visits:[]};
    const file=path.join(out,'browser-save.json');await fs.writeFile(file,JSON.stringify(incoming));
    await page.getByRole('button',{name:'存档设置',exact:true}).click();
    await page.getByLabel('选择游戏存档').setInputFiles({name:'broken.json',mimeType:'application/json',buffer:Buffer.from('{broken')});expect((await saved(page)).cash).toBe(initial.cash);
    await page.getByLabel('选择游戏存档').setInputFiles(file);await expect(page.getByRole('heading',{name:'从这份存档继续经营？',exact:true})).toBeVisible();
    expect((await saved(page)).cash).toBe(initial.cash);await page.keyboard.press('Escape');expect((await saved(page)).cash).toBe(initial.cash);
    await page.getByLabel('选择游戏存档').setInputFiles(file);await page.getByRole('button',{name:'确认导入并继续经营',exact:true}).click();
    await expect(page.locator('.hud-wallet')).toContainText('4,321');expect((await saved(page)).day).toBe(4);
    const backup=await page.evaluate(key=>JSON.parse(localStorage.getItem(key+'-before-import')),key);expect(backup.cash).toBe(initial.cash);
    await expect(dock(page,'小店后街')).toBeVisible();await expect(dock(page,'卡片评级')).toHaveCount(0);
    await shot(page,'03-imported-save');results.push({case:'import',cash:4321,day:4,backup:true,invalidRejected:true,cancelPreserves:true});

    const exported=path.join(out,'exported-save.json');
    await application.evaluate(({session},destination)=>{session.defaultSession.on('will-download',(_event,item)=>{item.setSavePath(destination);});},exported);
    await page.getByRole('button',{name:'存档设置',exact:true}).click();await page.getByRole('button',{name:'汇出游戏存档',exact:false}).click();
    await expect.poll(async()=>{try{return JSON.parse(await fs.readFile(exported,'utf8')).cash}catch{return 0}}).toBe(4321);await page.keyboard.press('Escape');
    const before=await saved(page);
    await close();page=await launch(profile);expect((await saved(page)).cash).toBe(before.cash);expect((await saved(page)).day).toBe(before.day);
    results.push({case:'restart-and-export',cash:before.cash,day:before.day,persisted:true,exported:true,stableOrigin:page.url()});
    for(const [width,height]of [[1440,1000],[1280,720]]){
      await application.evaluate(({BrowserWindow},size)=>BrowserWindow.getAllWindows()[0].setContentSize(...size),[width,height]);await shot(page,`04-counter-${width}x${height}`);
      await page.getByRole('button',{name:'查看收藏册',exact:true}).click();
      await page.getByRole('button',{name:'出售柜',exact:true}).click();await shot(page,`05-cabinet-${width}x${height}`);await page.keyboard.press('Escape');
    }
    // A second invocation shares the same profile lock and cannot create another shop window.
    const second=require('node:child_process').spawn(executable,development?[root]:[],{env:{...process.env,POKEMART_USER_DATA_DIR:profile,POKEMART_TEST_HIDE_WINDOW:'1',ELECTRON_RUN_AS_NODE:undefined},windowsHide:true,stdio:'ignore'});
    await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{second.kill();reject(new Error('Second instance did not exit'))},10000);second.once('error',reject);second.once('exit',code=>{clearTimeout(timer);code===0?resolve():reject(new Error(`Second instance exit ${code}`))});});
    expect(await application.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().length)).toBe(1);
    results.push({case:'single-instance',windows:1});
    const finalVisit=structuredClone(await saved(page)),shelf=finalVisit.listings.find(listing=>listing.kind==='product');
    const visitor={id:'desktop-last-customer',kind:'buy',customer:1,insight:2,scrutiny:.999,wallet:1000,basketReady:true,listingId:shelf.id,itemIndex:0,items:[{id:'desktop-last-item',listingId:shelf.id,status:'pending'}],stage:'negotiating',attempts:0,rapport:0,chatted:false,offer:20,message:'就买这一包。'};
    finalVisit.owner.stamina=18;
    finalVisit.reception={day:finalVisit.day,active:visitor,queue:[],completed:[],retailQueue:[],retailCompleted:[]};
    const departureFile=path.join(out,'last-customer-save.json');await fs.writeFile(departureFile,JSON.stringify(finalVisit));
    await page.getByRole('button',{name:'存档设置',exact:true}).click();await page.getByLabel('选择游戏存档').setInputFiles(departureFile);await page.getByRole('button',{name:'确认导入并继续经营',exact:true}).click();
    const portrait=page.getByRole('button',{name:'查看顾客心理特征',exact:true});await portrait.click();
    await expect(page.locator('.customer-profile')).toBeVisible();await expect(page.getByRole('region',{name:'顾客心理特征'})).toContainText('贪婪');
    const personality=(await saved(page)).reception.active.psychology;await shot(page,'06-customer-profile');
    await page.keyboard.press('Escape');await expect(portrait).toBeFocused();
    const bidInput=page.getByLabel('柜台报价',{exact:true});await bidInput.fill('200');
    const tradeWindow=page.locator('.counter-trade-window'),handle=page.locator('.trade-window-drag');
    const originalWindow=await tradeWindow.boundingBox(),dragHandle=await handle.boundingBox();
    await page.mouse.move(dragHandle.x+55,dragHandle.y+17);await page.mouse.down();await page.mouse.move(dragHandle.x-25,dragHandle.y+37,{steps:6});await page.mouse.up();
    expect(Math.abs((await tradeWindow.boundingBox()).x-originalWindow.x+80)).toBeLessThan(2);
    await page.getByRole('button',{name:'收起交易窗口',exact:true}).click();await expect(tradeWindow).toBeHidden();
    await page.getByRole('button',{name:'打开议价窗口',exact:true}).click();await expect(bidInput).toHaveValue('200');expect((await saved(page)).owner.stamina).toBe(18);
    await handle.focus();await page.keyboard.press('Home');
    for(let i=0;i<3;i++){
      await page.getByRole('button',{name:'提出报价 · −6 体力',exact:true}).click();
      if(i<2)await expect(bidInput).toHaveValue('200');
    }
    const firm=await saved(page),finalPrice=firm.reception.active.offer;
    expect(firm.cash).toBe(finalVisit.cash);expect(firm.reception.active).toMatchObject({finalOffer:true,playerOffer:200,attempts:3,stage:'negotiating'});
    expect(firm.owner.stamina).toBe(0);await expect(page.getByRole('button',{name:/^接受最终报价/})).toBeEnabled();
    await expect(bidInput).toHaveValue(String(finalPrice));await expect(bidInput).toHaveAttribute('readonly','');await shot(page,'07-final-offer');
    await page.getByRole('button',{name:/^接受最终报价/}).click();
    await expect(page.locator('.trade-profit-toast')).toBeVisible();
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await expect(page.locator('.trade-profit-toast')).toContainText(`+¥${finalPrice}`);
    expect((await saved(page)).cash).toBe(finalVisit.cash+finalPrice);await shot(page,'12-transaction-profit');
    await page.getByRole('button',{name:'关闭成交通知'}).click();await expect(page.locator('.trade-profit-toast')).toHaveCount(0);
    results.push({case:'transaction-profit',profit:finalPrice,zeroCostStarter:true,nonModal:true,onlyOnePayment:true});
    await page.getByRole('button',{name:'继续迎客',exact:true}).click();
    await page.locator('.speech-profile-trigger').click();await page.waitForTimeout(2300);expect((await saved(page)).reception.active.id).toBe(visitor.id);
    expect((await saved(page)).reception.active.psychology).toEqual(personality);await page.keyboard.press('Escape');
    await expect.poll(async()=>(await saved(page)).reception.active,{timeout:7000}).toBeFalsy();
    await expect(page.locator('.counter-character')).toHaveCount(0);await expect(page.locator('.counter-idle-note')).toContainText('今日接待完毕');
    expect((await saved(page)).cash).toBe(finalVisit.cash+finalPrice);await shot(page,'06-last-customer-left');
    results.push({case:'customer-profile',encyclopedia:true,keyboardClose:true,focusRestored:true,departurePaused:true,personalityPreserved:true});
    results.push({case:'negotiation',playerBidPreserved:200,finalPrice,explicitAcceptance:true,zeroStaminaAcceptance:true,onlyOnePayment:true,movableWindow:true,collapsePreservesDraft:true});
    results.push({case:'final-customer-departure',emptyCounter:true,paymentOnce:true});
    const nightSave=structuredClone(await saved(page));nightSave.cash=50000;nightSave.businessClosedDay=nightSave.day;delete nightSave.afterHoursVisit;
    const nightFile=path.join(out,'night-market-save.json');await fs.writeFile(nightFile,JSON.stringify(nightSave));
    await page.getByRole('button',{name:'存档设置',exact:true}).click();await page.getByLabel('选择游戏存档').setInputFiles(nightFile);await page.getByRole('button',{name:'确认导入并继续经营',exact:true}).click();
    await dock(page,'小店后街').click();await page.getByRole('button',{name:'前往拍卖会',exact:true}).click();
    await expect(page.locator('.warehouse-stage')).toHaveAttribute('data-auction-phase','preview');
    await page.getByRole('button',{name:'开始拍卖',exact:true}).click();
    await expect(page.locator('.warehouse-stage')).toHaveAttribute('data-auction-phase','bidding');await shot(page,'08-auction-hall');
    const auctionBefore=await saved(page);await page.locator('.auction-bid-button').click();await expect(page.locator('.warehouse-stage')).toHaveAttribute('data-bid-motion','idle');await shot(page,'09-auction-paddles');
    await expect(page.getByRole('log',{name:'现场叫价记录'})).toContainText('你 08 号');
    expect((await saved(page)).cash).toBe(auctionBefore.cash);
    const fold=page.locator('.bid-leave');
    await expect(page.locator('.bid-leave:enabled, .bid-result')).toBeVisible({timeout:12500});
    if(await fold.isEnabled({timeout:500}).catch(()=>false))await fold.click();
    // Restore the pre-visit night to test a different activity.
    await page.reload();await page.getByRole('button',{name:/继续游戏/}).first().click();
    await dock(page,'小店后街').click();
    await page.getByRole('button',{name:'前往福袋店',exact:true}).click();
    await page.getByRole('button',{name:'PSA 10',exact:true}).click();await shot(page,'10-blind-cabinet');
    const counter=page.locator('.blind-cabinet-label');
    await expect(counter).toContainText('100 / 100');
    await page.locator('.blind-buy-button').click();
    await expect(counter).toContainText('100 / 100');
    await page.getByRole('button',{name:'拆开福袋',exact:true}).click();
    await expect(page.locator('.box-reveal-dialog')).toHaveAttribute('data-reveal-phase','revealed');
    await page.waitForTimeout(1000);await shot(page,'11-blind-reveal');
    await page.getByRole('button',{name:'收好卡牌',exact:true}).click();
    await expect(counter).toContainText('99 / 100');
    await page.getByRole('button',{name:'查看抽奖记录'}).click();
    await expect(page.locator('.bag-log button')).toHaveCount(1);
    await page.keyboard.press('Escape');
    results.push({case:'night-market',auctionHall:true,liveBidding:true,blindReveal:true,draws:1});
    await page.keyboard.press('Escape');
    const beforeClose=await saved(page),reportDay=beforeClose.finance.days.find(d=>d.day===beforeClose.day);
    await expect(page.locator('.night-complete')).toBeVisible();await dock(page,'每日结算').click();
    const statistics=page.locator('.closing-statistics[open]');await expect(statistics).toBeVisible();
    await expect(statistics.getByRole('heading',{name:'每日统计',exact:true})).toBeVisible();
    await expect(statistics.locator('.statistics-balance strong')).toHaveText(`${reportDay.income-reportDay.expenses<0?'−':reportDay.income-reportDay.expenses>0?'+':''}¥${Math.abs(reportDay.income-reportDay.expenses).toLocaleString('en-US',{maximumFractionDigits:0})}`);
    expect((await saved(page)).pendingDayReport).toBe(beforeClose.day);expect((await saved(page)).day).toBe(beforeClose.day+1);
    const closed=await saved(page);await page.waitForTimeout(1800);expect((await saved(page)).reception).toEqual(closed.reception);
    await expect(page.locator('.morning-dialog')).toHaveCount(0);await shot(page,'13-day-statistics');
    for(const label of ['每周统计','每月统计','游戏统计','每日统计']){
      await statistics.getByRole('button',{name:label,exact:true}).click();await expect(statistics.getByRole('heading',{name:label,exact:true})).toBeVisible();
    }
    await statistics.locator('.statistics-category-row').first().click();await expect(statistics.locator('.statistics-category-detail')).toBeVisible();await shot(page,'14-statistics-detail');
    await page.reload({waitUntil:'domcontentloaded'});await expect(statistics).toBeVisible();expect((await saved(page)).cash).toBe(closed.cash);
    await page.keyboard.press('Escape');await expect(statistics).toHaveCount(0);await expect(page.locator('.morning-dialog[open]')).toBeVisible();
    expect((await saved(page)).pendingDayReport).toBeUndefined();expect((await saved(page)).cash).toBe(closed.cash);
    await page.reload({waitUntil:'domcontentloaded'});await expect(page.locator('.morning-dialog[open]')).toBeVisible();await expect(statistics).toHaveCount(0);
    await expect(page.getByRole('button',{name:/开始营业/})).toBeEnabled({timeout:30000});await page.getByRole('button',{name:/开始营业/}).click();
    expect((await saved(page)).businessOpenedDay).toBe(beforeClose.day+1);
    results.push({case:'day-statistics',cashflow:reportDay.income-reportDay.expenses,fourPeriods:true,categoryDetail:true,pausesGuests:true,refreshPreserves:true,escThenMorning:true,noRepeatedPayment:true});
    const weeklySave=structuredClone(await saved(page)),source=cards.cards.find(card=>card.setId==='SV8a'&&card.localId==='223');
    expect(source).toBeTruthy();weeklySave.day=7;weeklySave.businessOpenedDay=7;weeklySave.businessClosedDay=7;delete weeklySave.afterHoursVisit;weeklySave.cash=50000;delete weeklySave.pendingDayReport;delete weeklySave.business;delete weeklySave.weeklyAuction;
    weeklySave.resident={lastRentDay:7,introducedLevel:2,debt:0,visits:[]};weeklySave.reception={day:7,queue:[],completed:[],retailQueue:[],retailCompleted:[]};
    weeklySave.cards=[{...source,uid:'desktop-weekly-lot',value:80,pricingRevision:'rarity-popularity-v1',acquiredDay:7,costBasis:40,condition:{version:1,defects:[]},authenticity:{counterfeit:false,quality:1,assessment:'genuine'}}];
    const weeklyFile=path.join(out,'weekly-save.json');await fs.writeFile(weeklyFile,JSON.stringify(weeklySave));
    await page.getByRole('button',{name:'存档设置',exact:true}).click();await page.getByLabel('选择游戏存档').setInputFiles(weeklyFile);await page.getByRole('button',{name:'确认导入并继续经营',exact:true}).click();
    await dock(page,'小店后街').click();await expect(page.locator('#night-theme')).toContainText('伊布家族');await page.getByRole('button',{name:'主题送拍',exact:true}).click();await page.locator('.weekly-submit').click();await page.getByRole('spinbutton',{name:'送拍保留价'}).fill('56');await page.getByRole('button',{name:'确认送拍',exact:false}).click();
    const weeklyBefore=await saved(page);expect(weeklyBefore.cards).toHaveLength(0);await page.getByRole('button',{name:'开始拍卖',exact:true}).click();await expect(page.locator('.weekly-hall')).toHaveAttribute('data-weekly-phase','running');
    await page.locator('.weekly-speed').click();await page.locator('.weekly-speed').click();await expect(page.locator('.weekly-speed')).toContainText('8×');await shot(page,'15-weekly-auction');
    await expect(page.locator('.weekly-hall')).toHaveAttribute('data-weekly-phase','finished',{timeout:15000});const weeklyAfter=await saved(page),weeklyLot=weeklyAfter.weeklyAuction.lots[0];
    expect(weeklyLot.status).toBe('sold');expect(weeklyAfter.cash-weeklyBefore.cash).toBe(weeklyLot.net);expect(weeklyLot.fee).toBe(Math.ceil(weeklyLot.gross*.08));expect(weeklyAfter.cards).toHaveLength(0);await shot(page,'16-weekly-auction-settled');
    await page.keyboard.press('Escape');await page.reload({waitUntil:'domcontentloaded'});expect((await saved(page)).cash).toBe(weeklyAfter.cash);expect((await saved(page)).weeklyAuction.phase).toBe('finished');
    results.push({case:'weekly-auction',day:7,sameDaySubmission:true,bidders:weeklyLot.ceilings.length,speed8:true,gross:weeklyLot.gross,fee:weeklyLot.fee,net:weeklyLot.net,savedWithoutReplay:true});
    const journeySave=structuredClone(await saved(page));delete journeySave.businessClosedDay;delete journeySave.afterHoursVisit;delete journeySave.weeklyAuction;Object.assign(journeySave,{cash:5000000,xp:60000,revenue:600000,businessOpenedDay:6,premises:{tier:1,movedDay:1},owner:{...journeySave.owner,reputation:100},reception:{day:7,queue:[],completed:[],retailQueue:[],retailCompleted:[]}});
    const journeyFile=path.join(out,'journey-save.json');await fs.writeFile(journeyFile,JSON.stringify(journeySave));
    await page.getByRole('button',{name:'存档设置',exact:true}).click();await page.getByLabel('选择游戏存档').setInputFiles(journeyFile);await page.getByRole('button',{name:'确认导入并继续经营',exact:true}).click();
    await expect(page.locator('.morning-dialog[open]')).toBeVisible();await page.getByRole('button',{name:/店铺与登顶主线 ↗/}).click();
    for(let tier=2;tier<=7;tier++){
      await page.locator('.journey-route li').nth(tier-1).getByRole('button').click();await expect(page.locator('.journey-move')).toBeEnabled();await page.locator('.journey-move').click();expect((await saved(page)).premises.tier).toBe(tier);
    }
    await expect(page.getByRole('heading',{name:'登顶成功',exact:true})).toBeVisible();await shot(page,'17-tower-completed');const tower=await saved(page);expect(tower.cash).toBe(2686000);expect(tower.premises.completedDay).toBe(7);
    await page.keyboard.press('Escape');await page.locator('.morning-open-sign').click();await expect(page.locator('.counter-scene')).toHaveAttribute('data-shop-tier','7');await shot(page,'18-penthouse-counter');
    await page.reload({waitUntil:'domcontentloaded'});expect((await saved(page)).premises).toEqual(tower.premises);expect((await saved(page)).cash).toBe(tower.cash);
    results.push({case:'shop-journey',sequentialMoves:6,morningOnly:true,completedDay:7,fee:5000000-tower.cash,savedWithoutReplay:true});
    expect(errors).toEqual([]);
  }finally{await close();await fs.writeFile(path.join(out,'results.json'),JSON.stringify({results,errors},null,2));}
  console.log(JSON.stringify({results,errors},null,2));
})().catch(error=>{console.error(error);process.exitCode=1;});
