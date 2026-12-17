import { afterEach, describe, expect, it, vi } from 'vitest'
import { createGame, gameReducer } from './engine'
import { packProduct } from './catalog'
import { readSave, SAVE_KEY, validateSave } from './storage'
import type { Card, GameState } from './types'

const legacyShop=():GameState=>({...createGame(),supply:undefined})
const vstar = packProduct({ id: 'S12a', name: 'VSTAR 宇宙', language: 'ja', cardCount: 258, source: 'TCGdex' })
const unlock = (s: GameState, setId = 'S12a', id = `unlock-${setId}`) => gameReducer(s, { type: 'UNLOCK_PACK', setId, id })
const cards: Card[] = Array.from({ length: 10 }, (_, i) => ({ id: `S12a-${i}`, localId: String(i), name: '伊布', image: '/images/eevee.webp', setId: 'S12a', setName: 'VSTAR 宇宙', language: 'ja', source: 'TCGdex' }))

describe('paid pack progression', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('charges the next tier once, records a daily expense and grants no stock or sales XP', () => {
    const s = legacyShop(), n = unlock(s)
    expect(n.cash).toBe(4200)
    expect(n.packProgression?.unlocked).toBe(2)
    expect(n.stock).toEqual(s.stock)
    expect(n.xp).toBe(0)
    expect(n.revenue).toBe(0)
    expect(n.finance?.days.at(-1)?.expenses).toBe(800)
    expect(n.ledger[0]).toMatchObject({ kind: 'unlock', amount: -800 })
    expect(unlock(n)).toBe(n)
    expect(unlock(n, 'S12a', 'another-click')).toBe(n)
    expect(validateSave(JSON.parse(JSON.stringify(n)))).toBe(true)
  })
  it('rejects skipped tiers, unknown tiers and insufficient money without side effects', () => {
    const s = legacyShop(), poor = { ...s, cash: 799 }
    expect(unlock(s, 'S8b')).toBe(s)
    expect(unlock(s, 'unknown')).toBe(s)
    expect(unlock(poor)).toBe(poor)
    const exact = unlock({ ...s, cash: 800 })
    expect(exact.cash).toBe(0)
    expect(exact.packProgression?.unlocked).toBe(2)
  })
  it('blocks locked buying and opening, then buys at the authoritative price after unlocking', () => {
    const s = legacyShop()
    expect(gameReducer(s, { type: 'BUY', product: vstar, quantity: 1, id: 'locked-buy' })).toBe(s)
    const injected = { ...s, stock: { ...s.stock, [vstar.id]: { ...vstar, quantity: 1 } } }
    expect(gameReducer(injected, { type: 'OPEN', productId: vstar.id, packs: 1, cards, id: 'locked-open' })).toBe(injected)
    const n = unlock(s)
    const bought = gameReducer(n, { type: 'BUY', product: { ...vstar, cost: 1, basePrice: 1 }, quantity: 2, id: 'buy' })
    expect(bought.cash).toBe(4156)
    expect(bought.stock[vstar.id]).toMatchObject({ quantity: 2, cost: 22, basePrice: 30 })
    const opened = gameReducer(bought, { type: 'OPEN', productId: vstar.id, packs: 1, cards, id: 'open' })
    expect(opened.cards).toHaveLength(10)
    expect(opened.stock[vstar.id].quantity).toBe(1)
  })
  it('rejects removed languages, unselected series and forged product identities', () => {
    const n = unlock(legacyShop())
    const tw = { ...vstar, id: 'pack:zh-tw:S12a', language: 'zh-tw' as const }
    expect(gameReducer(n, { type: 'BUY', product: tw, quantity: 1, id: 'tw' })).toBe(n)
    expect(gameReducer(n, { type: 'BUY', product: { ...vstar, id: 'pack:ja:SV8a' }, quantity: 1, id: 'spoof' })).toBe(n)
    const other = packProduct({ id: 'SV8', name: '超电', language: 'ja', cardCount: 106, source: 'TCGdex' })
    expect(gameReducer(n, { type: 'BUY', product: other, quantity: 1, id: 'other' })).toBe(n)
  })
  it('keeps all earlier tiers available and cannot charge again after saving and reloading', () => {
    let s = { ...legacyShop(), cash: 100000 }
    for (const id of ['S12a', 'S8b', 'SV2a', 'S6a', 'SM11b', 'SM12a']) s = unlock(s, id)
    expect(s.packProgression?.unlocked).toBe(7)
    expect(s.cash).toBe(43300)
    const persisted = JSON.parse(JSON.stringify(s)) as GameState
    expect(unlock(persisted, 'SM12a', 'retry')).toBe(persisted)
    expect(gameReducer(persisted, { type: 'BUY', product: vstar, quantity: 1, id: 'earlier' }).cash).toBe(43278)
    expect(validateSave(persisted)).toBe(true)
  })
  it('migrates legacy packs without erasing assets or granting free progression, and saves the exception', () => {
    const old = legacyShop()
    delete old.packProgression
    old.stock[vstar.id] = { ...vstar, quantity: 1 }
    const storage = new Map([[SAVE_KEY, JSON.stringify(old)]])
    vi.stubGlobal('localStorage', { getItem: (key: string) => storage.get(key), setItem: (key: string, value: string) => storage.set(key, value) })
    const restored = readSave().state
    expect(restored.cash).toBe(old.cash)
    expect(restored.stock).toEqual(old.stock)
    expect(restored.packProgression?.unlocked).toBe(1)
    const opened = gameReducer(restored, { type: 'OPEN', productId: vstar.id, packs: 1, cards, id: 'old-open' })
    expect(opened.cards).toHaveLength(10)
    expect(gameReducer(opened, { type: 'BUY', product: vstar, quantity: 1, id: 'old-buy' })).toBe(opened)
    storage.set(SAVE_KEY, JSON.stringify(opened))
    expect(readSave().state.packProgression).toEqual(opened.packProgression)
    expect(readSave().state.cash).toBe(old.cash)
  })
  it('rejects corrupt unlock progress rather than silently granting tiers', () => {
    for (const packProgression of [null, { unlocked: 0 }, { unlocked: 8 }, { unlocked: 1.5 }, { unlocked: 2, legacyStock: [1] }]) {
      expect(validateSave({ ...legacyShop(), packProgression })).toBe(false)
    }
  })
})
