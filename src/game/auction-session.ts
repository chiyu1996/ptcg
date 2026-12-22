import { warehouse } from '../data/balance/auctions.json'
import { gameRandom, randomStream } from './random'
import { warehouseEvents } from './story/auction-events'
import type { AuctionEvent, AuctionLot, BlindAuction, GameAction, GameState, OwnedCard } from './types'

type Action = Extract<GameAction, {type: 'AUCTION_TICK' | 'AUCTION_NEXT' | 'AUCTION_BID' | 'AUCTION_FOLD'}>
export const callSeconds = [0, 4, 7, 10] as const

// Older saves have no explicit start flag. Never restart an auction in progress.
export const auctionStarted = (a:BlindAuction) =>
  a.started === true || a.status !== 'active' || a.round > 0 || (a.session?.step ?? 0) > 0

export function prepareAuction(a: BlindAuction, state: GameState, value: (c:OwnedCard)=>number): BlindAuction {
  const random = gameRandom(state, 'auction:' + state.day)
  const cards = [...a.cards].sort((x,y) => value(x) - value(y))
  const lots = cards.map((card, index): AuctionLot => {
    const estimate = value(card)
    const opening = Math.max(1, Math.round(estimate * warehouse.openingShare))
    const increment = Math.max(1, Math.round(estimate * warehouse.incrementShare))
    return {
      uid:card.uid, estimate, opening, increment, status:index ? 'queued' : 'active',
      // Different tastes per card. Willingness and available cash are separate constraints.
      limits:a.bidders.map((_, i) => Math.max(opening + increment,
        Math.round(estimate * (warehouse.interest[i] + random() * warehouse.interestSpread)))),
    }
  })
  return {...a, cards, currentBid:lots[0].opening, increment:lots[0].increment,
    session:{lots, index:0, step:0, calls:0, remaining:a.bidders.map(b=>b.ceiling), folded:false, history:[]}}
}

// A rival can decline even with money left. Only the decision for this price
// is sampled, so reopening the room cannot reroll a decision.
export function nextRival(a: BlindAuction) {
  const s = a.session
  if (!s || s.calls || a.status !== 'active' || !auctionStarted(a)) return
  const lot = s.lots[s.index], price = a.currentBid + a.increment
  if (price > 1_000_000) return
  // Preserve the original roll for each seat even when its occupant changes.
  const seat = a.bidders.findIndex(b=>b.name===a.leader)
  const draw = randomStream(lot.uid + ':' + a.round + ':' + (['阿牧','莉娜','老陈'][seat] ?? a.leader))
  // Rotate the first paddle so all eligible guests get a turn.
  const first = (s.index + a.round) % a.bidders.length
  for (let k=0; k<a.bidders.length; k++) {
    const i = (first+k) % a.bidders.length, bidder = a.bidders[i]
    if (bidder.name === a.leader || price > Math.min(s.remaining[i],lot.limits[i])) continue
    const stretch = price / lot.estimate
    if (stretch > .65 && draw() < Math.min(.85, (stretch - .65) * 1.3)) continue
    return bidder.name
  }
}

export function advanceAuction(a: BlindAuction, action: Action, cash: number): BlindAuction {
  const s = a.session
  if (!s || a.status !== 'active' || !auctionStarted(a) || (action.step !== undefined && action.step !== s.step)) return a
  const {index, lots, folded} = s
  const step = s.step + 1
  const history = (...entries: AuctionEvent[]) => [...s.history,...entries].slice(-40)
  if (action.type === 'AUCTION_NEXT') {
    const next = lots[index+1]
    if (s.calls !== 3 || next?.status !== 'queued') return a
    return {...a, round:0, leader:warehouseEvents.auctioneer, currentBid:next.opening, increment:next.increment,
      session:{...s, index:index+1, step, calls:0, history:[], folded:false,
        lots:lots.map((l,i)=>i===index+1 ? {...l,status:'active'} : l)}}
  }
  if (s.calls === 3) return a
  if (action.type === 'AUCTION_FOLD' || action.type === 'AUCTION_BID') {
    if (folded || a.leader === 'player') return a
    if (action.type === 'AUCTION_FOLD') return {...a, session:{...s,step,folded:true,
      history:history({kind:'fold',name:'player',price:0})}}
  }
  const name = action.type === 'AUCTION_BID' ? 'player' : nextRival(a)
  if (name) {
    const price = a.currentBid + a.increment
    if (price > 1_000_000 || (name === 'player' && cash < price)) return a
    return {...a, currentBid:price, leader:name, round:a.round+1,
      session:{...s,step,calls:0,history:history({kind:'bid',name,price})}}
  }

  const calls = s.calls+1, price = a.currentBid
  const call: AuctionEvent = {kind:'call', name:a.leader, price, call:calls}
  if (calls < 3) return {...a, session:{...s, step, calls, history:history(call)}}
  const sold = a.round > 0
  const result: AuctionLot = sold ? {...lots[index], status:'sold', winner:a.leader, price}
    : {...lots[index], status:'unsold'}
  const finished = lots.map((l,i)=>i===index ? result : l)
  const remaining = s.remaining.map((n,i)=>a.bidders[i].name===a.leader ? n-price : n)
  const status = index < lots.length-1 ? 'active' : finished.some(l=>l.winner==='player') ? 'won' : 'lost'
  return {...a,status,session:{...s,step,calls,lots:finished,remaining,
    history:history(call,{kind:sold?'sold':'unsold',name:a.leader,price})}}
}
