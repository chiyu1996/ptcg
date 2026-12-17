import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { normalizeMarketGroup } from '../src/game/market-data.ts'

const groups = [['SV8a',23909],['SV2a',23599],['S12a',23645],['S8b',23644],['S6a',23637],['SM11b',23706],['SM12a',23709]]
const root = new URL('../', import.meta.url)
const cache = new URL('.cache/market-research/', root)
await mkdir(cache, { recursive: true })
const headers = { 'User-Agent': 'PokeMart-LocalSimulator/1.0.0' }
const offline = process.argv.includes('--cached')
async function get(file, url, refresh = false) {
  if (!refresh || offline) {
    try { return await readFile(new URL(file, cache), 'utf8') } catch { /* Download missing cache only. */ }
  }
  if (offline) throw new Error(`Missing cached file: ${file}`)
  await new Promise(resolve => setTimeout(resolve, 120))
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(30000) })
  if (!response.ok) throw new Error(`${response.status} ${url}`)
  const body = await response.text()
  if (file.endsWith('.json')) JSON.parse(body)
  await writeFile(new URL(`${file}.tmp`, cache), body)
  await rename(new URL(`${file}.tmp`, cache), new URL(file, cache))
  return body
}
// TCGCSV publishes once a day. Keep an import manifest so partial refreshes cannot mix days.
const asOf = (await get('updated.txt','https://tcgcsv.com/last-updated.txt',true)).trim()
if (!Number.isFinite(Date.parse(asOf))) throw new Error('Invalid market date')
let manifest
try { manifest = JSON.parse(await readFile(new URL('manifest.json',cache),'utf8')) } catch { /* Initial import. */ }
if (offline && manifest?.asOf !== asOf) throw new Error('Cached files are not a verified complete same-day import; run without --cached')
const refresh = !offline && manifest?.asOf !== asOf
const quotes = []
for (const [setId, groupId] of groups) {
  const base = `https://tcgcsv.com/tcgplayer/85/${groupId}`
  const products = JSON.parse(await get(`${setId.toLowerCase()}-products.json`,`${base}/products`,refresh))
  const prices = JSON.parse(await get(`${setId.toLowerCase()}-prices.json`,`${base}/prices`,refresh))
  const normalized = normalizeMarketGroup(setId,groupId,products,prices)
  if (normalized.length < 30) throw new Error(`Incomplete market group ${setId}; existing snapshot retained`)
  quotes.push(...normalized)
}
const fx = JSON.parse(await get('fx-usd.json','https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.min.json',!offline))
if (!/^\d{4}-\d{2}-\d{2}$/.test(fx.date) || !Number.isFinite(fx.usd?.cny) || fx.usd.cny <= 0) throw new Error('Invalid USD/CNY exchange rate')
const snapshot = { asOf, source:'TCGplayer via TCGCSV', categoryId:85, fx:{date:fx.date,usdCny:fx.usd.cny,source:'https://github.com/fawazahmed0/exchange-api'}, groups:groups.map(([setId,groupId])=>({setId,groupId})), quotes }
const target = new URL('src/data/market-prices.json',root)
await writeFile(new URL('src/data/market-prices.json.tmp',root),JSON.stringify(snapshot)+'\n')
await rename(new URL('src/data/market-prices.json.tmp',root),target)
await writeFile(new URL('manifest.json',cache),JSON.stringify({asOf}))
console.log(JSON.stringify({asOf,fx:snapshot.fx,quotes:quotes.length,groups:groups.length}))
