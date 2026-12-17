const { performance } = require('node:perf_hooks')

async function run({ page, shot, wait }) {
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
  await page.keyboard.press('Escape')
  await click('查看收藏册')
  await click('理货与预约')
  await click(/上架 .*张 · 回柜台/)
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
    log(await page.locator('.paper-price').innerText())
    await cue(2250)
    await click('放大检查卡牌')
    await page.locator('.card-3d-solid').waitFor()
    log('放大检查')
    await ready()
    log('图片就绪')
  })

  const card = await page.locator('.card-3d-solid').boundingBox()
  const x = card.x + card.width / 2, y = card.y + card.height / 2
  await take('inspect', 5, async (cue, log) => {
    await cue(100)
    // Drag the actual viewer from its initial (-8, -18) pose to a flat back view.
    await page.mouse.move(x - 160, y + 20)
    await page.mouse.down()
    await glide(x - 160, y + 20, x + 170, y, 760)
    await page.mouse.up()
    await page.locator('.card-3d-solid[data-visible-face="back"]').waitFor()
    log('翻背')
    const mark = await page.locator('.card-3d-back [data-defect-id="mentor-spot"]').boundingBox()
    const tx = mark.x + mark.width / 2, ty = mark.y + mark.height / 2
    await cue(1050)
    await glide(x + 170, y, tx, ty, 1100)
    await page.locator('.card-inspector .mark-jump').filter({ hasText: '污点' }).first().waitFor()
    log('污点 ' + [Math.round(tx), Math.round(ty)])
    await cue(2390)
    await page.mouse.wheel(0, -90)
    await cue(3300)
    await page.locator('.card-inspector .mentor-appraisal button').click()
    await page.locator('.card-inspector .mentor-appraisal[data-checked="true"]').waitFor()
    log('确认假卡')
    await ready()
  })

  await page.keyboard.press('Escape')
  await button(/指出假卡/).waitFor()
  await ready()
  await wait(240)
  await take('bust', 3, async (cue, log) => {
    await cue(230)
    await click(/指出假卡/)
    await page.locator('.counterfeit-admission').waitFor()
    log('承认假卡')
    await cue(1370)
    await click(/报警/)
    await page.locator('.police-officer').waitFor()
    await ready()
    log('警方到场')
  })
}

module.exports = { run }
