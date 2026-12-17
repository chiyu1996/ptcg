import { afterEach, describe, expect, it, vi } from 'vitest'
import { createGame, gameReducer } from './engine'
import { readSave, SAVE_KEY, validateSave } from './storage'
import { cardValue, gradedCardValue, ownCard } from './valuation'
import { PRICING_REVISION } from './market-prices'
import type { Card, OwnedCard } from './types'

const source: Card = { id:'SV8a-217', localId:'217', number:'217/187', name:'ブラッキーex', language:'ja', setId:'SV8a', setName:'SV8a', image:'/images/eevee.webp', source:'TCGdex' }
function visitCards(value: unknown, visit: (c: OwnedCard) => void) {
  if (!value || typeof value !== 'object') return
  if ('uid' in value && 'value' in value && 'localId' in value) visit(value as OwnedCard)
  for (const child of Object.values(value)) if (typeof child === 'object') visitCards(child, visit)
}
describe('rarity/popularity save migration', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('reprices every live card copy once, preserving money, promises, grades and historical records', () => {
    let game = createGame()
    game.cards = [ownCard(source,'owned',1), { ...ownCard(source,'graded',1), grade:10, gradingAgency:'PSA' }]
    const listed = ownCard(source,'listed',1)
    game.listings.push({ id:'custom-listing', kind:'card', card:listed, quantity:1, name:listed.name, price:777, basePrice:888 })
    game.gradingJobs.push({ id:'pending', card:ownCard(source,'pending',1), grade:10, dueDay:3, agency:'CCIC' })
    game = gameReducer(game, { type:'PREPARE_BUSINESS', pool:[source], rolls:[.5], id:'business' })
    game = gameReducer(game, { type:'PREPARE_RECEPTION', id:'reception' })
    game = gameReducer(game, { type:'PREPARE_BLIND_POOL', pool:[source], rolls:[.5], id:'blind' })
    // This fixture represents the twelve PSA slabs present in pre-grid saves.
    delete game.blindPool!.layout
    game.blindPool!.cards=game.blindPool!.cards.slice(0,12).map(card=>({...card,gradingAgency:'PSA'}))
    game.blindPool!.drawn=[game.blindPool!.cards[0].uid]
    game.cards.push(structuredClone(game.blindPool!.cards[0]))
    game.day=2
    game.reception!.day=2
    visitCards(game, c => { c.value = 99999; c.pricingRevision='market-v1:2026-10-23'; c.priceHistory=[{day:1,value:123}] })
    game.blindPool!.price = Math.round(99999 * .65)
    delete game.blindPool!.pricingVersion
    delete game.blindPool!.tier
    delete game.blindPool!.seed
    expect(validateSave(game)).toBe(true)
    const before = structuredClone(game)
    const storage = new Map([[SAVE_KEY, JSON.stringify(game)]])
    vi.stubGlobal('localStorage', { getItem:(k:string)=>storage.get(k), setItem:(k:string,v:string)=>storage.set(k,v) })
    const result = readSave(), migrated = result.state
    expect(result.warning).toContain('稀有度与人气')
    expect(validateSave(migrated)).toBe(true)
    visitCards(migrated, c => {
      expect(c.pricingRevision).toBe(PRICING_REVISION)
      expect(c.value).toBe(c.grade ? gradedCardValue(c,c.grade,c.gradingAgency) : cardValue(c))
    })
    expect(migrated.cash).toBe(before.cash)
    expect(migrated.revenue).toBe(before.revenue)
    expect(migrated.ledger).toEqual(before.ledger)
    expect(migrated.history).toEqual(before.history)
    expect(migrated.finance!.days.find(d=>d.day===1)).toEqual(before.finance!.days.find(d=>d.day===1))
    expect(migrated.cards[0].priceHistory!.find(p=>p.day===1)?.value).toBe(123)
    expect(migrated.listings.at(-1)?.price).toBe(777)
    expect(migrated.business?.offers.map(o=>o.asking)).toEqual(before.business?.offers.map(o=>o.asking))
    expect(migrated.business?.auction.currentBid).toBe(before.business?.auction.currentBid)
    expect(migrated.cards.find(c=>c.uid==='graded')?.grade).toBe(10)
    expect(migrated.blindPool?.drawn).toEqual(before.blindPool?.drawn)
    storage.set(SAVE_KEY,JSON.stringify(migrated))
    expect(readSave().state).toEqual(migrated)
    expect(readSave().warning).toBeUndefined()
  })
})
