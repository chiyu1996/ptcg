import type { Listing } from './types'

/** Unknown legacy costs stay unknown; never invent profit from a card's valuation. */
export const validCost = (cost: unknown): cost is number => typeof cost === 'number' && Number.isFinite(cost) && cost >= 0 && cost <= 1_000_000_000_000
export const addCardCost = <T extends { costBasis?: number }>(card: T, fee: number): T =>
  card.costBasis === undefined ? card : { ...card, costBasis: Math.round((card.costBasis + fee) * 100) / 100 }

export function blendedCost(a: number | undefined, aQty: number, b: number | undefined, bQty: number) {
  if (!aQty) return b
  if (!bQty) return a
  return a === undefined || b === undefined ? undefined : (a * aQty + b * bQty) / (aQty + bQty)
}

/** Allocate a batch's exact cents by card value, with deterministic rounding. */
export function allocateCardCosts<T extends { value: number; costBasis?: number }>(cards: T[], total: number | undefined): (T & { costBasis?: number })[] {
  if (total === undefined || !cards.length) return cards
  const cents = Math.round(total * 100), weight = cards.reduce((sum, c) => sum + Math.max(1, c.value), 0)
  let used = 0, cumulative = 0
  return cards.map((card, i) => {
    cumulative += Math.max(1, card.value)
    const next = i === cards.length - 1 ? cents : Math.round(cents * cumulative / weight)
    const costBasis = (next - used) / 100
    used = next
    return { ...card, costBasis }
  })
}
export const listingCost = (listing: Listing) => listing.card ? listing.card.costBasis : listing.unitCost

