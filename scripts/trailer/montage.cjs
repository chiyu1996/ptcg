// Run in capture.cjs's disposable Vite context. These snapshots model different
// days, including separate nights for the two mutually exclusive market visits.
async function run({page, shot, wait}) {
  const click = name => page.getByRole('button', {name, exact: typeof name === 'string'}).first().click()
  const ready = async () => {
    await page.mouse.move(0, 0)
    await page.waitForFunction(() => {
      const visible = node => node.getClientRects().length > 0
      return ![...document.querySelectorAll('.missing-image,.card-art-loading')].some(visible)
        && [...document.images].filter(visible).every(img => img.complete && img.naturalWidth)
    }, undefined, {timeout: 10000})
    await wait(300)
  }
  const open = async (tier, day, cash, xp, revenue) => {
    await page.evaluate(async ({tier, day, cash, xp, revenue}) => {
      const {createGame} = await import('/src/game/engine.ts')
      const {importSaveSlot, readSaveLibrary, deleteSaveSlot} = await import('/src/game/save-slots.ts')
      const {ownPackCard, gradedCardValue} = await import('/src/game/valuation.ts')
      const {cards} = await fetch('/data/ja-SV8a.json').then(r => r.json())
      const prints = cards.filter(c => Number(c.localId) >= 200)
      const acquire = (card, uid) => ownPackCard(card, uid, day - 1)
      const slab = acquire(prints.find(c => c.localId === '217'), 'slab')
      Object.assign(slab, {grade:10, gradingAgency:'PSA', gradingRule:'condition-v1',
        condition:{version:1, defects:[]}, value:gradedCardValue(slab, 10, 'PSA')})
      const listings = Array.from({length: 6 + tier * 5}, (_, i) => {
        const card = acquire(prints[i % prints.length], 'showcase-' + i)
        return {id:'lot-' + i, kind:'card', card, quantity:1, name:card.name,
          price:card.value, basePrice:card.value}
      })
      const state = {...createGame(), day, cash, xp, revenue, listings, trainerCursor:tier * 2,
        supply:{introduced:true,ordered:0,orders:[]},
        cards:tier === 7 ? [slab] : [], appraisalLessonDay:1, randomSeed:'montage-' + day,
        premises:{tier, movedDay:day-1, ...(tier === 7 ? {completedDay:day-1} : {})},
        resident:{lastRentDay:Math.floor(day / 7) * 7, debt:0, introducedLevel:tier, visits:[]}}
      const name = '预告片拍摄'
      const slots = readSaveLibrary().slots
      if (slots.some(s => s.name !== name)) throw new Error('Expected an isolated recording context')
      for (const slot of slots) deleteSaveSlot(slot.id)
      importSaveSlot(JSON.stringify(state), name)
    }, {tier, day, cash, xp, revenue})
    await page.reload()
    await click(/继续游戏/)
    await page.locator('.morning-open-sign').click()
    await page.locator('.counter-character').waitFor()
    await wait(1000)
    await ready()
  }
  const closeDay = async () => {
    await click('打烊')
    const peer=page.getByRole('button',{name:'婉拒同行'})
    const street=page.getByRole('button',{name:'前往盲盒店'})
    await peer.or(street).first().waitFor()
    if(await peer.isVisible()){
      await peer.click()
      await click('打烊')
    }
  }
  for (const settings of [[1,2,5130,150,740], [3,16,18970,4800,34000],
    [5,58,68450,21500,425000], [7,121,218700,82000,3150000]]) {
    await open(...settings)
    await shot('tier' + settings[0], .5, async () => {})
  }

  await click('查看收藏册')
  await click(/评级收藏/)
  await page.locator('.collection-image.graded').first().click()
  await page.locator('.card-3d-front .graded-holder').waitFor()
  await ready()
  const {x,y,height} = await page.locator('.card-3d-scene').boundingBox()
  // Begin dragging outside the print but inside the viewer, keeping the loupe off.
  await page.mouse.move(x + 20, y + height / 2)
  await page.mouse.down()
  await shot('grading', 1, async () => {
    const start = performance.now()
    let t = 0
    while (t < 1) {
      t = Math.min(1, (performance.now() - start) / 920)
      const ease = (1 - Math.cos(t * Math.PI)) / 2
      await page.mouse.move(x + 20 + 62 * ease, y + height / 2 - 22 * ease)
      await wait(8)
    }
  })
  await page.mouse.up()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await closeDay()
  await click('前往拍卖会')
  await click(/拉开仓库门/)
  await page.locator('.auction-bid-button:enabled').waitFor()
  await ready()
  await shot('auction', 1, async () => {
    await page.locator('.auction-bid-button').click()
    await page.mouse.move(0, 0)
  })
  await open(7, 122, 222860, 82500, 3156500)
  await closeDay()
  await click('前往盲盒店')
  await page.locator('.blind-buy-button:enabled').waitFor()
  await page.getByLabel('盲盒稀有度卡池').selectOption('special')
  await ready()
  await shot('blind', 1, async () => {
    await page.locator('.blind-buy-button').click()
    await page.mouse.move(0, 0)
  })
}

module.exports = {run}
