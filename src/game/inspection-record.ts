import { conditionOf } from './condition'
import { addCardCost } from './cost-basis'
import { classifyPullCard, type PullTierId } from './pull-rates'
import { featureUnlocked } from './unlocks'
import { packInspectionFees } from '../data/balance/trading.json'
import type { GameState, OwnedCard } from './types'

export const PACK_INSPECTION_FEES: Readonly<Record<PullTierId, number>> = packInspectionFees

// A manual check can miss marks. Paid inspection can still reveal them.
export function fullyInspected(card: OwnedCard) {
  const ids = card.inspectedDefectIds
  return ids !== undefined && conditionOf(card).defects.every(d => ids.includes(d.id))
}

export function inspectPackCards(state: GameState, uids: string[], total: number) {
  if (!featureUnlocked(state,'packInspection') || !Array.isArray(uids) || !uids.length ||
      uids.length > state.cards.length || !Number.isSafeInteger(total) || total<=0 || total>state.cash) return
  const selected = new Set(uids)
  if (selected.size!==uids.length) return
  const targets = state.cards.filter(card=>selected.has(card.uid))
  if (targets.length!==uids.length) return
  let cost = 0
  const updates = new Map<string, OwnedCard>()
  for (const card of targets) {
    if (card.openingBatch!==state.packsOpened || card.acquiredDay!==state.day ||
        card.grade || card.fakeSlab || fullyInspected(card)) return
    const fee = PACK_INSPECTION_FEES[classifyPullCard(card).tier]
    cost += fee
    const inspectedDefectIds = conditionOf(card).defects.map(d=>d.id)
    updates.set(card.uid, addCardCost({...card,inspectedDefectIds},fee))
  }
  if (cost!==total) return
  return { cards:state.cards.map(card=>updates.get(card.uid)??card), cash:state.cash-cost }
}

export function recordInspection(state: GameState, uid: string, ids: string[]): GameState {
  if (!uid || !Array.isArray(ids)) return state
  const scanned = new Set(ids)
  let changed = false
  function update(card: OwnedCard) {
    if (card.uid !== uid) return card
    const prior = new Set(card.inspectedDefectIds)
    const found = conditionOf(card).defects.filter(d => prior.has(d.id) || scanned.has(d.id)).map(d => d.id)
    // Only an explicit two-face report ([]) can start a record without a valid discovery.
    if (found.length === prior.size && (ids.length || card.inspectedDefectIds !== undefined)) return card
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
