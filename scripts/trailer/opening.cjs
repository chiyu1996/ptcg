const fs = require('node:fs')
async function run({page,shot,wait}) {
  const click = name=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click()
  // Project wordmark rendered at an integer multiple of its 48 x 13 grid.
  const logo=await page.evaluate(async()=>{
    const img=new Image()
    img.src='/images/ptcg.svg'
    await img.decode()
    const c=document.createElement('canvas')
    c.width=960;c.height=260
    c.getContext('2d').drawImage(img,0,0,c.width,c.height)
    return c.toDataURL().split(',')[1]
  })
  fs.writeFileSync('.cache/trailer/wordmark.png',Buffer.from(logo,'base64'))
  const artUrl=await page.evaluate(async()=>{
    const {createGame}=await import('/src/game/engine.ts')
    const {importSaveSlot}=await import('/src/game/save-slots.ts')
    const {openingContents}=await import('/src/game/random.ts')
    const {cardImageUrl}=await import('/src/components/CardImage.tsx')
    const state={...createGame(),randomSeed:'film-1159'}
    const {cards}=await fetch('/data/ja-SV8a.json').then(r=>r.json())
    const first=openingContents(state,'pack:ja:SV8a',cards,20).cards.slice(0,10)
    if(first.at(-1)?.id!=='SV8a-217') throw Error('Re-select a seed for the new card pool')
    await Promise.all(first.map(async card=>{
      const img=new Image();img.src=cardImageUrl(card.image,true);await img.decode()
    }))
    importSaveSlot(JSON.stringify(state),'街角卡店')
    return first.at(-1).image
  })
  const {createBundledArt}=await import('../../server/bundled-art.mjs')
  const art=await createBundledArt('public/card-art')(artUrl)
  fs.writeFileSync('.cache/trailer/pull.webp',art.buffer)
  await page.reload()
  await click(/继续游戏/)
  await page.locator('.morning-open-sign').click()
  await page.locator('.counter-character').waitFor()
  await shot('shop',3)
  await click(/拆第一盒/)
  await click('打开一盒')
  const seam=await page.locator('.foil-seam').boundingBox()
  await wait(550)
  await shot('tear',6,async()=>{
    const {x,y,width:w,height:h}=seam
    await page.mouse.move(x+4,y+h*.5)
    await wait(640);await page.mouse.down()
    const start=Date.now()
    for(let j=1;j<=42;j++){
      await page.mouse.move(x+w*j/42,y+h*.5)
      await wait(Math.max(0,790*j/42-(Date.now()-start)))
    }
    await page.mouse.up()
    await page.mouse.move(2,2)
  })
  const last=page.locator('.box-slot').last()
  await last.locator('button[aria-label*="发光卡"]').waitFor()
  const pos=await last.boundingBox()
  console.log('last slot',pos)
  await shot('foil',2.6,async()=>{
    const {x,y,width:w,height:h}=pos
    await wait(85)
    await page.mouse.move(x+w*.35,y+h*.45)
    await wait(465)
    for(let i=0;i<55;i++){
      await page.mouse.move(x+w*(.48+.37*Math.sin(i*.11)),y+h*(.44-.28*Math.cos(i*.11)))
      await wait(12)
    }
    console.log(await last.innerText(),await last.locator('button').getAttribute('aria-label'))
  })
  await last.locator('button').click()
  await page.locator('.card-3d-solid').waitFor()
  await wait(520)
  await shot('hero',1.8)
  await page.keyboard.press('Escape')
  await click('关闭开包结果')
  await page.keyboard.press('Escape')
  await click('查看收藏册')
  await page.waitForFunction(()=>[...document.querySelectorAll('.album-pocket img.card-image')].filter(i=>i.naturalWidth).length>=8)
  await wait(350)
  await shot('album',1.6)
}
module.exports={run}
