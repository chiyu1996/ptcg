import { withSingles } from './shelf-fixture'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createGame, gameReducer } from './engine'
import { conditionOf } from './condition'
import { packProduct, STARTER_SET } from './catalog'
import type { Card } from './types'
import { importSave, parseSave, readSave, SAVE_KEY, validateSave } from './storage'

describe('save boundary', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('accepts a JSON round-trip of a real save', () => expect(validateSave(JSON.parse(JSON.stringify(createGame())))).toBe(true))
  it('preserves a level-seven visit without multiplying the same physical card', () => {
    const game = withSingles(20)
    game.xp = 60000
    const visited = gameReducer(game, { type: 'CUSTOMER_VISIT', listingId: game.listings[0].id, customer: 0, roll: 0, id: 'max-level-sale' })
    expect(visited.customerVisits?.[0].limit).toBe(1)
    expect(validateSave(JSON.parse(JSON.stringify(visited)))).toBe(true)
  })
  it('rejects negative money, invalid collections and incompatible versions', () => {
    for (const bad of [null, {}, { ...createGame(), cash: -1 }, { ...createGame(), version: 2 }, { ...createGame(), cards: [null] }, { ...createGame(), stock: { a: { quantity: -1 } } }, { ...createGame(), history: [null] }]) expect(validateSave(bad)).toBe(false)
  })
  it('backs up malformed JSON before a new save can overwrite it', () => {
    const raw = '{"version":1,"cash":5200,broken'
    const storage = new Map([[SAVE_KEY, raw]])
    vi.stubGlobal('localStorage', { getItem: (key: string) => storage.get(key), setItem: (key: string, value: string) => storage.set(key, value) })
    const result = readSave()
    expect(storage.get(`${SAVE_KEY}-recovery`)).toBe(raw)
    expect(result.warning).toContain('备份')
    expect(result.state.cash).toBe(5000)
  })
  it('adds stable condition to legacy cards everywhere without changing completed grades or money', () => {
    const card: Card = { id: 'SV8a-223', localId: '223', name: 'Eevee', image: '/images/eevee.webp', setId: 'SV8a', setName: 'SV8a', language: 'ja', source: 'TCGdex' }
    const game = gameReducer(createGame(), { type: 'OPEN', productId: packProduct(STARTER_SET).id, packs: 1, cards: Array(10).fill(card), id: 'legacy' })
    game.cards.forEach(c => delete c.condition)
    game.cards[0].grade = 10
    const listed = game.cards.pop()!
    game.listings.push({ id: 'old-listed', kind: 'card', card: listed, name: listed.name, quantity: 1, price: 200, basePrice: 200 })
    game.gradingJobs.push({ id: 'old-pending', card: game.cards.pop()!, dueDay: 2, grade: 10 })
    const storage = new Map([[SAVE_KEY, JSON.stringify(game)]])
    vi.stubGlobal('localStorage', { getItem: (key: string) => storage.get(key), setItem: (key: string, value: string) => storage.set(key, value) })
    const restored = readSave().state
    expect(restored.cash).toBe(game.cash)
    expect(restored.cards[0].grade).toBe(10)
    expect(restored.cards.every(c => c.condition)).toBe(true)
    expect(restored.listings.at(-1)!.card!.condition).toEqual(conditionOf(listed))
    expect(restored.gradingJobs[0].card.condition).toBeDefined()
    expect(readSave().state).toEqual(restored)
  })
  it('rejects corrupt condition instead of silently rerolling it', () => {
    const game = createGame()
    const bad = { uid: 'bad', id: 'a', localId: '1', name: 'A', image: 'a.webp', setId: 'A', language: 'ja', value: 12, condition: { version: 1, defects: [{ x: NaN }] } }
    expect(validateSave({ ...game, cards: [bad] })).toBe(false)
  })
  it('imports an exported browser save with migrations and backs up the current shop first',()=>{
    const previous=createGame(),incoming={...createGame(),day:9,cash:2468,xp:3000,revenue:3000}
    delete incoming.resident
    const storage=new Map([[SAVE_KEY,JSON.stringify(previous)]])
    vi.stubGlobal('localStorage',{getItem:(key:string)=>storage.get(key)??null,setItem:(key:string,value:string)=>storage.set(key,value)})
    const imported=importSave(JSON.stringify(incoming),previous)
    expect(imported.state).toMatchObject({day:9,cash:2468,xp:3000,resident:{introducedLevel:3,debt:0,lastRentDay:7}})
    expect(JSON.parse(storage.get(`${SAVE_KEY}-before-import`)!)).toEqual(previous)
    expect(readSave().state).toEqual(imported.state)
    expect(parseSave(JSON.stringify(incoming)).state).toEqual(imported.state)
  })
  it('does not overwrite the shop when import validation or its backup fails',()=>{
    const current=createGame(),storage=new Map([[SAVE_KEY,JSON.stringify(current)]])
    vi.stubGlobal('localStorage',{getItem:(key:string)=>storage.get(key),setItem:()=>{throw new Error('disk full')}})
    for(const raw of ['bad JSON','{}',JSON.stringify({...current,cash:-1})])expect(()=>importSave(raw,current)).toThrow()
    expect(storage.get(SAVE_KEY)).toBe(JSON.stringify(current))
    expect(()=>importSave(JSON.stringify({...current,cash:123}),current)).toThrow('disk full')
    expect(storage.get(SAVE_KEY)).toBe(JSON.stringify(current))
  })
})
