import { revalueCard } from './valuation'
import { syncGradedListings } from './shopping'
import { blindPoolPrice, blindReturnRate } from './after-hours'
import type { BlindPool, CounterCustomer, GameState, OwnedCard, QueuedCustomer } from './types'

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
  const repriceStall=(pool:BlindPool):BlindPool=>{
    if(pool.rankVersion===1||pool.pricingVersion===2&&pool.tier&&!pool.rarityVersion)return pool
    const cards=pool.cards.map(card)
    if(pool.pricingVersion===2&&cards.every((c,i)=>c===pool.cards[i]))return pool
    changed=true
    return {...pool,cards,pricingVersion:2,price:blindPoolPrice(cards,blindReturnRate({...pool,cards}))}
  }
  const r = state.reception
  const next: GameState = { ...state,
    ...(state.collectorBoard?{collectorBoard:{...state.collectorBoard,pending:state.collectorBoard.pending.map(payment=>({...payment,card:card(payment.card)}))}}:{}),
    ...(state.pickup?{pickup:{...state.pickup,card:card(state.pickup.card)}}:{}),
    cards:state.cards.map(card),
    listings:state.listings.map(l => {
      if (!l.card) return l
      const repriced = card(l.card)
      // Retain the old ticket's reference until we can distinguish an override from a default.
      const basePrice = (l.card.grade || l.card.fakeSlab) && !l.consignment ? l.basePrice : repriced.value
      return { ...l, card:repriced, basePrice }
    }),
    ...(state.commissions?{commissions:{...state.commissions,jobs:state.commissions.jobs.map(job=>({...job,card:card(job.card)}))}}:{}),
    gradingJobs:state.gradingJobs.map(j => ({ ...j, card:card(j.card) })),
    ...(state.weeklyAuction?{weeklyAuction:{...state.weeklyAuction,lots:state.weeklyAuction.lots.map(l=>l.status==='queued'||l.status==='active'?{...l,card:card(l.card)}:l)}}:{}),
    business:state.business ? { ...state.business, offers:state.business.offers.map(o=>({...o,card:card(o.card)})), auction:{...state.business.auction,cards:state.business.auction.cards.map(card)} } : undefined,
    reception:r ? { ...r, queue:r.queue.map(guest), active:active(r.active), completed:r.completed.map(guest), retailQueue:r.retailQueue?.map(guest), retail:active(r.retail), retailCompleted:r.retailCompleted?.map(guest) } : undefined,
    blindPool:state.blindPool&&repriceStall(state.blindPool),
    blindPools:state.blindPools&&Object.fromEntries(Object.entries(state.blindPools).map(([key,pool])=>[key,repriceStall(pool)])),
  }
  const synced = syncGradedListings(changed ? next : state)
  return { state:synced, changed:synced !== state }
}
