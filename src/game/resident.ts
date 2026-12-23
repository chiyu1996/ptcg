import { recordFinance } from './accounting'
import { dueLoan, LENDER_NAME } from './emergency-loan'
import { unlockLevel } from './progression'
import { weeklyRent } from './shop-tiers'
import type { GameAction, GameState, LedgerEntry, ResidentState, ResidentVisit } from './types'

export const RESIDENT = { name:'周叔', visitorId:'resident-landlord-zhou', rent:300, interval:7 } as const
export const SUPPLIER = { name:'林经理', visitorId:'official-supplier' } as const
const OPENING_ID='opening-day-zhou'
export const residentOf = (state:GameState):ResidentState => state.resident??{lastRentDay:Math.floor((state.day-1)/RESIDENT.interval)*RESIDENT.interval,introducedLevel:unlockLevel(state),debt:0,visits:[]}

/** Schedule once at the actual day/level transition; loading never replays old upgrades. */
export function syncResidentVisits(before:GameState,next:GameState):GameState {
  const original=next.resident,r=original??residentOf(before)
  let debt=r.debt,lastRentDay=r.lastRentDay
  const visits=r.visits.filter(v=>v.kind!=='opening'||next.day===1)
  if(next.day===1&&next.randomSeed&&before.businessOpenedDay===0&&next.businessOpenedDay===1&&next.supply?.introduced===false&&
    (next.beginnerGuide===undefined||next.beginnerGuide==='enabled')&&!visits.some(v=>v.kind==='opening')){
    visits.unshift({id:OPENING_ID,kind:'opening',day:1})
  }
  const periods=Math.max(0,Math.floor((next.day-lastRentDay)/RESIDENT.interval))
  if(periods){
    lastRentDay+=periods*RESIDENT.interval;debt+=periods*weeklyRent(before)
    if(!visits.some(v=>v.kind==='rent'))visits.push({id:`rent-${lastRentDay}`,kind:'rent',day:lastRentDay})
  }
  const fromLevel=unlockLevel(before),level=unlockLevel(next)
  const scheduled=Math.max(r.introducedLevel,...visits.flatMap(v=>v.kind==='upgrade'?[v.level]:[]))
  if(level>fromLevel&&level>scheduled)visits.push({id:`guide-level-${level}`,kind:'upgrade',day:next.day,fromLevel:Math.max(fromLevel,scheduled),level})
  const mentor=before.reception?.active?.items?.find(item=>item.card?.uid.startsWith('mentor-')&&item.status==='pending')
  const settled=mentor&&next.reception?.active?.items?.find(item=>item.card?.uid===mentor.card?.uid&&item.status!=='pending')
  if(mentor&&settled&&!visits.some(v=>v.kind==='appraisalReview')){
    const accepted=settled.status==='bought'
    visits.push({id:'appraisal-review-'+mentor.card!.uid,kind:'appraisalReview',day:next.day,accepted,...(accepted?{cardUid:mentor.card!.uid}:{})})
  }
  if(original&&debt===r.debt&&lastRentDay===r.lastRentDay&&visits.length===r.visits.length)return next
  return {...next,resident:{...r,debt,lastRentDay,visits}}
}

export function customersWaiting(state:GameState) {
  const r=state.reception
  return !!r && r.day===state.day && !!(r.queue.length||r.retailQueue?.length||
    [r.active,r.retail].some(g=>g&&(g.stage!=='resolved'||g.items?.some(i=>i.status==='pending'))))
}

const guideVisit=(state:GameState)=>state.resident?.visits.find(v=>v.kind!=='rent')

/** Opening and level tutorials still run early. Rent waits for the entire queue and supply visits. */
export function residentVisit(state:GameState):ResidentVisit|undefined {
  const guest=state.reception?.active
  const review=state.resident?.visits.find(v=>v.kind==='appraisalReview')
  // Police must finish escorting the reported seller away before the landlord appears.
  if(guest?.stage==='resolved'&&guest.result==='reported')return
  const sellerBatchOpen=guest?.stage==='resolved'&&guest.items?.some(item=>item.status==='pending')
  if(review&&!sellerBatchOpen)return review
  if(guest&&(guest.stage!=='resolved'||guest.items?.some(i=>i.status==='pending')))return
  const guide=guideVisit(state)
  if(guide)return guide
  if(customersWaiting(state)||closingVisit(state,true))return
  return state.resident?.visits[0]
}

export function closingVisit(state:GameState,early=false) {
  const r=state.reception
  if(!r||r.day!==state.day||state.businessOpenedDay!==state.day||state.businessClosedDay===state.day||guideVisit(state))return
  if(!early&&customersWaiting(state))return
  const {supply}=state
  if(state.randomSeed&&supply?.introduced===false)
    return {kind:'supplier' as const,id:SUPPLIER.visitorId,...SUPPLIER}
  const peer=supply?.peer
  if(state.day>1&&peer?.day===state.day&&peer.lots.length)
    return {kind:'peer' as const,id:peer.id,visitorId:'peer-'+peer.name,name:peer.name,peer}
}

export type ClosingVisit=NonNullable<ReturnType<typeof closingVisit>>

/** Inspect the whole queue, even while an ordinary buyer occupies the counter. */
export function requiredVisit(state:GameState) {
  if(state.businessClosedDay===state.day)return
  const visit=guideVisit(state)??state.resident?.visits[0]
  const supplier=closingVisit(state,true)
  if(supplier&&!customersWaiting(state))return supplier
  if(visit)return {kind:'resident' as const,name:RESIDENT.name,id:visit.id}
  if(supplier)return supplier
  const due=dueLoan(state)
  if(due||(state.resident?.debt??0)>state.cash)return {kind:'lender' as const,name:LENDER_NAME,
    visitorId:'emergency-lender',id:'lender-'+state.day,due}
}

export function lenderVisit(state:GameState) {
  const visit=requiredVisit(state)
  if(visit?.kind==='lender' && state.businessOpenedDay===state.day &&
    state.reception?.day===state.day && !customersWaiting(state))return visit
}

export function residentReducer(state:GameState,action:GameAction):GameState|undefined {
  if(action.type==='MEET_SUPPLIER'){
    if(!state.supply||closingVisit(state,true)?.kind!=='supplier')return state
    return {...state,supply:{...state.supply,introduced:true},processed:[...state.processed,action.id].slice(-500)}
  }
  if(action.type!=='PAY_RENT'&&action.type!=='COVER_RENT'&&action.type!=='DEFER_RENT'&&action.type!=='ACK_GUIDANCE')return
  const r=residentOf(state),visit=residentVisit(state)
  let next:GameState,entries:LedgerEntry[]=[]
  if(action.type==='PAY_RENT'||action.type==='COVER_RENT'){
    // COVER_RENT leaves only the shortfall for the engine to fund in this same action.
    const canPay=action.type==='COVER_RENT' ? state.cash>=0 && state.cash<r.debt : state.cash>=r.debt
    if(r.debt<=0||!canPay||r.visits.some(v=>v.kind==='rent')&&(customersWaiting(state)||closingVisit(state,true)))return state
    entries=[{id:`action-${action.id}`,day:state.day,kind:'rent',amount:-r.debt,text:`向${RESIDENT.name}缴纳店铺房租 · ¥${r.debt} · 当前每 7 天 ¥${weeklyRent(state)}`}]
    next={...state,cash:state.cash-r.debt,resident:{...r,debt:0,visits:r.visits.filter(v=>v.kind!=='rent')}}
  }else{
    if(!visit||visit.id!==action.visitId||(action.type==='DEFER_RENT'?visit.kind!=='rent':visit.kind==='rent'))return state
    next={...state,resident:{...r,introducedLevel:visit.kind==='upgrade'?Math.max(r.introducedLevel,visit.level):r.introducedLevel,visits:r.visits.filter(v=>v.id!==visit.id)}}
    if(visit.kind==='appraisalReview'&&visit.accepted&&visit.cardUid)next={...next,cards:next.cards.map(card=>card.uid===visit.cardUid?{...card,authenticity:{counterfeit:true,quality:card.authenticity?.quality??1,assessment:'counterfeit' as const}}:card)}
  }
  return {...next,processed:[...state.processed,action.id].slice(-500),ledger:[...entries,...state.ledger].slice(0,100),finance:recordFinance(state,entries)}
}

export function validResident(r:ResidentState,day:number) {
  const integer=(n:number,min:number,max:number)=>Number.isSafeInteger(n)&&n>=min&&n<=max
  return !!r&&integer(r.lastRentDay,0,day)&&r.lastRentDay%7===0&&integer(r.introducedLevel,1,7)&&integer(r.debt,0,1_000_000_000)&&Array.isArray(r.visits)&&r.visits.length<=10&&new Set(r.visits.map(v=>v?.id)).size===r.visits.length&&r.visits.filter(v=>v?.kind==='rent').length<=1&&r.visits.every(v=>v&&typeof v.id==='string'&&v.id.length<100&&integer(v.day,1,day)&&(v.kind==='opening'?day===1&&v.id===OPENING_ID:v.kind==='rent'?v.day%7===0&&r.debt>0:v.kind==='finance'?v.id==='guide-bank':v.kind==='appraisal'?v.id==='appraisal-lesson':v.kind==='appraisalReview'?typeof v.accepted==='boolean'&&(v.accepted?typeof v.cardUid==='string'&&v.cardUid.length<200:v.cardUid===undefined):v.kind==='upgrade'&&integer(v.fromLevel,1,6)&&integer(v.level,v.fromLevel+1,7)))
}
