import { displayedCard } from './authenticity'
import { matchesMarket } from './business'
import { ownedAssetCards } from './finance'
import type { GameState, MarketEvent } from './types'

/** Count each copy once overall, even if several published events match it. */
export function marketHoldings(state: GameState, events: MarketEvent[]) {
  const byEvent = new Map<string, number>()
  let total = 0
  if (!events.length) return { total, byEvent }
  for (const card of ownedAssetCards(state)) {
    const shown = displayedCard(card)
    let matched = false
    for (const event of events) {
      if (!matchesMarket(shown, event.target)) continue
      byEvent.set(event.id, (byEvent.get(event.id) ?? 0) + 1)
      matched = true
    }
    if (matched) total++
  }
  return { total, byEvent }
}
