import { crackedValue } from './commission-rates'
import { estimatedAgencyGrade, marketValue } from './business'
import { conditionOf } from './condition'
import { rawCardQuoteAtScore, recommendedCardQuote } from './counter-pricing'
import { CUSTOMERS } from './customers'
import { classifyPullCard, type PullTierId } from './pull-rates'
import { gameRandom } from './random'
import { scoreAtAgency } from './grading-instrument'
import { canPlaceInCabinet } from './sale-cabinet'
import { RAW_CARD_AGENCY } from './scoring'
import { shopTier } from './shop-tiers'
import type { Card, CollectorAudit, CollectorOffer, CollectorOrderKind, CollectorPayment, GameState, Listing, OwnedCard } from './types'

export const printKey = (c:Card) => c.language + ':' + c.setId + ':' + c.id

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
const pickupAuthentic=(card:OwnedCard)=>!card.fakeSlab&&!card.authenticity?.counterfeit&&card.authenticity?.assessment==='genuine'
/** Raw cards need a recorded condition check before a remote collector will quote them. */
export const readyForPickup=(card:OwnedCard)=>pickupAuthentic(card)&&(card.grade!==undefined||card.inspectedDefectIds!==undefined)

const requests: {target:string; tiers:PullTierId[]}[] = [
  {target:'SR 及以上',tiers:['super','special','gold']},
  {target:'插画与闪卡',tiers:['art','special']},
  {target:'双稀有与高稀有',tiers:['double','super']},
]

const extraCollectors = [
  {name:'知夏',role:'卡组收藏家',greeting:'想收一张能放进新牌组的稀有卡。',spriteId:'guest-008'},
  {name:'森川',role:'系列藏家',greeting:'这周想把缺的那张补上。',spriteId:'guest-009'},
  {name:'遥香',role:'插画收集者',greeting:'看到喜欢的画面，就忍不住想收下来。',spriteId:'guest-010'},
]

export const COLLECTOR_PROFILES = [
  ...CUSTOMERS.map((profile,index)=>({name:profile.name,role:profile.role,greeting:profile.greeting,
    spriteId:['guest-001','guest-002','guest-004','guest-005','guest-006','guest-007'][index]})),
  ...extraCollectors,
]

export function collectorProfile(index:number) {
  return COLLECTOR_PROFILES[((index%COLLECTOR_PROFILES.length)+COLLECTOR_PROFILES.length)%COLLECTOR_PROFILES.length]
}

export const DAILY_PREMIUMS = [25,28,31,35,39,44,50] as const
export const WEEKLY_PREMIUMS = [18,19,20,21,23,26,30] as const
export const WEEKLY_COLLECTORS = [3,3,4,4,5,5,6] as const
export const MAX_COLLECTOR_PRICE = 1_500_000

/** 0–99 maps to 0–3 collectors. Low shops have median 1; high shops have median 2. */
export function temporaryCollectorsForRoll(level:number,roll:number) {
  const value=Math.max(0,Math.min(99,Math.floor(roll)))
  if(level<=3)return value<15?0:value<55?1:value<85?2:3
  return value<10?0:value<35?1:value<75?2:3
}

export function collectorRequest(offer:Pick<CollectorOffer,'collector'|'request'>) {
  const request=requests[((offer.request%requests.length)+requests.length)%requests.length]
  return {...request,...collectorProfile(offer.collector)}
}

function levelIndex(state:GameState) {
  return Math.max(0,Math.min(6,shopTier(state).tier-1))
}

function shuffled<T>(values:T[],draw:()=>number) {
  const result=[...values]
  for(let index=result.length-1;index>0;index--){
    const swap=Math.floor(draw()*(index+1))
    ;[result[index],result[swap]]=[result[swap],result[index]]
  }
  return result
}

function weeklyOrders(state:GameState,week:number):CollectorOffer[] {
  const draw=gameRandom(state,`collectors:weekly:${week}`)
  const count=WEEKLY_COLLECTORS[levelIndex(state)]
  return shuffled(COLLECTOR_PROFILES.map((_,index)=>index),draw).slice(0,count).map(collector=>({
    id:`weekly-${week}-${collector}`,kind:'weekly' as const,collector,
    request:Math.floor(draw()*requests.length)%requests.length,
    premiumPercent:WEEKLY_PREMIUMS[levelIndex(state)],deadline:week*7,
  }))
}

function dailyOrders(state:GameState,weekly:readonly CollectorOffer[],day:number):CollectorOffer[] {
  const draw=gameRandom(state,`collectors:daily:${day}`)
  const count=temporaryCollectorsForRoll(shopTier(state).tier,Math.floor(draw()*100))
  if(!count)return []
  const occupied=new Set(weekly.filter(order=>order.deadline>=day).map(order=>order.collector))
  const available=COLLECTOR_PROFILES.map((_,index)=>index).filter(index=>!occupied.has(index))
  return shuffled(available,draw).slice(0,count).map((collector,index)=>({
    id:`daily-${day}-${collector}`,kind:'daily' as const,collector,
    request:(day+index)%requests.length,premiumPercent:DAILY_PREMIUMS[levelIndex(state)],deadline:day,
  }))
}

/** Each collector posts one single-card request. Stored rolls never reroll on reload. */
export function ensureCollectorOrders(state:GameState):GameState {
  const current=state.collectorBoard??{daily:[],weekly:[],pending:[]}
  const week=Math.ceil(state.day/7)
  const weekly=current.weeklyWeek===week&&current.weekly.length?current.weekly:weeklyOrders(state,week)
  const daily=current.dailyDay===state.day&&current.daily.every(order=>order.deadline===state.day)?current.daily:dailyOrders(state,weekly,state.day)
  if(state.collectorBoard&&daily===current.daily&&weekly===current.weekly&&current.weeklyWeek===week&&current.dailyDay===state.day)return state
  return {...state,collectorBoard:{...current,dailyDay:state.day,weeklyWeek:week,daily,weekly,pending:current.pending}}
}

/** Drop stale offers at rollover while preserving any legacy queued payment. */
export function expireCollectorOrders(state:GameState,throughDay=state.day):GameState {
  const board=state.collectorBoard
  if(!board||(!board.daily.some(order=>order.deadline<=throughDay)&&!board.weekly.some(order=>order.deadline<=throughDay)))return state
  return {...state,collectorBoard:{...board,
    daily:board.daily.filter(order=>order.deadline>throughDay),
    weekly:board.weekly.filter(order=>order.deadline>throughDay)}}
}

export function collectorOffers(state:GameState,kind:CollectorOrderKind) {
  return (state.collectorBoard?.[kind]??[]).filter(order=>order.deadline>=state.day)
}

export function collectorOffer(state:GameState,offerId:string) {
  return [...(state.collectorBoard?.daily??[]),...(state.collectorBoard?.weekly??[])]
    .find(order=>order.id===offerId&&order.deadline>=state.day)
}

export function matchesCollectorRequest(card:OwnedCard,request:{tiers:PullTierId[]}) {
  return readyForPickup(card)&&request.tiers.includes(classifyPullCard(card).tier)
}

export function collectorInspectionNeeded(card:OwnedCard,request:{tiers:PullTierId[]}) {
  return pickupAuthentic(card)&&card.grade===undefined&&card.inspectedDefectIds===undefined&&
    request.tiers.includes(classifyPullCard(card).tier)
}

export function pickupQuote(state:GameState,card:OwnedCard,offerId:string) {
  const order=collectorOffer(state,offerId)
  if(!order||order.claimedDay!==undefined)return
  const request=collectorRequest(order)
  if(!matchesCollectorRequest(card,request))return
  const basePrice=card.cracked
    ? marketValue({...card,value:crackedValue(card)},state)
    : recommendedCardQuote(card,state)
  const price=Math.min(MAX_COLLECTOR_PRICE,Math.ceil(basePrice*(100+order.premiumPercent)/100))
  return {offerId:order.id,kind:order.kind,collector:order.collector,price,basePrice,premiumPercent:order.premiumPercent}
}

/** A remote collector rechecks raw-card condition after the parcel arrives. */
export function collectorReview(state:GameState,card:OwnedCard,paid:number,offer:CollectorOffer):CollectorAudit|undefined {
  if(card.grade!==undefined||card.cracked||card.inspectedDefectIds===undefined)return
  const condition=conditionOf(card),found=new Set(card.inspectedDefectIds)
  const reportedScore=estimatedAgencyGrade(card)
  const actualScore=scoreAtAgency(condition,RAW_CARD_AGENCY)
  const correctedBase=rawCardQuoteAtScore(card,state,actualScore)
  const corrected=Math.min(MAX_COLLECTOR_PRICE,Math.ceil(correctedBase*(100+offer.premiumPercent)/100))
  const clawback=Math.max(0,paid-corrected)
  const gap=Math.max(0,reportedScore-actualScore)
  const share=paid>0?clawback/paid:0
  const reputationPenalty=clawback>0?1+(gap>=2||share>=.1?1:0)+(gap>=4||share>=.25?1:0):0
  const missed=condition.defects.some(defect=>!found.has(defect.id))
  const reputationReward=!missed&&clawback===0?1:0
  if(!reputationReward&&!reputationPenalty)return
  return {id:`review-${offer.id}`,offerId:offer.id,kind:offer.kind,collector:offer.collector,
    cardName:card.name,language:card.language,reviewDay:state.day+1,reportedScore,actualScore,
    paid,corrected:clawback>0?corrected:paid,clawback,reputationPenalty,reputationReward}
}

export function pickupText(order:CollectorPayment) {
  return collectorProfile(order.collector).name+' · '+order.card.setId+' #'+order.card.localId
}

export const batchSize=6

/** Only list the exact preview, in order. Reject stale batches instead of silently dropping cards. */
export function stockBatch(state:GameState,uids:string[],id:string) {
  if(!Array.isArray(uids)||!uids.length||uids.length>batchSize||new Set(uids).size!==uids.length)return
  const listings:Listing[]=[...state.listings]
  for(const [i,uid] of uids.entries()){
    const card=state.cards.find(c=>c.uid===uid)
    if(!card||!readyForShelf(card)||!canPlaceInCabinet(state,false,listings))return
    const price=recommendedCardQuote(card,state)
    if(price<1||price>1_000_000)return
    listings.push({id:id+'-'+i,kind:'card',quantity:1,name:card.name,image:card.image,card,basePrice:price,price})
  }
  return {...state,listings,cards:state.cards.filter(c=>!uids.includes(c.uid))}
}
