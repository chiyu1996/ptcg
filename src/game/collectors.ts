import { crackedValue } from './commission-rates'
import { pickup } from '../data/balance/trading.json'
import { marketValue } from './business'
import { recommendedCardQuote } from './counter-pricing'
import { CUSTOMERS } from './customers'
import { classifyPullCard, type PullTierId } from './pull-rates'
import { canPlaceInCabinet } from './sale-cabinet'
import { shopTier } from './shop-tiers'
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

// Count the playable Japanese prints, including secret cards beyond the printed set number.
const printCounts:Record<string,number>={SV8a:237,S12a:255,S8b:270,SV2a:210,S6a:86,SM11b:65,SM12a:210}
export function seriesMilestones(setId:string) {
  const total=printCounts[setId]
  return total?pickup.milestones.map(rate=>Math.ceil(total*rate)):[]
}
export function seriesBonus(state:GameState,setId:string) {
  const count=state.discoveries?.filter(key=>key.startsWith('ja:'+setId+':')).length??0
  return pickup.perMilestonePercent*seriesMilestones(setId).filter(goal=>count>=goal).length
}

export const readyForShelf=(card:OwnedCard)=>!card.fakeSlab&&card.grade===undefined&&card.authenticity?.assessment==='genuine'

const requests: {customer:number; target:string; tiers:PullTierId[]}[] = [
  {customer:2,target:'SR 及以上',tiers:['super','special','gold']},
  {customer:0,target:'插画与闪卡',tiers:['art','special']},
  {customer:1,target:'双稀有与高稀有',tiers:['double','super']},
]

// Two customers post each day. Existing bookings and legacy actions use the original rotation.
export function collectorRequests(s:GameState) {
  const premium=pickup.basePercent+pickup.perTierPercent*(shopTier(s).tier-1)
  return [0,1].map(offset=>{
    const request=requests[(s.day-1+offset)%requests.length]
    return {...request,name:CUSTOMERS[request.customer].name,premium}
  })
}

export function matchesCollectorRequest(card:OwnedCard,request:{tiers:PullTierId[]}) {
  return readyForShelf(card)&&!card.authenticity?.counterfeit&&request.tiers.includes(classifyPullCard(card).tier)
}

export function pickupQuote(s:GameState,card:OwnedCard,customer?:number) {
  if(!s.collectorAccess)return
  const today=collectorRequests(s)
  const request=customer===undefined?today[0]:today.find(item=>item.customer===customer)
  if(!request||!matchesCollectorRequest(card,request))return
  const premium=request.premium+seriesBonus(s,card.setId)
  const price=Math.min(1_000_000,Math.round(marketValue({...card,value:crackedValue(card)},s)*(1+premium/100)))
  return {customer:request.customer, price, premium}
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
