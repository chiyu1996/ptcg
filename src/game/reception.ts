import trading from '../data/balance/trading.json'
import { buyerWallet, sellerWallet, chatRapport, concessionRate, customerReputationEffect } from './trading'
import { counterStory as dialogue } from './story/counter'
import {displayName} from '../lib/locale'
import { acceptsCollectionClaim, judgeCard } from './taste'
import { recordFinance } from './accounting'
import { SHOP_TIERS, shopTier } from './shop-tiers'
import { marketValue } from './business'
import { CUSTOMERS } from './customers'
import { ownerOf, SKILL_THRESHOLDS, skillLevel } from './owner'
import { canPlaceInCabinet, isSalePaused } from './sale-cabinet'
import { accusationReasons, confirmOwnedCard, displayGrade, isFraud, knownFraud, printClue, type AccusationReason } from './authenticity'
import { certificateRecord } from './industry'
import { forgeDetectionMultiplier } from './commission-rates'
import { assignTrainerRoster } from './trainer-roster'
import { askForAdvice, buyerPrices, listingCeiling, OPENING_COLLECTOR, openingCardValue, prepareShoppingBasket, recommendationChoices, shoppingMustWait, shoppingShelves, syncGradedListings } from './shopping'
import { CONSIGNMENT_COMMISSION, commissionPercent, consignmentBasePrice, consignmentReceipt, consignmentSettlement } from './consignment'
import { collectorLikes, customerDetectionChance, greedAdjustment, migrateCustomerPsychology, negotiationLimit, validCustomerPsychology } from './customer-psychology'
import { gameRandom } from './random'
import type { CollectionClaim, CounterCustomer, GameAction, GameState, LedgerEntry, OpeningTraffic, OwnedCard, QueuedCustomer, ReceptionState } from './types'

const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n))
const priceOK=(n:number)=>Number.isSafeInteger(n)&&n>0&&n<=1_000_000
export const REPORT_REPUTATION_GAIN=8
function matchesEvidence(state:GameState,card:OwnedCard,reason:AccusationReason) {
  if(reason==='certificate-missing'||reason==='certificate-mismatch'){
    const label=card.fakeSlab
    if(!label)return false
    const record=certificateRecord(state,label.serial)
    if(reason==='certificate-missing')return !record
    const d=record?.details
    return !!d&&(d.agency!==label.agency||d.grade!==label.grade||d.language!==card.language||d.setId!==card.setId||d.localId!==card.localId)
  }
  return printClue(card,'front')===reason||printClue(card,'back')===reason
}
function exposeCard(card:OwnedCard):OwnedCard {
  if(card.fakeSlab)return {...card,slabExposed:true}
  if(!card.authenticity?.counterfeit||card.authenticity.certified)return card
  return {...card,authenticity:{...card.authenticity,assessment:'counterfeit'}}
}
export function exposedSellerOffer(state:GameState,guest=state.reception?.active) {
  if(guest?.kind!=='sell'||guest.stage!=='negotiating')return
  return state.business?.offers.find(o=>o.id===guest.offerId&&o.kind==='sell'&&o.status==='open'&&o.expiresDay>=state.day&&isFraud(o.card)&&knownFraud(o.card))
}
export const counterfeitSurrenderPrice=(state:GameState,card:OwnedCard,asking:number)=>Math.min(asking,Math.floor(marketValue({...card,authenticity:undefined},state)*trading.counterfeit.surrenderRate))
// Older saves may already have identified the fake without confronting the seller.
function confrontSeller(state:GameState):GameState {
  const offer=exposedSellerOffer(state)
  if(!offer||offer.counterfeitPrice!==undefined)return state
  const price=counterfeitSurrenderPrice(state,offer.card,offer.asking)
  const active={...state.reception!.active!,offer:price,finalOffer:undefined,message:dialogue.admit(price)}
  const offers=state.business!.offers.map(o=>o===offer?{...o,counterfeitPrice:price}:o)
  return {...state,reception:{...state.reception!,active},business:{...state.business!,offers}}
}
// Keep the queue and its explanation on the same rounding and cap rules.
const MAX_BUYERS=24
function buyerTraffic({tier,reputation,charmLevel,diminishingBonus}:Pick<OpeningTraffic,'tier'|'reputation'|'charmLevel'|'diminishingBonus'>) {
  const shop=SHOP_TIERS[tier-1]
  const base=4,levelBonus=shop.level*2
  // A saved queue opened before the balance change still uses its original breakdown.
  const effective=diminishingBonus?trading.buyer.neutralReputation+customerReputationEffect(reputation):reputation
  const multiplier=.35+effective/100
  const rounded=Math.round((base+levelBonus)*multiplier)
  const adjusted=clamp(rounded,2,22)
  const charmBonus=Math.floor((charmLevel-1)/2)
  const uncapped=adjusted+charmBonus+shop.guests
  const buyers=Math.min(MAX_BUYERS,uncapped)
  return {shop,base,levelBonus,reputation,multiplier,reputationBonus:rounded-base-levelBonus,
    adjustment:adjusted-rounded,charmLevel,charmBonus,cap:buyers-uncapped,buyers}
}

export function prepareReception(input: GameState): GameState {
  if(input.business?.day!==input.day||input.reception?.day===input.day)return input
  // Use today's prices when allocating wallets. The shop has a single active counter.
  const state = syncGradedListings(input)
  const units = shoppingShelves(state).slice(0,30)
  const queue:QueuedCustomer[]=[]
  const owner=ownerOf(state),tier=shopTier(state).tier
  const opening={tier,reputation:owner.reputation,diminishingBonus:true,charmLevel:skillLevel(owner.charmXp??0)}
  const location=tier-1,total=buyerTraffic(opening).buyers
  const groups=[...new Set(input.business.offers.filter(o=>o.status==='open').map(o=>o.visitId??o.id))]
  for(let i=0;i<total;i++){
    // Derived from today's persisted offers: arrival and scrutiny cannot reroll.
    const seed=Math.floor(gameRandom(state,`visitor:${state.day}:${i}`)()*0x100000000)
    const picked=Array.from({length:Math.min(units.length,2+seed%3)},(_,j)=>units[(seed%Math.max(1,units.length)+j)%Math.max(1,units.length)]).filter(Boolean)
    const value=picked.reduce((n,l)=>n+l.price,0)
    // Prices estimate the saved wallet only. Stock is selected when this visitor arrives.
    const shopper:QueuedCustomer={id:`guest-${state.day}-${i}`,kind:'buy',customer:(state.day+i)%CUSTOMERS.length,insight:1+seed%5,scrutiny:(seed%997)/997,wallet:buyerWallet(seed,location,value)}
    if(state.day===1&&i===0&&state.randomSeed&&!units.length){
      shopper.id=OPENING_COLLECTOR
      shopper.psychology={version:1,greed:2,impatient:false}
    }
    if(state.randomSeed&&i>0&&gameRandom(state,'advice:'+shopper.id)()<trading.buyer.adviceChance)shopper.requestsAdvice=true
    shopper.taste=1+Math.floor(gameRandom(state,'taste-rank:'+shopper.id)()*5)
    queue.push(shopper)
    const group=groups[Math.floor(i/2)],offers=input.business.offers.filter(o=>(o.visitId??o.id)===group&&o.status==='open'),offer=offers[0]
    if(i%2===1&&offer)queue.push({id:`guest-${group}`,kind:offer.kind,offerId:offer.id,customer:(i+2)%CUSTOMERS.length,insight:1+seed%5,scrutiny:(seed%991)/991,wallet:sellerWallet(seed,location),items:offers.map(o=>({id:o.id,offerId:o.id,card:o.card,status:'pending'}))})
  }
  if(state.day===1){
    const index=queue.findIndex(g=>g.items?.some(item=>item.card?.uid.startsWith('mentor-')))
    if(index>1)queue.splice(1,0,...queue.splice(index,1))
  }
  const offers=input.business.offers.map(o=>{
    const guest=queue.find(g=>g.items?.some(item=>item.offerId===o.id))
    if(!guest)return o
    guest.taste=1+Math.floor(gameRandom(state,'taste-rank:'+guest.id)()*5)
    if(guest.kind!=='sell'||o.card.fakeSlab)return o
    const {factor}=judgeCard(state,guest,o.card)
    return {...o,asking:clamp(Math.round(o.asking*factor),1,1000000),minimum:clamp(Math.round(o.minimum*factor),1,1000000)}
  })
  // Trades change reputation and charm. Closing early removes the remaining queue.
  const openingTraffic={...opening,sellers:queue.filter(g=>g.kind==='sell').length,consignors:queue.filter(g=>g.kind==='consign').length}
  return assignTrainerRoster(migrateCustomerPsychology({...state,business:{...input.business,offers},reception:{day:state.day,queue,completed:[],openingTraffic}}))
}
function saveAction(state:GameState,id:string,entries:Omit<LedgerEntry,'id'|'day'>[]=[]):GameState {
  const added=entries.map((e,i)=>({...e,id:`${id}-${i}`,day:state.day}))
  return {...state,processed:[...state.processed,id].slice(-500),ledger:[...added,...state.ledger].slice(0,100),finance:recordFinance(state,added)}
}
const currentCard=(state:GameState,guest:CounterCustomer)=>(guest.kind==='buy'?state.listings.find(l=>l.id===guest.listingId)?.card:state.business?.offers.find(o=>o.id===guest.offerId)?.card)??guest.items?.[guest.itemIndex??0]?.card
export const counterCard=(state:GameState)=>state.reception?.active?currentCard(state,state.reception.active):undefined
const isMentorTrade=(state:GameState,guest:CounterCustomer)=>state.day===1&&guest.kind==='sell'&&currentCard(state,guest)?.uid.startsWith('mentor-')
export const isAppraisalLessonTrade=isMentorTrade
export const hasMoreCards=(guest?:CounterCustomer)=>!!guest?.items?.some((item,i)=>i>(guest.itemIndex??0)&&item.status==='pending')
export function receptionTotals(state:GameState) {
  const r=state.reception?.day===state.day?state.reception:undefined
  const waiting=[...(r?.queue??[]),...(r?.retailQueue??[])]
  const completed=[...(r?.completed??[]),...(r?.retailCompleted??[])]
  const current=[r?.active,r?.retail].filter((g):g is CounterCustomer=>!!g)
  const serving=current.filter(g=>g.stage!=='resolved'||hasMoreCards(g)).length
  const guests=[...waiting,...completed,...current]
  const pickups=state.customerVisits?.filter(v=>v.listingId.startsWith('pickup-')).length??0
  const served=completed.length+current.length-serving+pickups
  const opening=r?.openingTraffic
  const plan=opening&&{...opening,...buyerTraffic(opening)}
  const matches=(planned:number,actual:number)=>state.businessClosedDay===state.day?planned>=actual:planned===actual
  const actualSellers=guests.filter(g=>g.kind==='sell').length
  const actualConsignors=guests.filter(g=>g.kind==='consign').length
  const actualBuyers=guests.length-actualSellers-actualConsignors
  // Legacy saves and custom queues have actual counts but no reliable opening inputs.
  const details=plan&&matches(plan.buyers,actualBuyers)&&matches(plan.sellers,actualSellers)
    &&matches(plan.consignors,actualConsignors)?plan:undefined
  const sellers=details?.sellers??actualSellers
  const consignors=details?.consignors??actualConsignors
  const buyers=details?.buyers??actualBuyers
  const total=buyers+sellers+consignors+pickups
  return {details,buyers,sellers,consignors,pickups,total,served,serving,waiting:waiting.length,
    departed:total-served-serving-waiting.length}
}
// A late click must not settle a different item, customer or counteroffer.
export function tradeRevision(guest:CounterCustomer) {
  return JSON.stringify([guest.id,guest.items?.[guest.itemIndex??0]?.id,guest.listingId,guest.offerId,guest.stage,guest.attempts,guest.offer])
}
export function needsConsignmentChat(state:GameState,g:CounterCustomer){
  if(g.kind!=='buy'||g.chatted||g.stage!=='negotiating')return false
  const l=state.listings.find(l=>l.id===g.listingId)
  return !!l?.consignment&&g.offer<consignmentBasePrice(l)&&counterCeiling(state,g)<consignmentBasePrice(l)
    &&listingCeiling(state,g,l,chatRapport(skillLevel(ownerOf(state).conversationXp)))>=consignmentBasePrice(l)
}
export function counterAcceptanceProblem(state:GameState,guest=state.reception?.active):string|undefined {
  if(!guest||guest.stage!=='negotiating')return dialogue.problem.waiting
  const listing=state.listings.find(l=>l.id===guest.listingId)
  const seller=state.business?.offers.find(o=>o.id===guest.offerId&&o.status==='open'&&o.expiresDay>=state.day)
  const price=exposedSellerOffer(state,guest)?.counterfeitPrice??guest.offer
  if(!priceOK(price)&&!(price===0&&exposedSellerOffer(state,guest)?.counterfeitPrice===0))return dialogue.problem.invalid
  if(guest.kind==='buy'){
    if(!listing?.card||listing.kind!=='card'||listing.quantity<1)return dialogue.problem.empty
    if(isSalePaused(listing))return dialogue.problem.paused
    if(guest.wallet!==undefined&&price>guest.wallet)return dialogue.problem.wallet
    if(needsConsignmentChat(state,guest))return dialogue.problem.chat
    if(listing.consignment&&price<consignmentBasePrice(listing))return dialogue.problem.belowBase
  }else{
    if(!seller)return dialogue.problem.ended
    if(guest.kind==='consign'&&knownFraud(seller.card))return dialogue.problem.counterfeit
    if(guest.kind==='sell'&&state.cash<price)return dialogue.shortfall(price-state.cash)
    if(guest.kind==='sell'&&price>seller.asking)return dialogue.problem.aboveAsking
    if(guest.kind==='consign'&&!canPlaceInCabinet(state,!!displayGrade(seller.card)))return dialogue.problem.full
  }
}
function beginCard(state:GameState,visitor:QueuedCustomer,index=0):CounterCustomer {
  const item=visitor.items?.[index]
  const shelves=shoppingShelves(state)
  const listing=visitor.kind==='buy'?(item?shelves.find(l=>l.id===item.listingId):visitor.items?undefined:shelves[0]):undefined
  const offer=state.business?.offers.find(o=>o.id===(item?.offerId??visitor.offerId))
  if(visitor.kind==='buy'&&!listing&&shoppingShelves(state).length>0&&!shoppingMustWait(state,visitor))return {...visitor,itemIndex:undefined,listingId:undefined,stage:'resolved',result:'declined',amount:0,attempts:0,rapport:0,chatted:false,autoHandled:false,playerOffer:undefined,finalOffer:undefined,offer:0,message:dialogue.overBudget}
  return {
    ...visitor, itemIndex: visitor.items ? index : undefined, offerId: offer?.id ?? visitor.offerId,
    stage: 'arriving', listingId: listing?.id, attempts: 0, rapport: 0, chatted: false, result: undefined,
    amount: undefined, autoHandled: false, playerOffer: undefined, finalOffer: undefined,
    offer: listing ? buyerPrices(state,visitor,listing).offer : offer?.asking ?? 0,
    message: dialogue.arrival(visitor.kind, !!listing, visitor.id === OPENING_COLLECTOR),
  }
}

/** Repair old, overlapping wish lists without replaying money, stamina or settled cards. */
export function refreshShoppingReception(state: GameState): GameState {
  const r = state.reception
  if (!r || r.day !== state.day) return state
  const resetQueue = (queue: QueuedCustomer[]) => queue.map(g => g.basketReady ? { ...g, basketReady: false } : g)
  let working: GameState = { ...state, reception: { ...r, active: undefined, retail: undefined, queue: resetQueue(r.queue), retailQueue: resetQueue(r.retailQueue ?? []) } }
  let changed = false
  const repair = <T extends QueuedCustomer>(guest: T): T => {
    if (guest.kind !== 'buy') return guest
    const counter = guest as unknown as CounterCustomer
    if(guest.wish&&counter.stage!=='resolved'){
      if(!counter.listingId||recommendationChoices(working,guest).some(l=>l.id===counter.listingId))return guest
      changed=true
      return askForAdvice(working,{...guest,items:[]}) as unknown as T
    }
    if (counter.stage === 'resolved' && !hasMoreCards(counter)) return guest
    const original = !guest.items && counter.listingId ? { ...guest, items: [{ id: `${guest.id}-0`, listingId: counter.listingId, status: 'pending' as const }] } : guest
    const prepared = prepareShoppingBasket(working, original) as T
    if (prepared === guest) return guest
    changed = true
    if (!counter.stage) return prepared
    const oldItem = guest.items?.[counter.itemIndex ?? 0]
    const index = oldItem ? prepared.items!.findIndex(i => i.id === oldItem.id) : 0
    if (counter.stage === 'resolved') return { ...prepared, itemIndex: Math.max(0, index) }
    const item = prepared.items?.[index]
    if (item && item.listingId === counter.listingId) return { ...prepared, itemIndex: index }
    const nextIndex = Math.max(0, prepared.items?.findIndex(i => i.status === 'pending') ?? 0)
    if (!prepared.items?.some(i => i.status === 'pending')) return beginCard(working,prepared) as unknown as T
    const next = beginCard(working, prepared, nextIndex)
    return { ...next, stage: counter.stage, message: dialogue.refreshed } as unknown as T
  }
  const active = r.active ? repair(r.active) : undefined
  working = { ...working, reception: { ...working.reception!, active } }
  const queue = r.queue.map(g => {
    const next = g.basketReady ? repair(g) : g
    working = { ...working, reception: { ...working.reception!, queue: working.reception!.queue.map(v => v.id === g.id ? next : v) } }
    return next
  })
  const retail = r.retail ? repair(r.retail) : undefined
  working = { ...working, reception: { ...working.reception!, retail } }
  const retailQueue = r.retailQueue?.map(g => {
    const next = g.basketReady ? repair(g) : g
    working = { ...working, reception: { ...working.reception!, retailQueue: working.reception!.retailQueue!.map(v => v.id === g.id ? next : v) } }
    return next
  })
  return changed ? { ...state, reception: { ...r, active, queue, retail, retailQueue } } : state
}
export function customerName(state:GameState,guest:QueuedCustomer) {return guest.kind==='buy'?CUSTOMERS[guest.customer].name:state.business?.offers.find(o=>o.id===guest.offerId)?.seller??'来访卖家'}
export function counterCeiling(state:GameState,guest:CounterCustomer) {
  const listing=state.listings.find(l=>l.id===guest.listingId)
  return listing?listingCeiling(state,guest,listing,guest.rapport):0
}
const budgetFloor=(state:GameState,g:CounterCustomer)=>{const o=state.business!.offers.find(o=>o.id===g.offerId)!;return Math.min(o.asking,Math.max(1,Math.round(o.minimum*(1-greedAdjustment(g))*(1-Math.min(trading.negotiation.rapportLimit,g.rapport)))))}

// Only show prices we can honour. Hidden condition affects the roll, never the choice of lines.
export function collectionPitches(state:GameState) {
  const guest=state.reception?.active
  if(!guest||guest.stage!=='negotiating'||guest.chatted||guest.finalOffer||!priceOK(guest.offer))return []
  const selling=guest.kind==='buy'
  const listing=selling?shoppingShelves(state).find(l=>l.id===guest.listingId):undefined
  const card=selling?listing?.card:state.business?.offers.find(o=>o.id===guest.offerId&&o.kind===guest.kind&&o.status==='open'&&o.expiresDay>=state.day)?.card
  if(!card||displayGrade(card)||knownFraud(card)||needsConsignmentChat(state,guest))return []
  const base=chatRapport(skillLevel(ownerOf(state).conversationXp))
  const claims:CollectionClaim[]=selling?[9,10]:[9,8]
  return claims.flatMap(claim=>{
    const bold=claim!==9
    const rapport=Math.min(trading.negotiation.rapportLimit,base+(bold ? .04 : .02))
    const step=Math.max(1,Math.round(guest.offer*(bold ? .12 : .05)))
    const offer=selling?Math.min(1_000_000,listingCeiling(state,guest,listing!,rapport),guest.offer+step)
      :Math.max(budgetFloor(state,{...guest,rapport}),guest.offer-step)
    if(selling?offer<=guest.offer:offer>=guest.offer)return []
    if(listing?.consignment&&offer<consignmentBasePrice(listing))return []
    const line=selling?(bold?'我这张可有 10 分！':'我这张至少有 9 分。')
      :(bold?'你这张最多只有 8 分。':'我看这张上限是 9 分。')
    return [{claim,line,offer,rapport}]
  })
}

export function receptionReducer(state:GameState,action:GameAction):GameState|undefined {
  if(action.type==='RESET')return
  // Older saves transfer their queues on import. Late timers never own a live transaction.
  if(action.type==='STAFF_CHECKOUT'||action.type==='RETAIL_TICK')return state
  if(['NEXT_CUSTOMER','NEXT_CARD','DECLINE_CARD','SEAT_CUSTOMER','CHAT_CUSTOMER','COUNTER_OFFER','COUNTER_ACCEPT','DISMISS_CUSTOMER'].includes(action.type)){
    const refreshed=refreshShoppingReception(state)
    if(refreshed!==state)return receptionReducer(refreshed,action)??refreshed
  }
  if('expectedTrade' in action&&action.expectedTrade!==undefined){
    const current=state.reception?.active
    if(!current||tradeRevision(current)!==action.expectedTrade)return state
  }
  if(action.type==='PREPARE_RECEPTION')return prepareReception(state)
  // Retain the legacy action for save compatibility; daily stamina cannot be refilled.
  if(action.type==='OWNER_REST')return state
  if(action.type==='APPRAISE_CARD')return state
  const types=['ACCUSE_SELLER','RECOMMEND_CARD','NEXT_CUSTOMER','NEXT_CARD','DECLINE_CARD','SEAT_CUSTOMER','CHAT_CUSTOMER','COUNTER_OFFER','COUNTER_ACCEPT','DISMISS_CUSTOMER','CONFRONT_SELLER','REPORT_SELLER']
  if(!types.includes(action.type))return
  const reception=state.reception
  if(!reception||reception.day!==state.day)return state
  const active=reception.active,owner=ownerOf(state)
  const update=(next:CounterCustomer,base:GameState=state)=>({...base,reception:{...reception,active:next}})
  const resolve=(result:CounterCustomer['result'],message:string,base:GameState=state,amount=0)=>{
    let trained=base
    if((result==='sold'||result==='bought'||result==='consigned')&&
      !active?.items?.some(item=>['sold','bought','consigned'].includes(item.status))){
      const manager=ownerOf(base)
      trained={...base,owner:{...manager,charmXp:(manager.charmXp??0)+2}}
    }
    return saveAction(update({...active!,stage:'resolved',result,message,amount,autoHandled:false,items:active?.items?.map((item,i)=>i===(active.itemIndex??0)?{...item,status:result??'empty',amount}:item)},trained),action.id)
  }
  if(action.type==='NEXT_CUSTOMER'){
    if(active&&(active.stage!=='resolved'||hasMoreCards(active)))return state
    const [visitor,...queue]=reception.queue
    if(!visitor||shoppingMustWait(state,visitor))return active?saveAction({...state,reception:{...reception,active:undefined,completed:[...reception.completed,active]}},action.id):state
    const prepared=prepareShoppingBasket(state,visitor)
    const resumed=prepared as CounterCustomer
    const advice=visitor.kind==='buy'&&visitor.taste&&visitor.wallet&&state.randomSeed&&!visitor.basketReady&&
      (visitor.requestsAdvice||!prepared.items?.length&&shoppingShelves(state).length)
    const next=advice?askForAdvice(state,visitor):resumed.stage==='negotiating'&&prepared===visitor?resumed:beginCard(state,prepared,Math.max(0,prepared.items?.findIndex(i=>i.status==='pending')??0))
    return saveAction({...state,reception:{...reception,queue,active:next,completed:active?[...reception.completed,active]:reception.completed}},action.id)
  }
  if(action.type==='NEXT_CARD'){
    if(!active||active.stage!=='resolved'||!hasMoreCards(active))return state
    // A stale seller offer can remain in a loaded basket. Retire it without
    // reopening an earlier offer or charging for a card that is no longer there.
    const items=active.items!.map((item,i)=>{
      if(i<=(active.itemIndex??0)||item.status!=='pending')return item
      const available=active.kind==='buy'?state.listings.some(l=>l.id===item.listingId&&l.quantity>0&&!isSalePaused(l)):state.business?.offers.some(o=>o.id===item.offerId&&o.status==='open'&&o.expiresDay>=state.day)
      return available?item:{...item,status:'empty' as const}
    })
    const index=items.findIndex((item,i)=>i>(active.itemIndex??0)&&item.status==='pending')
    if(index<0)return saveAction(update({...active,items}),action.id)
    const next=beginCard(state,{...active,items},index)
    return saveAction(update({...next,stage:'negotiating',message:dialogue.next(next)}),action.id)
  }
  if(!active||active.stage==='resolved')return state
  if(action.type==='DECLINE_CARD'){
    const business=state.business?{...state.business,offers:state.business.offers.map(o=>o.id===active.offerId?{...o,status:'declined' as const}:o)}:undefined
    return resolve('declined',dialogue.leave.skip,{...state,business})
  }
  if(action.type==='RECOMMEND_CARD'){
    if(active.id!==action.guestId||!active.wish||active.stage!=='arriving'||active.listingId)return state
    const choice=recommendationChoices(state,active).find(l=>l.id===action.listingId)
    if(!choice)return state
    const next=beginCard(state,{...active,items:[{id:active.id+'-pick',listingId:choice.id,card:choice.card,status:'pending'}]})
    return saveAction(update({...next,stage:'negotiating',message:dialogue.recommended(next.offer)}),action.id)
  }
  if(action.type==='SEAT_CUSTOMER'){
    if(active.wish&&!active.listingId)return state
    if(active.stage!=='arriving')return state
    const missing=active.kind==='buy'?!state.listings.some(l=>l.id===active.listingId):!state.business?.offers.some(o=>o.id===active.offerId&&o.status==='open')
    if(missing&&active.kind==='buy'){
      const next=beginCard(state,active)
      return next.stage==='resolved'?saveAction(update(next),action.id):state
    }
    if (missing) return resolve('empty', dialogue.leave.ended)
    const viewed = currentCard(state, active)
    const listing = state.listings.find(l => l.id === active.listingId)
    const message = dialogue.firstOffer(active, {
      opening: !!listing && !!openingCardValue(state, active, listing),
      mentor: isMentorTrade(state, active),
      favorite: collectorLikes(active, viewed) ? active.psychology?.favorite : undefined,
      score: viewed && active.taste && !displayGrade(viewed) ? judgeCard(state, active, viewed).score : undefined,
    })
    return saveAction(update({ ...active, stage: 'negotiating', message }), action.id)
  }
  if(action.type==='DISMISS_CUSTOMER'){
    const ids=new Set([active.offerId,...(active.items??[]).filter(i=>i.status==='pending').map(i=>i.offerId)])
    const business=active.kind==='buy'?state.business:state.business?{...state.business,offers:state.business.offers.map(o=>ids.has(o.id)?{...o,status:'declined' as const}:o)}:undefined
    const next=resolve('declined',dialogue.leave.dismiss,{...state,business})
    return {...next,reception:{...next.reception!,active:{...next.reception!.active!,items:next.reception!.active!.items?.map(i=>i.status==='pending'?{...i,status:'declined'}:i)}}}
  }
  if(active.stage!=='negotiating')return state
  if(action.type==='ACCUSE_SELLER'){
    const business=state.business
    if(active.kind==='buy'||!business||business.day!==state.day)return state
    const offer=business.offers.find(o=>o.id===active.offerId&&o.kind===active.kind&&o.status==='open'&&o.expiresDay>=state.day)
    if(!offer||offer.card.uid!==action.uid||offer.accusation||knownFraud(offer.card))return state
    const {reason}=action
    if(typeof reason!=='string'||!Object.hasOwn(accusationReasons,reason)||reason.startsWith('certificate-')&&!displayGrade(offer.card))return state
    const correct=matchesEvidence(state,offer.card,reason)
    const checked=correct?exposeCard(offer.card):offer.card
    const accusation=correct?'correct' as const:'mistake' as const
    const loss=correct?0:Math.min(5,owner.reputation)
    const message=accusationReasons[reason]+(correct?(active.kind==='sell'?'，卖家已承认。':'，不能接受寄售。'):'的指控不成立，声望 −'+loss+'。')
    const next={...active,message,items:active.items?.map(item=>item.offerId===offer.id?{...item,card:checked}:item)}
    const identified=update(next,{...state,owner:{...owner,reputation:owner.reputation-loss},
      business:{...business,offers:business.offers.map(o=>o===offer?{...o,card:checked,accusation}:o)}
    })
    return saveAction(correct&&active.kind==='sell'?confrontSeller(identified):identified,action.id,
      [{kind:'incident',amount:0,text:displayName(checked.name)+' · '+message}])
  }
  if(action.type==='CONFRONT_SELLER'){
    const deal=confrontSeller(state)
    return deal===state?state:saveAction(deal,action.id)
  }
  const exposedOffer=exposedSellerOffer(state,active)
  if(action.type==='REPORT_SELLER'){
    if(!exposedOffer||exposedOffer.counterfeitPrice===undefined)return state
    const ids=new Set([active.offerId,...(active.items??[]).filter(i=>i.status==='pending').map(i=>i.offerId)])
    const gain=REPORT_REPUTATION_GAIN
    const base={...state,owner:{...owner,reputation:owner.reputation+gain},business:{...state.business!,offers:state.business!.offers.map(o=>ids.has(o.id)&&o.status==='open'?{...o,status:'declined' as const}:o)}}
    const next={...active,stage:'resolved' as const,result:'reported' as const,amount:0,autoHandled:false,message:dialogue.report(gain),items:active.items?.map(i=>i.status==='pending'?{...i,status:'reported' as const,amount:0}:i)}
    return saveAction(update(next,base),action.id,[{kind:'incident',amount:0,text:`报警：${exposedOffer.seller} 出售 ${displayName(exposedOffer.card.name)} 假卡，警察带走卖家与未成交卡牌 · 声望 +${gain}`}])
  }
  if(exposedOffer?.counterfeitPrice!==undefined){
    if(action.type==='COUNTER_OFFER'||action.type==='CHAT_CUSTOMER')return state
    if(action.type==='COUNTER_ACCEPT'){
      const price=exposedOffer.counterfeitPrice
      if(counterAcceptanceProblem(state,active))return state
      const business={...state.business!,offers:state.business!.offers.map(o=>o.id===exposedOffer.id?{...o,status:'accepted' as const}:o)}
      const paid=resolve('bought',dialogue.surrender(price),{...state,business,cash:state.cash-price,cards:[...state.cards,{...confirmOwnedCard(exposedOffer.card),costBasis:price}],owner:{...owner,conversationXp:owner.conversationXp+6}},-price)
      return savePurchase(paid,state,action.id,`柜台收下 ${exposedOffer.seller} 承认的 ${displayName(exposedOffer.card.name)} 假卡`,price,active.wallet)
    }
  }
  if(action.type==='CHAT_CUSTOMER'){
    const canReach=needsConsignmentChat(state,active)
    if(active.finalOffer&&!canReach||active.chatted)return state
    if(action.claim!==undefined){
      const pitch=collectionPitches(state).find(p=>p.claim===action.claim)
      const card=currentCard(state,active)
      if(!pitch||!card)return state
      const success=acceptsCollectionClaim(state,active,card,pitch.claim)
      const offer=success?pitch.offer:active.offer
      const message=success?`行，就按 ${pitch.claim} 分算，${active.kind==='buy'?'我加到':active.kind==='consign'?'寄售基准降到':'我降到'} ¥${offer}。`
        :`${pitch.claim} 分？这个估分我不认，还是 ¥${offer}。`
      const trained={...owner,conversationXp:owner.conversationXp+4,appraisalXp:(owner.appraisalXp??0)+4}
      return saveAction(update({...active,offer,chatted:true,rapport:success?pitch.rapport:active.rapport,message},{...state,owner:trained}),action.id)
    }
    const offer=canReach?consignmentBasePrice(state.listings.find(l=>l.id===active.listingId)!):active.offer
    return saveAction(update({...active,offer,chatted:true,rapport:chatRapport(skillLevel(owner.conversationXp)),message:dialogue.chat(canReach,offer)},{...state,owner:{...owner,conversationXp:owner.conversationXp+4}}),action.id)
  }
  if(action.type!=='COUNTER_OFFER'&&action.type!=='COUNTER_ACCEPT')return state
  if((active.finalOffer||needsConsignmentChat(state,active))&&action.type==='COUNTER_OFFER')return state
  if(action.type==='COUNTER_ACCEPT'&&counterAcceptanceProblem(state,active))return state
  const price=action.type==='COUNTER_OFFER'?action.price:active.offer,energy=action.type==='COUNTER_OFFER'?6:0
  if(!priceOK(price)||owner.stamina<energy)return state
  if(active.kind==='buy'&&action.type==='COUNTER_OFFER'&&price<active.offer)return state
  if(active.kind==='buy'&&action.type!=='COUNTER_OFFER'&&price>(active.wallet??Infinity))return state
  const seller=state.business?.offers.find(o=>o.id===active.offerId&&o.status==='open')
  const listing=state.listings.find(l=>l.id===active.listingId)
  if(active.kind==='buy'&&(!listing?.card||listing.kind!=='card')||active.kind!=='buy'&&!seller)return resolve('empty',dialogue.leave.changed)
  if(listing&&isSalePaused(listing)||active.kind==='consign'&&seller&&knownFraud(seller.card))return state
  if(active.kind==='sell'&&(state.cash<price||price>seller!.asking))return state
  if(active.kind==='consign'&&!canPlaceInCabinet(state,!!seller&&!!displayGrade(seller.card)))return state
  if(listing?.consignment&&price<consignmentBasePrice(listing))return state
  const nextOwner={...owner,stamina:owner.stamina-energy,conversationXp:owner.conversationXp+6}
  const base={...state,owner:nextOwner}
  const card=currentCard(state,active)
  if(active.kind==='buy'&&card&&(card.fakeSlab||card.authenticity?.counterfeit&&!card.authenticity.certified)){
    const detection=customerDetectionChance(active,card.authenticity?.quality??1)*forgeDetectionMultiplier(card)
    if(active.scrutiny<detection){
      const identified=exposeCard(card)
      const exposed={...base,owner:{...nextOwner,reputation:Math.max(0,owner.reputation-18)},listings:state.listings.map(l=>l.id===listing!.id?{...l,card:identified,counterfeitRiskAccepted:undefined}:l)}
      const caught=resolve('exposed',dialogue.exposed(!!listing!.consignment),exposed)
      return {...caught,ledger:[{id:`${action.id}-incident`,day:state.day,kind:'incident' as const,amount:0,text:`${customerName(state,active)} 识破了 ${displayName(card.name)} 假卡，已停售，声望下降 18`},...caught.ledger].slice(0,100)}
    }
  }
  if(action.type==='COUNTER_OFFER'&&(active.kind==='buy'||price<budgetFloor(state,active))){
    const attempts=active.attempts+1,limit=negotiationLimit(active,skillLevel(owner.conversationXp))
    // A new inspection can change the estimate, but cannot retract a standing bid.
    const standingBid = card?.inspectedDefectIds!==undefined && !listing?.consignment
      ? Math.min(active.offer,active.wallet??Infinity) : 0
    const limitPrice = active.kind==='buy'?Math.max(standingBid,counterCeiling(state,active)):budgetFloor(state,active)
    // A buyer agreeing to the shop's price leaves a firm bid for the owner to confirm.
    if(active.kind==='buy'&&price<=limitPrice){
      return saveAction(update({...active,attempts,playerOffer:price,offer:price,finalOffer:true,message:dialogue.agreeToPrice(price)},base),action.id)
    }
    const distance = limitPrice - active.offer
    const excessive=active.kind==='buy'&&!listing?.consignment&&price>active.offer*trading.negotiation.excessiveRatio
    const concession = concessionRate(excessive,greedAdjustment(active))
    const step = Math.max(1,Math.ceil(Math.abs(distance)*concession))
    const counter = active.offer + Math.sign(distance)*Math.min(step,Math.abs(distance))
    if(attempts>=limit || (counter===active.offer && counter===limitPrice)){
      const finalPrice=clamp(excessive?counter:limitPrice,1,1_000_000)
      return saveAction(update({...active,attempts,playerOffer:price,offer:finalPrice,finalOffer:true,message:dialogue.finalOffer(active.kind,finalPrice)},base),action.id)
    }
    return saveAction(update({...active,attempts,playerOffer:price,offer:Math.max(1,Math.min(counter,active.kind==='buy'?active.wallet??Infinity:Infinity)),message:dialogue.counterOffer(active.kind,counter,excessive)},base),action.id)
  }
  if(active.kind==='buy'){
    const fraudulent=!!card&&isFraud(card)
    const settlement=listing!.consignment?consignmentSettlement(listing!,price):undefined
    const amount=settlement?.shopIncome??price
    const visits=state.customerVisits??[]
    const sold={...base,cash:state.cash+amount,revenue:state.revenue+amount,xp:state.xp+amount,owner:{...nextOwner,reputation:Math.max(0,owner.reputation+(fraudulent?-5:1))},listings:state.listings.flatMap(l=>l.id!==listing!.id?[l]:l.quantity>1?[{...l,quantity:l.quantity-1}]:[]),customerVisits:[...visits,{id:`${active.id}-${active.itemIndex??0}`,listingId:listing!.id,customer:active.customer,name:listing!.name,purchased:true,amount,limit:1}]}
    const premium=card&&!settlement&&!fraudulent?Math.max(0,price-marketValue(card,state)):0
    const message = dialogue.sold({ premium, settlement, counterfeit: fraudulent })
    const settled=resolve('sold',message,sold,amount)
    const withWallet={...settled,reception:{...settled.reception!,active:{...settled.reception!.active!,offer:price,wallet:active.wallet===undefined?undefined:active.wallet-price}}}
    const entry:LedgerEntry={id:`${action.id}-0`,day:state.day,kind:listing!.consignment?'consignment':'sale',amount,text:`${customerName(state,active)} 购买 ${displayName(listing!.name)} · ${listing!.consignment?consignmentReceipt(listing!,price):`成交 ¥${price}`}${fraudulent?' · 声望 −5':''}`}
    return {...withWallet,finance:recordFinance(base,[entry]),ledger:[entry,...settled.ledger].slice(0,100)}
  }
  const business={...state.business!,offers:state.business!.offers.map(o=>o.id===seller!.id?{...o,status:'accepted' as const}:o)}
  if(active.kind==='sell'){
    const paid=resolve('bought',dialogue.bought,{...base,business,cash:state.cash-price,cards:[...state.cards,{...confirmOwnedCard(seller!.card),costBasis:price}]},-price)
    return savePurchase(paid,base,action.id,`柜台向 ${seller!.seller} 收购 ${displayName(seller!.card.name)}`,price,active.wallet)
  }
  const c=seller!.card
  const signed=resolve('consigned',dialogue.consigned(price),{...base,business,listings:[...state.listings,{id:seller!.id,kind:'card',card:c,name:c.name,quantity:1,price,basePrice:c.value,image:c.image,consignment:{owner:seller!.seller,commission:CONSIGNMENT_COMMISSION,expiresDay:state.day+3,agreedPrice:price}}]})
  const entry:LedgerEntry={id:`${action.id}-0`,day:state.day,kind:'consignment',amount:0,text:`接受 ${seller!.seller} 的 ${displayName(c.name)} 寄售 · 基准价 ¥${price} · 基准价 ${commissionPercent}% 佣金 · 第 ${state.day+3} 天到期`}
  return {...signed,reception:{...signed.reception!,active:{...signed.reception!.active!,offer:price}},finance:recordFinance(base,[entry]),ledger:[entry,...signed.ledger].slice(0,100)}
}

function savePurchase(paid:GameState,base:GameState,id:string,text:string,price:number,wallet?:number):GameState {
  const entry:LedgerEntry={id:`${id}-0`,day:paid.day,kind:'purchase',amount:-price,text}
  return {...paid,reception:{...paid.reception!,active:{...paid.reception!.active!,wallet:wallet===undefined?undefined:wallet+price}},finance:recordFinance(base,[entry]),ledger:[entry,...paid.ledger].slice(0,100)}
}

export function validReception(r:ReceptionState,state:GameState,validCard?:(card:OwnedCard)=>boolean) {
  const integer=(n:number,min=0,max=100)=>Number.isSafeInteger(n)&&n>=min&&n<=max
  const visitor=(v:QueuedCustomer)=>!!v&&(v.taste===undefined||integer(v.taste,1,5))&&(v.wish===undefined||!!v.wish&&v.kind==='buy'&&['rarity','set','score','pokemon'].includes(v.wish.kind)&&typeof v.wish.label==='string'&&typeof v.wish.key==='string')&&typeof v.id==='string'&&v.id.length<200&&['buy','sell','consign'].includes(v.kind)&&integer(v.customer,0,CUSTOMERS.length-1)&&integer(v.insight,1,5)&&Number.isFinite(v.scrutiny)&&v.scrutiny>=0&&v.scrutiny<1&&(v.wallet===undefined||integer(v.wallet,0,10_000_000))&&(v.kind==='buy'||state.business?.offers.some(o=>o.id===v.offerId&&o.kind===v.kind))&&(v.items===undefined||Array.isArray(v.items)&&v.items.length<=8&&new Set(v.items.map(i=>i?.id)).size===v.items.length&&v.items.every(i=>i&&typeof i.id==='string'&&['pending','bought','sold','consigned','declined','exposed','reported','empty'].includes(i.status)&&(i.card===undefined||!validCard||validCard(i.card))&&(v.kind==='buy'?typeof i.listingId==='string':state.business?.offers.some(o=>o.id===i.offerId&&o.kind===v.kind))))
  const counter=(v:CounterCustomer)=>visitor(v)&&['arriving','negotiating','resolved'].includes(v.stage)&&integer(v.attempts,0,5)&&Number.isFinite(v.rapport)&&v.rapport>=0&&v.rapport<=.2&&typeof v.chatted==='boolean'&&integer(v.offer,0,1_000_000)&&typeof v.message==='string'&&v.message.length<2000&&(v.listingId===undefined||typeof v.listingId==='string')&&(v.result===undefined||['bought','sold','consigned','declined','exposed','reported','empty'].includes(v.result))&&(v.amount===undefined||Number.isSafeInteger(v.amount)&&Math.abs(v.amount)<=1_000_000)&&(v.itemIndex===undefined||integer(v.itemIndex,0,Math.max(0,(v.items?.length??1)-1)))&&(v.autoHandled===undefined||typeof v.autoHandled==='boolean')
  if(!r||r.day!==state.day||!Array.isArray(r.queue)||!Array.isArray(r.completed)||r.queue.length>27||r.completed.length>27||!r.queue.every(visitor)||!r.completed.every(v=>counter(v)&&v.stage==='resolved')||r.active!==undefined&&!counter(r.active))return false
  const opening=r.openingTraffic
  if(opening!==undefined&&(!opening||!integer(opening.tier,1,SHOP_TIERS.length)||!integer(opening.reputation,0,Number.MAX_SAFE_INTEGER)||
    (opening.diminishingBonus!==undefined&&typeof opening.diminishingBonus!=='boolean')||
    !integer(opening.charmLevel,1,SKILL_THRESHOLDS.length)||!integer(opening.sellers)||!integer(opening.consignors)||opening.sellers+opening.consignors>MAX_BUYERS/2))return false
  if(r.retailQueue!==undefined&&(!Array.isArray(r.retailQueue)||r.retailQueue.length>27||!r.retailQueue.every(visitor))||r.retailCompleted!==undefined&&(!Array.isArray(r.retailCompleted)||r.retailCompleted.length>27||!r.retailCompleted.every(v=>counter(v)&&v.stage==='resolved'))||r.retail!==undefined&&!counter(r.retail))return false
  const all=[...r.queue,...r.completed,...(r.active?[r.active]:[]),...(r.retailQueue??[]),...(r.retailCompleted??[]),...(r.retail?[r.retail]:[])]
  if(all.some(v=>!validCustomerPsychology(v.psychology)))return false
  if(all.some(v=>{const g=v as CounterCustomer;return g.playerOffer!==undefined&&!integer(g.playerOffer,1,1_000_000)||g.finalOffer!==undefined&&typeof g.finalOffer!=='boolean'||g.finalOffer&&(g.stage==='arriving'||!g.stage||g.attempts<1||g.offer<1)}))return false
  if(all.some(v=>v.requestsAdvice!==undefined&&typeof v.requestsAdvice!=='boolean'))return false
  if(all.some(v=>v.basketReady!==undefined&&typeof v.basketReady!=='boolean'))return false
  // A removed catalog entry may be reassigned on load without losing the player's shop.
  if(all.some(v=>v.trainerSprite!==undefined&&(typeof v.trainerSprite!=='string'||!/^[a-z0-9][a-z0-9-]{0,79}$/.test(v.trainerSprite))))return false
  const ids=all.map(v=>v.id)
  return new Set(ids).size===ids.length
}
