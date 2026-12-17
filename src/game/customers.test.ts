import { withSingles } from './shelf-fixture'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { gameReducer } from './engine'
import { readSave, SAVE_KEY, validateSave } from './storage'
import type { GameAction } from './types'

const visit = (id: string, roll = 0): GameAction => ({ type: 'CUSTOMER_VISIT', id, listingId: 'single-0', customer: 0, roll })

describe('visible customer purchases', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('checks out one item and records the named customer with the actual price', () => {
    const s = withSingles()
    const next = gameReducer(s, visit('customer-1'))
    expect(next.cash).toBe(s.cash + s.listings[0].price)
    expect(next.listings).toHaveLength(0)
    expect(next.revenue).toBe(s.listings[0].price)
    expect(next.xp).toBe(s.listings[0].price)
    expect(next.customerVisits).toEqual([expect.objectContaining({ id: 'customer-1', purchased: true, amount: s.listings[0].price, customer: 0, name: s.listings[0].name })])
    expect(next.ledger[0].text).toContain('小晴')
    expect(gameReducer(next, visit('customer-1'))).toBe(next)
  })

  it('records a price rejection without changing cash or inventory', () => {
    const s = withSingles()
    s.listings[0].price = s.listings[0].basePrice * 10
    const next = gameReducer(s, visit('price-rejected', .5))
    expect(next.cash).toBe(s.cash)
    expect(next.listings).toEqual(s.listings)
    expect(next.customerVisits?.[0]).toMatchObject({ purchased: false, amount: 0 })
  })

  it('rejects missing listings, invalid customers and attempts beyond the daily visit budget', () => {
    const s = withSingles()
    expect(gameReducer(s, { ...visit('missing'), listingId: 'missing' } as GameAction)).toBe(s)
    expect(gameReducer(s, { ...visit('invalid'), customer: 999 } as GameAction)).toBe(s)
    let next = s
    for (let i = 0; i < 1; i++) next = gameReducer(next, visit(`attempt-${i}`, .999))
    expect(next.customerVisits).toHaveLength(1)
    expect(gameReducer(next, visit('over-budget'))).toBe(next)
  })

  it('daily close includes earlier checkouts exactly once and leaves remaining inventory untouched', () => {
    const s = withSingles()
    const live = gameReducer(s, visit('live-sale'))
    const closed = gameReducer(live, { type: 'NEXT_DAY', id: 'close', rolls: [0] })
    const fast = gameReducer(s, { type: 'NEXT_DAY', id: 'fast', rolls: [0] })
    expect(closed.cash).toBe(live.cash)
    expect(closed.revenue).toBe(live.revenue)
    expect(fast.cash).toBe(s.cash)
    expect(fast.revenue).toBe(0)
    expect(closed.history[0]).toMatchObject({ revenue: live.revenue, units: 1, customers: 1 })
    expect(closed.listings).toEqual(live.listings)
    expect(closed.customerVisits).toEqual([])
    expect(gameReducer(closed, { type: 'NEXT_DAY', id: 'close', rolls: [0] })).toBe(closed)
  })

  it('closing after rejected visits does not reroll the same visitors', () => {
    const s = withSingles()
    s.listings = [s.listings[0]]
    let live = s
    for (let i = 0; i < 1; i++) live = gameReducer(live, visit(`no-buy-${i}`, .999))
    const closed = gameReducer(live, { type: 'NEXT_DAY', id: 'close-rejections', rolls: [0] })
    expect(closed.cash).toBe(s.cash)
    expect(closed.history[0]).toMatchObject({ revenue: 0, units: 0, customers: 1 })
  })

  it('cannot replay a customer checkout after the general action history expires', () => {
    const sold = gameReducer(withSingles(), visit('old-customer'))
    const trimmed = { ...sold, processed: [] }
    expect(gameReducer(trimmed, visit('old-customer'))).toBe(trimmed)
  })

  it('checks the current shelf price and cannot sell a removed or sold-out item', () => {
    const s = withSingles()
    const repriced = gameReducer(s, { type: 'REPRICE', listingId: 'single-0', price: 230, id: 'price' })
    const sold = gameReducer(repriced, visit('updated-price'))
    expect(sold.customerVisits?.[0].amount).toBe(230)
    const removed = gameReducer(s, { type: 'UNLIST', listingId: 'single-0', id: 'removed' })
    expect(gameReducer(removed, visit('late-customer'))).toBe(removed)
    const lastItem = { ...s, listings: [{ ...s.listings[0], quantity: 1 }] }
    const soldOut = gameReducer(lastItem, visit('last-item'))
    expect(soldOut.listings).toHaveLength(0)
    expect(gameReducer(soldOut, visit('oversell'))).toBe(soldOut)
  })

  it('persists completed visits and still accepts old saves without visitor data', () => {
    const s = withSingles()
    expect(validateSave(s)).toBe(true)
    const live = gameReducer(s, visit('saved-customer'))
    expect(validateSave(live)).toBe(true)
    const storage = new Map([[SAVE_KEY, JSON.stringify(live)]])
    vi.stubGlobal('localStorage', { getItem: (key: string) => storage.get(key), setItem: (key: string, value: string) => storage.set(key, value) })
    const restored = readSave().state
    expect(restored.customerVisits).toEqual(live.customerVisits)
    expect(gameReducer(restored, visit('saved-customer'))).toBe(restored)
    expect(validateSave({ ...s, customerVisits: [{ id: 'bad' }] })).toBe(false)
  })
})
