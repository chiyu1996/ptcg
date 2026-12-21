const { performance } = require('node:perf_hooks')

async function run({ page, shot, wait, root }) {
  const button = name => page.getByRole('button', { name, exact: typeof name === 'string' }).first()
  const click = name => button(name).click()
  const ready = async () => {
    await page.waitForFunction(() => {
      const visible = element => element.getClientRects().length > 0
      return ![...document.querySelectorAll('.missing-image, .card-art-loading')].some(visible)
        && [...document.images].filter(visible).every(img => img.complete && img.naturalWidth)
    }, undefined, { timeout: 8000 })
  }
  // Use wall-clock cues so the flip stays in sync even if recording lowers the frame rate.
  const take = (name, seconds, action) => shot(name, seconds, async () => {
    const start = performance.now()
    const elapsed = () => performance.now() - start
    const cue = async ms => { if (ms > elapsed()) await wait(ms - elapsed()) }
    const log = label => console.log(name, Math.round(elapsed()), label)
    await action(cue, log)
  })
  const glide = async (x1, y1, x2, y2, duration) => {
    const start = performance.now()
    while (true) {
      const t = Math.min(1, (performance.now() - start) / duration)
      const f = (1 - Math.cos(t * Math.PI)) / 2
      await page.mouse.move(x1 + (x2 - x1) * f, y1 + (y2 - y1) * f)
      if (t === 1) return
      await wait(8)
    }
  }

  await click('新建游戏')
  // Seed only this disposable save, leaving all transactions and outcomes to the game.
  await page.evaluate(() => {
    const uuid = crypto.randomUUID.bind(crypto)
    let calls = 0
    crypto.randomUUID = () => {
      if (++calls !== 2) return uuid()
      delete crypto.randomUUID
      return 'd9a814de-cb30-4191-ab04-871c709d9213'
    }
  })
  await click('开始经营')
  await page.locator('.morning-open-sign:enabled').click({ timeout: 30000 })
  await click(/拆第一盒/)
  await click('打开一盒')
  await click('关闭开包结果')
  await click('查看收藏册')
  await click('理货与预约')
  await click(/上架 .*张/)
  await page.keyboard.press('Escape')
  await click(/与顾客交易第/)
  await page.locator('.counter-quote-tools button:enabled').first().waitFor()
  await ready()
  await wait(450)
  await take('sell', 4, async (cue, log) => {
    await cue(800)
    await click('+10%')
    log('加价 ' + await page.getByLabel('柜台报价').inputValue())
    await cue(2160)
    await click(/提出报价/)
    await page.locator('.trade-profit-toast').waitFor()
    log(await page.locator('.trade-profit-toast strong').innerText())
    await ready()
  })

  await page.locator('.character-negotiating').waitFor()
  await click(/与顾客交易第/)
  await button('放大检查卡牌').waitFor()
  await page.locator('.mentor-appraisal').first().waitFor()
  await ready()
  await wait(400)
  await take('seller', 4, async (cue, log) => {
    const name = await page.locator('.trade-item-name h2').innerText()
    const price = await page.locator('.paper-price strong').innerText()
    const quote = await page.locator('.trade-facts dd').first().innerText()
    log({name, price, quote})
    require('node:fs').writeFileSync(root+'/sale.json', JSON.stringify({name, price, quote}))
    await cue(2250)
    await click('放大检查卡牌')
    await page.locator('.card-3d-solid').waitFor()
    log('放大检查')
    await ready()
    log('图片就绪')
    const src = await page.locator('.card-3d-front .reversed-print img.card-image').first().getAttribute('src')
    const url = new URL(src, page.url()).searchParams.get('url')
    const {createBundledArt} = await import('../../server/bundled-art.mjs')
    const art = await createBundledArt('public/card-art')(url.replace('/low.webp', '/high.webp'))
    require('node:fs').writeFileSync(root+'/seller.webp', art.buffer)
  })

  await page.locator('.card-3d-scene').press('Home')
  await wait(420)
  const card = await page.locator('.card-3d-solid').boundingBox()
  const x = card.x + card.width / 2, y = card.y + card.height / 2
  await take('inspect', 6, async (cue, log) => {
    await cue(100)
    // Follow the mirrored name and digits on the seller's first card.
    await page.locator('.card-3d-front .reversed-print').waitFor()
    const tx = x + card.width * .23, ty = y - card.height * .444
    await glide(x, y, tx, ty, 850)
    await cue(1050)
    await page.mouse.wheel(0, -90)
    await glide(tx, ty, x - card.width * .085, ty, 1400)
    log('检查正面镜像印刷')
    await cue(3300)
    await page.locator('.card-inspector .accuse-seller').click()
    await cue(3880)
    await page.locator('input[value="mirror"]').check()
    log('选中正面整张镜像')
    await cue(5050)
    await click('确认指认')
    await page.locator('.card-inspector .accusation-result').waitFor()
    log('确认假卡')
    await ready()
  })

  await page.keyboard.press('Escape')
  await button(/与卖家对质/).waitFor()
  await ready()
  await wait(240)
  await take('bust', 3, async (cue, log) => {
    await cue(230)
    await click(/与卖家对质/)
    await page.locator('.counterfeit-admission').waitFor()
    log('承认假卡')
    await cue(1370)
    await click(/报警/)
    await page.locator('.police-response').waitFor()
    await ready()
    log('警方到场')
  })
}

module.exports = { run }
