import { describe, expect, it } from 'vitest'
import { cardValue, ownPackCard, revalueCard } from './valuation'
import { PRICING_REVISION } from './market-prices'
import type { Card } from './types'

const card: Card = { id:'SV8a-217', localId:'217', name:'ブラッキーex', image:'/images/eevee.webp', setId:'SV8a', setName:'SV8a', language:'ja', source:'TCGdex' }
describe('owned-card rarity prices', () => {
  it('does not change ungraded circulation prices based on simulated wear', () => {
    const a=ownPackCard(card,'one',1), b=ownPackCard(card,'two',1)
    expect(a.condition).not.toEqual(b.condition)
    expect(a.value).toBe(cardValue(card))
    expect(a.value).toBe(b.value)
    expect(a.authenticity?.counterfeit).toBe(false)
  })
  it('migrates old base prices once while preserving identity and defects', () => {
    const owned={...ownPackCard(card,'legacy',1),value:37,pricingRevision:undefined}
    const repriced=revalueCard(owned)
    expect(repriced.value).toBe(625)
    expect(repriced.condition).toBe(owned.condition)
    expect(repriced.uid).toBe('legacy')
    expect(repriced.pricingRevision).toBe(PRICING_REVISION)
    expect(revalueCard(repriced)).toBe(repriced)
  })
})
