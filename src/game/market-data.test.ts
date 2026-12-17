import { describe, expect, it } from 'vitest'
import { normalizeMarketGroup } from './market-data'

const product = (id: number, number = '001/187', name = 'Budew') => ({ productId: id, categoryId: 85, groupId: 23909, name, url: `https://www.tcgplayer.com/product/${id}/card`, extendedData: [{ name: 'Number', value: number }, { name: 'Rarity', value: 'Common' }] })
const price = (id: number, marketPrice: number | null = .1, subTypeName = 'Normal') => ({ productId: id, marketPrice, subTypeName })

describe('Japanese market snapshot normalization', () => {
  it('preserves identity and separates foil patterns', () => {
    const quotes = normalizeMarketGroup('SV8a', 23909, { results: [product(1), product(2, '001/187', 'Budew (Mirror Foil)'), product(3, '001/187', 'Budew (Master Ball Pattern)')] }, { results: [price(1), price(2, .76, 'Holofoil'), price(3, 1.3, 'Holofoil')] })
    expect(quotes.map(q => [q.number, q.total, q.variant, q.usd])).toEqual([[1, 187, 'standard', .1], [1, 187, 'mirror', .76], [1, 187, 'master-ball', 1.3]])
  })
  it('rejects another category/group, sealed products, bad numbers and missing market quotes', () => {
    const products = [product(1), { ...product(2), categoryId: 3 }, { ...product(3), groupId: 1 }, product(4, '001/187', 'Budew Booster Box'), product(5, '43003'), product(6)]
    const prices = [price(1), price(2), price(3), price(4), price(5), { ...price(6, null), midPrice: 900 }]
    expect(normalizeMarketGroup('SV8a', 23909, { results: products }, { results: prices }).map(q => q.productId)).toEqual([1])
  })
  it('never substitutes low, mid, zero, negative or non-finite prices', () => {
    for (const bad of [null, 0, -1, NaN, Infinity]) expect(normalizeMarketGroup('SV8a', 23909, { results: [product(1)] }, { results: [{ ...price(1, bad), lowPrice: 5, midPrice: 10 }] })).toEqual([])
  })
  it('keeps distinct finishes and deduplicates repeated rows', () => {
    expect(normalizeMarketGroup('SV8a', 23909, { results: [product(1)] }, { results: [price(1), price(1), price(1, .3, 'Holofoil')] }).map(q => q.finish)).toEqual(['Normal', 'Holofoil'])
  })
  it('fails on malformed source envelopes', () => expect(() => normalizeMarketGroup('SV8a', 23909, '<!doctype html>', {})).toThrow())
})
