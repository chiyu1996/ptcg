import { conditionOf } from './condition'
import type { GameState, OwnedCard } from './types'

export function recordInspection(state: GameState, uid: string, ids: string[]): GameState {
  if (!uid || !Array.isArray(ids) || !ids.length) return state
  const scanned = new Set(ids)
  let changed = false
  function update(card: OwnedCard) {
    if (card.uid !== uid) return card
    const prior = new Set(card.inspectedDefectIds)
    const found = conditionOf(card).defects.filter(d => prior.has(d.id) || scanned.has(d.id)).map(d => d.id)
    if (found.length === prior.size) return card
    changed = true
    return { ...card, inspectedDefectIds: found }
  }
  const business = state.business, weekly = state.weeklyAuction
  const next = { ...state, cards: state.cards.map(update),
    listings: state.listings.map(l => l.card?.uid === uid ? { ...l, card: update(l.card) } : l),
    gradingJobs: state.gradingJobs.map(j => j.card.uid === uid ? { ...j, card: update(j.card) } : j),
    business: business && { ...business, offers: business.offers.map(o => o.card.uid === uid ? { ...o, card: update(o.card) } : o),
      auction: { ...business.auction, cards: business.auction.cards.map(update) } },
    weeklyAuction: weekly && { ...weekly, lots: weekly.lots.map(l => l.card.uid === uid ? { ...l, card: update(l.card) } : l) },
  }
  return changed ? next : state
}
