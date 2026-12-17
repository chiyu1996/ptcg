import { revalueCard } from './valuation'
import { blindPoolPrice, blindTierOf } from './after-hours'
import type { CounterCustomer, GameState, OwnedCard, QueuedCustomer } from './types'

/** Change reference values, never paid amounts, cash or an already negotiated price. */
export function repriceSave(state: GameState): { state: GameState; changed: boolean } {
  let changed = false
  const card = (c: OwnedCard) => {
    const next = revalueCard(c)
    if (next !== c) changed = true
    return next
  }
  const guest = <T extends QueuedCustomer>(g: T): T => ({ ...g, items: g.items?.map(i => i.card ? { ...i, card:card(i.card) } : i) })
  const active = (g?: CounterCustomer) => g ? guest(g) : undefined
  // Preserve the prizes and selling price the player already saw at an older stall.
  const pool = state.blindPool
  const keepStall = pool?.pricingVersion === 2 && pool.tier && !pool.rarityVersion
  const poolCards = keepStall ? pool.cards : pool?.cards.map(card)
  const poolChanged = poolCards?.some((c,i)=>c!==state.blindPool!.cards[i])
  const migrateBlind=state.blindPool&&state.blindPool.pricingVersion!==2
  if(migrateBlind)changed=true
  const r = state.reception
  const next: GameState = { ...state,
    ...(state.pickup?{pickup:{...state.pickup,card:card(state.pickup.card)}}:{}),
    cards:state.cards.map(card),
    listings:state.listings.map(l => { if (!l.card) return l; const repriced=card(l.card); return { ...l, card:repriced, basePrice:repriced.value } }),
    gradingJobs:state.gradingJobs.map(j => ({ ...j, card:card(j.card) })),
    ...(state.weeklyAuction?{weeklyAuction:{...state.weeklyAuction,lots:state.weeklyAuction.lots.map(l=>l.status==='queued'||l.status==='active'?{...l,card:card(l.card)}:l)}}:{}),
    business:state.business ? { ...state.business, offers:state.business.offers.map(o=>({...o,card:card(o.card)})), auction:{...state.business.auction,cards:state.business.auction.cards.map(card)} } : undefined,
    reception:r ? { ...r, queue:r.queue.map(guest), active:active(r.active), completed:r.completed.map(guest), retailQueue:r.retailQueue?.map(guest), retail:active(r.retail), retailCompleted:r.retailCompleted?.map(guest) } : undefined,
    blindPool:state.blindPool && poolCards ? { ...state.blindPool, cards:poolCards, pricingVersion:2, price:poolChanged||migrateBlind ? blindPoolPrice(poolCards,blindTierOf({...state.blindPool,cards:poolCards}).returnRate) : state.blindPool.price } : undefined,
  }
  return { state:changed ? next : state, changed }
}
