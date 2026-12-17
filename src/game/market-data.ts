export type PriceVariant = 'standard' | 'mirror' | 'master-ball' | 'poke-ball'
export interface MarketQuote {
  setId: string; number: number; total: number; variant: PriceVariant; finish: string
  usd: number; productId: number; name: string; url: string; rarity: string
}

export function priceVariant(name: string): PriceVariant {
  if (/master\s*ball|マスターボール|大師球|大师球/i.test(name)) return 'master-ball'
  if (/pok[eé]\s*ball|モンスターボール|精靈球|精灵球/i.test(name)) return 'poke-ball'
  if (/mirror|reverse\s*holo|ミラー|反向闪|镜面|鏡面/i.test(name)) return 'mirror'
  return 'standard'
}

interface Product { productId: number; categoryId: number; groupId: number; name: string; url: string; extendedData: { name: string; value: string }[] }
interface Price { productId: number; marketPrice: number | null; subTypeName: string }

/** Pure importer shared by the offline seeder and tests. Category 85 is Japanese, not English. */
export function normalizeMarketGroup(setId: string, groupId: number, products: unknown, prices: unknown): MarketQuote[] {
  const ps = (products as { results?: Product[] })?.results, qs = (prices as { results?: Price[] })?.results
  if (!Array.isArray(ps) || !Array.isArray(qs)) throw new Error('Invalid TCGCSV response')
  const byId = new Map<number, Price[]>()
  for (const q of qs) {
    if (!q || typeof q.marketPrice !== 'number' || !Number.isFinite(q.marketPrice) || q.marketPrice <= 0 || !['Normal', 'Holofoil', 'Reverse Holofoil'].includes(q.subTypeName)) continue
    byId.set(q.productId, [...(byId.get(q.productId) ?? []), q])
  }
  const output = new Map<string, MarketQuote>()
  for (const p of ps) {
    if (!p || p.categoryId !== 85 || p.groupId !== groupId || !Number.isSafeInteger(p.productId) || typeof p.name !== 'string' || !Array.isArray(p.extendedData)) continue
    if (/booster|display|sealed|\bbox\b|\bpack\b|PSA|BGS|CGC|graded|jumbo|oversiz|error|misprint|stamped|\breverse\b(?! holo)/i.test(p.name)) continue
    const printed = p.extendedData.find(e => e.name === 'Number')?.value?.match(/^(\d{1,3})\s*\/\s*(\d{1,3})$/)
    if (!printed || Number(printed[1]) < 1 || Number(printed[2]) < 1 || !/^https:\/\/www\.tcgplayer\.com\/product\/\d+\//.test(p.url)) continue
    const rarity = p.extendedData.find(e => e.name === 'Rarity')?.value ?? ''
    for (const q of byId.get(p.productId) ?? []) {
      const variant = q.subTypeName === 'Reverse Holofoil' && priceVariant(p.name) === 'standard' ? 'mirror' : priceVariant(p.name)
      output.set(`${p.productId}:${q.subTypeName}`, { setId: setId.toUpperCase(), number: Number(printed[1]), total: Number(printed[2]), variant, finish: q.subTypeName, usd: q.marketPrice!, productId: p.productId, name: p.name, url: p.url, rarity })
    }
  }
  return [...output.values()]
}
