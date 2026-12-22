// Replay the real closing report in a fresh profile without changing the source save.
const fs = require('node:fs')
const assert = require('node:assert/strict')

async function run({ page, shot, wait }) {
  const raw = fs.readFileSync(process.env.TRAILER_SAVE || 'test/long-play/logs/evidence/day-50.json', 'utf8')
  const state = JSON.parse(raw)
  assert.equal(state.day, 51)
  assert.equal(state.pendingDayReport, 50)
  assert.equal(state.history.length, 50)
  await page.evaluate(async raw => {
    const { importSaveSlot, readSaveLibrary } = await import('/src/game/save-slots.ts')
    if (readSaveLibrary().slots.length) throw Error('Expected a fresh recording context')
    importSaveSlot(raw, '晴空镇卡店')
  }, raw)
  await page.reload()
  await page.getByRole('button', {name:/继续游戏/}).click()
  await page.getByRole('button', {name:'游戏统计'}).click()
  await page.getByText('已记录 50 个营业日').waitFor()
  await page.mouse.move(0,0)
  await wait(450)
  console.log('50 天累计结余',await page.locator('.statistics-balance strong').innerText())
  await shot('report',2)
}

module.exports = {run}
