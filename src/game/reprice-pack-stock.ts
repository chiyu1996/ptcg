import { packProduct } from './catalog'
import { curatedPack } from './pack-catalog'
import type { GameState } from './types'

/** Update reference prices, retaining cash, quantities, manual listings and all past cashflows. */
export function repricePackStock(state: GameState): { state: GameState; changed: boolean } {
  let changed = false
  const stock = Object.fromEntries(Object.entries(state.stock).map(([id, item]) => {
    const pack = curatedPack(item.setId)
    if (item.kind !== 'pack' || !pack || !item.language || !pack.languages.includes(item.language) || id !== `pack:${item.language}:${pack.id}`) return [id, item]
    const current = packProduct({ id: pack.id, name: item.name, language: item.language, cardCount: 0, source: 'curated' })
    if (item.cost === current.cost && item.basePrice === current.basePrice) return [id, item]
    changed = true
    return [id, { ...item, cost: current.cost, basePrice: current.basePrice }]
  }))
  const listings = state.listings.map(l => {
    const item = l.kind === 'product' && l.productId ? stock[l.productId] : undefined
    if (!item || !curatedPack(item.setId) || l.basePrice === item.basePrice) return l
    changed = true
    return { ...l, basePrice: item.basePrice, price: l.price === l.basePrice ? item.basePrice : l.price }
  })
  return { state: changed ? { ...state, stock, listings } : state, changed }
}
