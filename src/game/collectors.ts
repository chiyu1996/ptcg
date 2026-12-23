import { crackedValue } from './commission-rates'
import { pickup } from '../data/balance/trading.json'
import { marketValue } from './business'
import { recommendedCardQuote } from './counter-pricing'
import { CUSTOMERS } from './customers'
import { classifyPullCard, type PullTierId } from './pull-rates'
import { canPlaceInCabinet } from './sale-cabinet'
import type { Card, GameState, Listing, OwnedCard } from './types'

export const printKey = (c:Card) => c.language + ':' + c.setId + ':' + c.id
export const COLLECTOR_FEE=pickup.accessFee

/** A discovered print stays in the book after sale. Do not reveal hidden authenticity. */
export function registerPrints(state:GameState, cards:OwnedCard[]) {
  const seen = new Set(state.discoveries)
  const before = seen.size
  for (const card of cards) {
    if (!card.fakeSlab && !card.authenticity?.counterfeit && card.language==='ja' && card.authenticity?.assessment==='genuine') seen.add(printKey(card))
  }
  return before===seen.size ? state : {...state, discoveries:[...seen]}
}

export const readyForShelf=(card:OwnedCard)=>!card.fakeSlab&&card.grade===undefined&&card.authenticity?.assessment==='genuine'
export const readyForPickup=(card:OwnedCard)=>!card.fakeSlab&&!card.authenticity?.counterfeit&&card.authenticity?.assessment==='genuine'

const requests: {customer:number; target:string; tiers:PullTierId[]}[] = [
  {customer:2,target:'SR 及以上',tiers:['super','special','gold']},
  {customer:0,target:'插画与闪卡',tiers:['art','special']},
  {customer:1,target:'双稀有与高稀有',tiers:['double','super']},
]

// Two customers post each day. Existing bookings and legacy actions use the original rotation.
export function collectorRequests(s:GameState) {
  return [0,1].map(offset=>{
    const request=requests[(s.day-1+offset)%requests.length]
    return {...request,name:CUSTOMERS[request.customer].name}
  })
}

export function matchesCollectorRequest(card:OwnedCard,request:{tiers:PullTierId[]}) {
  return readyForPickup(card)&&request.tiers.includes(classifyPullCard(card).tier)
}

export function pickupQuote(s:GameState,card:OwnedCard,customer?:number) {
  if(!s.collectorAccess)return
  const today=collectorRequests(s)
  const request=customer===undefined?today[0]:today.find(item=>item.customer===customer)
  if(!request||!matchesCollectorRequest(card,request))return
  const price=card.cracked
    ? marketValue({...card,value:crackedValue(card)},s)
    : recommendedCardQuote(card,s)
  return {customer:request.customer, price}
}

export function pickupText(s:GameState) {
  const order=s.pickup
  return order ? CUSTOMERS[order.customer].name+' · '+order.card.setId+' #'+order.card.localId : ''
}

export const batchSize=6

/** Only list the exact preview, in order. Reject stale batches instead of silently dropping cards. */
export function stockBatch(state:GameState,uids:string[],id:string) {
  if(!Array.isArray(uids)||!uids.length||uids.length>batchSize||new Set(uids).size!==uids.length)return
  const listings:Listing[]=[...state.listings]
  for (const [i,uid] of uids.entries()) {
    const card=state.cards.find(c=>c.uid===uid)
    if(!card||!readyForShelf(card)||!canPlaceInCabinet(state,false,listings))return
    const price=recommendedCardQuote(card,state)
    if(price<1||price>1_000_000)return
    listings.push({id:id+'-'+i,kind:'card',quantity:1,name:card.name,image:card.image,card,basePrice:price,price})
  }
  return {...state,listings,cards:state.cards.filter(c=>!uids.includes(c.uid))}
}
