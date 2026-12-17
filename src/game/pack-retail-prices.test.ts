import { legacyWithPacks } from './shelf-fixture'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { packProduct, STARTER_SET } from './catalog'
import { CURATED_PACKS } from './pack-catalog'
import { packPriceReference, PACK_JPY_CNY, PACK_USD_CNY } from './pack-price-reference'
import { repricePackStock } from './reprice-pack-stock'
import { readSave, SAVE_KEY, validateSave } from './storage'

describe('retail-scale packs and honest reference prices', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('uses per-pack retail prices separately from procurement and unlock fees', () => {
    const expected = [[18,24],[22,30],[28,38],[35,48],[80,110],[195,260],[600,800]]
    expect(CURATED_PACKS.map(p => [p.cost,p.retail])).toEqual(expected)
    expect(CURATED_PACKS.map(p => p.cost)).toEqual([...CURATED_PACKS.map(p => p.cost)].sort((a,b) => a-b))
    for (const [i, p] of CURATED_PACKS.entries()) for (const language of p.languages) {
      const product = packProduct({ ...STARTER_SET, id:p.id, language })
      expect([product.cost,product.basePrice]).toEqual(expected[i])
      expect(product.basePrice).toBeGreaterThan(product.cost)
    }
    expect(packProduct({...STARTER_SET,id:'SV4a'})).toMatchObject({cost:20,basePrice:28})
    expect(packProduct({...STARTER_SET,id:'SV8'})).toMatchObject({cost:10,basePrice:15})
  })
  it('distinguishes verified release anchors, overseas market quotes and missing language coverage', () => {
    const first = packPriceReference('sv8a','ja')
    expect(first.matching[0]).toMatchObject({amount:550,currency:'JPY',basis:'release'})
    expect(550 * PACK_JPY_CNY).toBeCloseTo(23.39, 2)
    expect(packPriceReference('SV8a','zh-tw').matching[0]).toMatchObject({amount:159,currency:'TWD'})
    expect(packPriceReference('SV2a','ja').matching[0].amount).toBe(290)
    expect(packPriceReference('S12a','ja').estimated).toBe(true)
    expect(packPriceReference('S6a','zh-tw')).toMatchObject({estimated:true,collector:true})
    const old = packPriceReference('SM12a','ja')
    expect(old.matching[0]).toMatchObject({amount:119.97,currency:'USD',basis:'market'})
    expect(119.97 * PACK_USD_CNY).toBeCloseTo(800.58, 2)
  })
  it('updates stale inventory and default listings exactly once without refunding past purchases or overwriting manual prices', () => {
    const source = legacyWithPacks(), id='pack:ja:SV8a'
    const old = {...source,stock:{...source.stock,[id]:{...source.stock[id],cost:120,basePrice:180}},listings:[
      {...source.listings[0],price:180,basePrice:180},
      {...source.listings[0],id:'manual',price:51,basePrice:180},
    ]}
    const result = repricePackStock(old), s=result.state
    expect(result.changed).toBe(true)
    expect(s.stock[id]).toMatchObject({cost:18,basePrice:24,quantity:11})
    expect(s.listings.map(l=>[l.basePrice,l.price])).toEqual([[24,24],[24,51]])
    expect(s.cash).toBe(old.cash)
    expect(s.ledger).toBe(old.ledger)
    expect(s.finance).toBe(old.finance)
    expect(s.cards).toBe(old.cards)
    expect(s.packProgression).toBe(old.packProgression)
    expect(repricePackStock(s)).toEqual({state:s,changed:false})
    expect(repricePackStock(s).state).toBe(s)
    expect(old.stock[id].cost).toBe(120)
  })
  it('migrates a real saved shop on load and preserves the new prices on subsequent reloads', () => {
    const old=legacyWithPacks(),id='pack:ja:SV8a'
    old.stock[id]={...old.stock[id],cost:60,basePrice:90}
    old.listings[0]={...old.listings[0],basePrice:90,price:90}
    const store=new Map([[SAVE_KEY,JSON.stringify(old)]])
    vi.stubGlobal('localStorage',{getItem:(k:string)=>store.get(k),setItem:(k:string,v:string)=>store.set(k,v)})
    const first=readSave()
    expect(first.state.stock[id]).toMatchObject({cost:18,basePrice:24})
    expect(first.state.listings).toHaveLength(0)
    expect(first.state.stock[id].quantity).toBe(15)
    expect(first.warning).toContain('卡包')
    expect(validateSave(first.state)).toBe(true)
    store.set(SAVE_KEY,JSON.stringify(first.state))
    const second=readSave()
    expect(second.state.cash).toBe(old.cash)
    expect(second.state.stock).toEqual(first.state.stock)
    expect(second.warning).toBeUndefined()
  })
})
