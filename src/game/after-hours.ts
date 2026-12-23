import { perfectGrades } from '../data/balance/history.json'
import {displayName} from '../lib/locale'
import { blindPool as blindPricing } from '../data/balance/auctions.json'
import { warehouseOpening } from './story/auction-events'
import { recordFinance } from './accounting'
import { gradingUnlocked, unlockLevel } from './progression'
import { cardValue, gradedCardValue, revalueCard } from './valuation'
import { perfectGradeValue } from './agency-pricing'
import { PRICING_REVISION } from './market-prices'
import { cardRarityLabel, classifyPullCard, PULL_TIERS, type PullTierId } from './pull-rates'
import { activityAvailable, isNightActivity, nightActivity, nightFinished, recordNightVisit } from './after-hours-visit'
import { randomStream, seedHash } from './random'
import type { AgencyId, BlindDraw, BlindPool, BlindRank, BusinessState, Card, CounterCustomer, GameAction, GameState, LedgerEntry, OwnedCard } from './types'

const LEGACY_SIZE = 12
const GRID_SIZE = 100
const REGULAR_TOTAL = 96
export const BLIND_AGENCIES: AgencyId[] = ['CCIC', 'PCG', 'CGC', 'PSA', 'BGS']
export const BLIND_AGENCY_LEVELS: Record<AgencyId,number> = {CCIC:3, PCG:3, CGC:4, PSA:5, BGS:5}
export const BLIND_RANKS = [1,2,3,4,5,6,7] as const
export const BLIND_QUOTAS: Record<BlindRank,number> = { 1:1, 2:3, 3:6, 4:10, 5:16, 6:24, 7:40 }
export const BLIND_RETURN_RATE = blindPricing.returnRate
// Keep the four jackpot slots at the end for reproducible draws and old save validation.
const slotRanks=BLIND_RANKS.flatMap(rank=>Array<BlindRank>(BLIND_QUOTAS[rank]).fill(rank)).reverse()
// Old stalls preserve the published prices and tier boundaries until restock.
const previousMinimums = blindPricing.previousPrices[0]?.rankMinimums??blindPricing.rankMinimums
const oldFloor = {CCIC:180,PCG:240,CGC:320,PSA:650,BGS:800}
const oldMultiplier = {CCIC:2,PCG:2.25,CGC:2.5,PSA:3,BGS:4}
const archivedCurve = (revision?: string) => revision !== PRICING_REVISION && perfectGrades.some(p=>p.pricingRevision===revision)
const minimumPrize = (agency:AgencyId,revision?:string) => {
  if (revision === PRICING_REVISION) return perfectGradeValue(1,agency)
  return archivedCurve(revision) ? perfectGradeValue(1,agency,revision) : oldFloor[agency]
}
function rankMinimumsFor(agency:AgencyId, prices:{rankMinimums:number[]; firstMinimumByAgency?:Partial<Record<AgencyId,number>>}=blindPricing) {
  const first=prices.firstMinimumByAgency?.[agency]
  return first===undefined?prices.rankMinimums:[first,...prices.rankMinimums.slice(1)]
}
function rankForValue(agency:AgencyId,value:number,revision?:string,minimums=rankMinimumsFor(agency)):BlindRank {
  if(revision!==PRICING_REVISION && !archivedCurve(revision)){
    if(value===oldFloor[agency])return 7
    const index=previousMinimums.findIndex(minimum=>value>=Math.round(minimum*oldMultiplier[agency]))
    return index<0?6:BLIND_RANKS[index]
  }
  const index=minimums.findIndex(minimum=>value>=perfectGradeValue(minimum,agency,revision===PRICING_REVISION?undefined:revision))
  return index<0?7:BLIND_RANKS[index]
}
const agencyForSeed = (seed:number) => BLIND_AGENCIES[seed % BLIND_AGENCIES.length]
export const BLIND_TIERS = PULL_TIERS.map((tier,index)=>({...tier, returnRate:[1,.9,.8,.7,.65,.6,.5][index]}))
export const blindTierOf = (pool:BlindPool) => BLIND_TIERS.find(t=>t.id===pool.tier)??BLIND_TIERS[Math.max(...pool.cards.map(c=>PULL_TIERS.findIndex(t=>t.id===classifyPullCard(c).tier)))]
export const blindPoolPrice = (cards:OwnedCard[],returnRate=BLIND_RETURN_RATE,step=blindPricing.priceStep) =>
  Math.max(10,Math.ceil(cards.reduce((sum,c)=>sum+c.value,0)/cards.length/returnRate/step)*step)
export const blindReturnRate = (pool:BlindPool) => pool.layout==='agency'?BLIND_RETURN_RATE:blindTierOf(pool).returnRate
function matchesTier(card:Card,tier:PullTierId) {
  return classifyPullCard(card).tier===tier && BLIND_TIERS.find(t=>t.id===tier)!.codes.split(' / ').includes(cardRarityLabel(card).replace(/档$/,''))
}
export const blindAgencyOf = (pool:BlindPool):AgencyId => pool.agency??pool.cards[0].gradingAgency??'PSA'
export const blindJackpots = (pool:BlindPool) => pool.layout ? pool.cards.slice(REGULAR_TOTAL) : [...pool.cards].sort((a,b)=>b.value-a.value).slice(0,3)
export function blindRankOf(pool:BlindPool,card:OwnedCard):BlindRank {
  // The displayed rank follows the validated slot even after a balance change.
  if(pool.layout==='agency')return slotRanks[pool.cards.findIndex(c=>c.uid===card.uid)]??rankForValue(blindAgencyOf(pool),card.value,card.pricingRevision)
  return blindJackpots(pool).some(c=>c.uid===card.uid)?2:7
}
const jackpotsGone = (pool:BlindPool) => blindJackpots(pool).every(c=>pool.drawn.includes(c.uid))
export const canRemindBlindRestock = (pool:BlindPool) => !pool.closed && pool.restockRequestedDay===undefined && pool.drawn.length<pool.cards.length && jackpotsGone(pool)

export function blindDrawHistory(pool:BlindPool):BlindDraw[] {
  const cards=new Map(pool.cards.map(c=>[c.uid,c]))
  const offset=pool.drawn.length-(pool.drawLog?.length??0)
  const current=pool.drawn.map((uid,i)=>{
    const card=cards.get(uid)!,rank=blindRankOf(pool,card)
    return {...pool.drawLog?.[i-offset],card,rank,jackpot:rank<=2}
  })
  const previous=(pool.previousDraws??[]).map((record):BlindDraw=>{
    if(record.rank!==undefined)return record
    // A legacy agency UID contains the original slot, even after restock.
    const slot=record.card.uid.match(/^blind-pool-\d+-(?:CCIC|PCG|CGC|PSA|BGS)-(\d+)$/)
    const rank=slot&&slotRanks[Number(slot[1])]
    return {...record,rank:rank&&(rank<=2)===record.jackpot?rank:record.jackpot?2:7}
  })
  return [...current.reverse(),...previous].slice(0,GRID_SIZE)
}
const clampRoll = (n: number) => Number.isFinite(n) ? Math.max(0, Math.min(.999999, n)) : .5
const sourceOK = (c: Card) => !!c && ['id', 'localId', 'name', 'setId', 'setName', 'source', 'image'].every(k => typeof c[k as keyof Card] === 'string' && !!c[k as keyof Card]) && ['ja', 'zh-tw'].includes(c.language)
const guestDone = (guest: CounterCustomer | undefined) => !guest || guest.stage === 'resolved' && (guest.items ?? []).every(item => item.status !== 'pending')

/** A resolved card is not a resolved visit while its batch still contains pending cards. */
export function afterHoursOpen(state: GameState): boolean {
  if(state.businessClosedDay!==state.day)return false
  const r = state.reception
  return !!r && r.day === state.day && r.queue.length === 0 && (r.retailQueue?.length ?? 0) === 0
    && guestDone(r.active) && guestDone(r.retail) && r.completed.every(guestDone) && (r.retailCompleted ?? []).every(guestDone)
}

const poolDay = (id: string) => {
  const match=id.match(/^blind-pool-([1-9]\d*)(?:-(?:common|rare|double|art|super|special|gold|(?:CCIC|PCG|CGC|PSA|BGS)(?:-v1)?))?$/)
  if (!match) return
  const day = Number(match[1])
  return Number.isSafeInteger(day) ? day : undefined
}

const BLIND_SHOPS = ['星愿福袋屋', '月光宝藏铺', '森林福袋亭', '橙光收藏屋', '晴风幸运铺', '海风卡牌屋']
const shopIndexOf = (pool: BlindPool) => pool.shopIndex ?? ((poolDay(pool.id) ?? 1) - 1) % BLIND_SHOPS.length
export const blindShopName = (pool: BlindPool) => BLIND_SHOPS[shopIndexOf(pool)]
export const blindOpenedSlots = (pool:BlindPool):number[] => pool.openedSlots??pool.drawn.map((_,index)=>index)

const needsRestock = (pool:BlindPool,day:number) => {
  const requested=pool.closed?.day??pool.restockRequestedDay??(pool.drawn.length===pool.cards.length?poolDay(pool.id):undefined)
  return requested!==undefined && requested<day
}

/** Keep a single active stall. Switching never regenerates a previously visited agency. */
export function prepareBlindPool(state:GameState, pool:Card[], rolls:number[], selected?:AgencyId):BlindPool|undefined {
  const current=state.blindPool
  const agency=selected??(current?blindAgencyOf(current):BLIND_AGENCIES[0])
  if(!BLIND_AGENCIES.includes(agency))return
  const previous=current&&agency===blindAgencyOf(current)?current:state.blindPools?.[agency]
  if(previous?.rankVersion===1&&!needsRestock(previous,state.day))return previous===current?undefined:previous

  // A same-day conversion must never reuse a certificate already issued by an old agency.
  const id=`blind-pool-${state.day}-${agency}-v1`
  const seed=seedHash(`${state.randomSeed??rolls.join(',')}:${id}`)
  const random=randomStream(String(seed))
  const seen=new Set<string>()
  const buckets=new Map(BLIND_RANKS.map(rank=>[rank,[] as {card:Card,value:number}[]]))
  const floor=perfectGradeValue(blindPricing.minimumRawPrice,agency)
  const minimums=rankMinimumsFor(agency)
  for(const card of pool){
    if(!sourceOK(card)||seen.has(card.id))continue
    const value=gradedCardValue(card,10,agency)
    if(value<floor)continue
    seen.add(card.id)
    buckets.get(rankForValue(agency,value,PRICING_REVISION,minimums))!.push({card,value})
  }
  // Draw the upper band first. Its actual cheapest slab determines how much
  // space to leave, so a high roll can admit more cards in the next band.
  let ceiling=Infinity
  const bands=[]
  for(const rank of BLIND_RANKS){
    const sources=buckets.get(rank)!.filter(p=>p.value<=ceiling)
    const count=BLIND_QUOTAS[rank]
    if(sources.length<count)return
    for(let i=0;i<count;i++){
      const choice=i+Math.floor(random()*(sources.length-i))
      const pick=sources[choice]
      sources[choice]=sources[i]
      sources[i]=pick
    }
    const picks=sources.slice(0,count).sort((a,b)=>b.value-a.value)
    ceiling=Math.floor(picks[count-1].value*100/(100+blindPricing.rankGapPercent))
    bands.push(picks)
  }
  const cards:OwnedCard[]=[]
  for(const band of bands.reverse()){
    for(const {card,value} of band){
      cards.push({...card,uid:`${id}-${cards.length}`,acquiredDay:state.day,
        value,pricingRevision:PRICING_REVISION,
        grade:10,gradingAgency:agency,gradingRule:'condition-v1',condition:{version:1,defects:[]},
        authenticity:{counterfeit:false,quality:1,assessment:'genuine'}})
    }
  }
  const previousDraws=previous?blindDrawHistory(previous):[]
  return {id,layout:'agency',rankVersion:1,agency,seed,cards,drawn:[],pricingVersion:2,price:blindPoolPrice(cards),
    shopIndex:BLIND_AGENCIES.indexOf(agency),...(previousDraws.length?{previousDraws}:{})}
}

/** Upgrade only unsold prizes. Already collected copies keep their serials and values. */
export function repairBlindTier(pool:BlindPool) {
  if(pool.layout!=='nine'||!pool.tier||pool.closed||pool.agency)return pool
  const tier=pool.tier
  const drawn=new Set(pool.drawn)
  const mixed=pool.cards.some(c=>c.gradingAgency!==pool.cards[0].gradingAgency)
  const repairTier=pool.rarityVersion!==3 && pool.cards.slice(0,REGULAR_TOTAL).every(c=>matchesTier(c,tier))
    && pool.cards.slice(REGULAR_TOTAL).some(c=>!drawn.has(c.uid)&&!matchesTier(c,tier))
  if(!mixed&&!repairTier)return pool
  const agency=agencyForSeed(pool.seed??poolDay(pool.id)!*7919)
  const cards=pool.cards.map(c=>{
    if(drawn.has(c.uid))return c
    return {...c,gradingAgency:agency,value:gradedCardValue(c,10,agency),pricingRevision:PRICING_REVISION}
  })
  // An old BGS jackpot can lose its edge when regraded at the same agency.
  const regular=cards.slice(0,REGULAR_TOTAL).filter(c=>!drawn.has(c.uid))
  const ceiling=Math.max(...regular.map(c=>c.value))
  const eligible=pool.cards.slice(0,REGULAR_TOTAL).map(card=>({card,value:gradedCardValue(card,10,agency),base:cardValue(card)}))
    .filter(entry=>entry.value>=ceiling)
  const candidates=[...new Map(eligible.map(q=>[q.card.language+':'+q.card.id,q])).values()]
    .sort((a,b)=>b.base-a.base).slice(0,4)
  let replacements=0
  for(let i=REGULAR_TOTAL;i<cards.length;i++){
    const c=cards[i]
    if(drawn.has(c.uid)||c.value>=ceiling&&(!repairTier||matchesTier(c,tier)))continue
    const {card,value}=candidates[replacements++%candidates.length]
    cards[i]={...card,uid:c.uid,acquiredDay:c.acquiredDay,gradingAgency:agency,value,pricingRevision:PRICING_REVISION}
  }
  return {...pool,cards,agency,legacyDrawCount:drawn.size,rarityVersion:repairTier?3 as const:pool.rarityVersion,
    price:blindPoolPrice(cards,blindTierOf(pool).returnRate)}
}

function matchesPoolTiers(pool: BlindPool, catalog: 'current' | 'pre-index') {
  return pool.cards.every((card, index) => {
    const tier = classifyPullCard(card, catalog).tier
    if(pool.rarityVersion===3&&pool.tier&&!pool.drawn.includes(card.uid))return matchesTier(card,pool.tier)
    return tier === pool.tier || index>=REGULAR_TOTAL && ['super', 'special', 'gold'].includes(tier)
  })
}

export function validBlindPool(pool: BlindPool, validCard: (card: OwnedCard) => boolean, currentDay?: number): boolean {
  const nine=pool?.layout==='nine',agency=pool?.layout==='agency',size=nine||agency?GRID_SIZE:LEGACY_SIZE
  if (!pool || typeof pool.id !== 'string' || !poolDay(pool.id) || !Number.isSafeInteger(pool.price) || pool.price < 10 || pool.price > 1_000_000
    || pool.layout!==undefined&&!nine&&!agency || !Array.isArray(pool.cards) || pool.cards.length !== size || !Array.isArray(pool.drawn) || pool.drawn.length > size) return false
  const createdDay = poolDay(pool.id)!
  if(pool.pricingVersion!==undefined&&pool.pricingVersion!==2||pool.seed!==undefined&&(!Number.isSafeInteger(pool.seed)||pool.seed<0||pool.seed>0xffffffff))return false
  if(nine&&(!pool.tier||pool.openedSlots!==undefined))return false
  if(pool.rankVersion!==undefined&&(!agency||pool.rankVersion!==1||pool.rarityVersion!==undefined))return false
  if(agency&&(!pool.agency||!BLIND_AGENCIES.includes(pool.agency)||pool.id!==`blind-pool-${createdDay}-${pool.agency}${pool.rankVersion?'-v1':''}`
    ||pool.tier!==undefined||pool.openedSlots!==undefined||pool.legacyDrawCount!==undefined||pool.seed===undefined
    ||pool.pricingVersion!==2||pool.closed?.reason==='dismissed'))return false
  const regular=nine?pool.cards.slice(0,REGULAR_TOTAL):pool.cards
  if(pool.rarityVersion!==undefined && pool.rarityVersion!==2 && pool.rarityVersion!==3)return false
  if(pool.tier!==undefined&&(!BLIND_TIERS.some(t=>t.id===pool.tier)||pool.pricingVersion!==2))return false
  if (currentDay !== undefined && createdDay > currentDay) return false
  if(pool.openedSlots!==undefined&&(!Array.isArray(pool.openedSlots)||pool.openedSlots.length!==pool.drawn.length||new Set(pool.openedSlots).size!==pool.openedSlots.length||!pool.openedSlots.every(slot=>Number.isSafeInteger(slot)&&slot>=0&&slot<size)))return false
  if (pool.shopIndex !== undefined && (!Number.isSafeInteger(pool.shopIndex) || pool.shopIndex < 0 || pool.shopIndex >= BLIND_SHOPS.length)) return false
  if (pool.closed !== undefined && (!pool.closed || !Number.isSafeInteger(pool.closed.day) || pool.closed.day < createdDay
    || currentDay !== undefined && pool.closed.day > currentDay
    || !['dismissed', 'sold-out'].includes(pool.closed.reason)
    || (pool.closed.reason === 'sold-out' ? pool.drawn.length !== size : pool.drawn.length === size))) return false
  if (!pool.cards.every(c => c && validCard(c) && typeof c.uid === 'string' && !!c.uid && Number.isSafeInteger(c.value) && c.value > 0
    && c.grade === 10 && (nine||agency ? !!c.gradingAgency&&BLIND_AGENCIES.includes(c.gradingAgency) : c.gradingAgency === 'PSA') && c.gradingRule === 'condition-v1' && c.condition?.version === 1
    && Array.isArray(c.condition.defects) && c.condition.defects.length === 0
    && c.authenticity?.counterfeit === false && c.authenticity.assessment === 'genuine')) return false
  // A saved shop must match one whole catalog, even if a later print index filled missing codes.
  if (pool.tier && !matchesPoolTiers(pool, 'current')
    && (pool.rarityVersion !== undefined || !matchesPoolTiers(pool, 'pre-index'))) return false
  if(agency){
    if(new Set(pool.cards.map(c=>c.id)).size!==size||pool.cards.some((c,i)=>{
      if(c.uid!==`${pool.id}-${i}`||c.gradingAgency!==pool.agency)return true
      const expected=slotRanks[i]
      if(!pool.rankVersion)return !matchesTier(c,PULL_TIERS[7-expected].id)
      return c.value<minimumPrize(pool.agency!,c.pricingRevision)
        ||(expected===slotRanks[i-1]&&pool.cards[i-1].value<c.value)
    }))return false
  }else if(pool.agency!==undefined&&(!nine||pool.agency!==agencyForSeed(pool.seed??createdDay*7919)))return false
  if(pool.legacyDrawCount!==undefined&&(!pool.agency||!Number.isSafeInteger(pool.legacyDrawCount)
    ||pool.legacyDrawCount<0||pool.legacyDrawCount>pool.drawn.length))return false
  if(nine){
    const legacy=new Set(pool.drawn.slice(0,pool.legacyDrawCount??0))
    if(pool.agency&&pool.cards.some(c=>!legacy.has(c.uid)&&c.gradingAgency!==pool.agency))return false
    const ceiling=Math.max(...regular.filter(c=>!legacy.has(c.uid)).map(c=>c.value))
    const allowTies=pool.legacyDrawCount!==undefined||pool.cards.every(c=>c.value===ceiling)
    if(pool.cards.slice(REGULAR_TOTAL).some(c=>!legacy.has(c.uid)&&(allowTies?c.value<ceiling:c.value<=ceiling)))return false
  }
  const validDay=(day:number)=>Number.isSafeInteger(day)&&day>=createdDay&&(currentDay===undefined||day<=currentDay)
  if(pool.restockRequestedDay!==undefined&&(!validDay(pool.restockRequestedDay)||!jackpotsGone(pool)
    ||pool.closed!==undefined&&pool.closed.day<pool.restockRequestedDay))return false
  if(pool.drawLog!==undefined&&(!Array.isArray(pool.drawLog)||pool.drawLog.length>pool.drawn.length||
    !pool.drawLog.every(record=>record&&validDay(record.day)&&Number.isSafeInteger(record.price)&&record.price>0)))return false
  if(pool.previousDraws!==undefined&&(!agency||!Array.isArray(pool.previousDraws)
    ||pool.previousDraws.length+pool.drawn.length>GRID_SIZE||!pool.previousDraws.every(record=>record&&typeof record.jackpot==='boolean'
      &&record.card&&validCard(record.card)&&record.card.grade===10&&typeof record.card.uid==='string'
      &&(record.rank===undefined?!pool.rankVersion:BLIND_RANKS.includes(record.rank)&&record.jackpot===(record.rank<=2))
      &&(record.day===undefined||Number.isSafeInteger(record.day)&&record.day>=1&&(
        record.day<createdDay||record.day===createdDay&&pool.rankVersion===1&&!record.card.uid.includes('-v1-')))
      &&(record.price===undefined||Number.isSafeInteger(record.price)&&record.price>0))))return false
  const ids = new Set(pool.cards.map(c => c.uid))
  if(ids.size!==size||new Set(pool.drawn).size!==pool.drawn.length||!pool.drawn.every(uid=>typeof uid==='string'&&ids.has(uid)))return false
  if(pool.pricingVersion!==2)return pool.price===Math.max(100,Math.round(pool.cards.reduce((n,c)=>n+c.value,0)/size*.65))
  // One price table must account for the whole saved stall, not just each prize independently.
  return [blindPricing,...blindPricing.previousPrices].some(prices=>{
    const rate=agency?prices.returnRate:blindReturnRate(pool)
    if(pool.price!==blindPoolPrice(pool.cards,rate,prices.priceStep))return false
    if(pool.rankVersion && prices.rankGapPercent!==undefined && prices.minimumRawPrice!==undefined){
      // Within each band cards descend in price, with the lowest band stored first.
      const revision=pool.cards[0].pricingRevision
      let start=0, floor=perfectGradeValue(prices.minimumRawPrice,pool.agency!,revision===PRICING_REVISION?undefined:revision)
      for(const rank of [...BLIND_RANKS].reverse()){
        const end=start+BLIND_QUOTAS[rank]
        if(pool.cards[end-1].value<floor)return false
        floor=Math.ceil(pool.cards[start].value*(100+prices.rankGapPercent)/100)
        start=end
      }
    }
    if(!pool.rankVersion)return true
    const minimums=rankMinimumsFor(pool.agency!,prices)
    return pool.cards.every((c,i)=>rankForValue(pool.agency!,c.value,c.pricingRevision,minimums)===slotRanks[i])
  })
}

function finish(state: GameState, id: string, entries: Omit<LedgerEntry, 'id' | 'day'>[] = []): GameState {
  const added = entries.map((entry, i) => ({...entry, id:`${id}-${i}`, day:state.day}))
  return {...state, finance:recordFinance(state, added), processed:[...state.processed, id].slice(-500), ledger:[...added, ...state.ledger].slice(0,100)}
}

export function afterHoursReducer(state: GameState, action: GameAction): GameState | undefined {
  if (!['PREPARE_BLIND_POOL','SELECT_BLIND_AGENCY','ENTER_AFTER_HOURS','EXIT_AFTER_HOURS','DRAW_BLIND_BOX','REMIND_BLIND_RESTOCK'].includes(action.type)) return undefined
  if (!('id' in action) || !action.id || state.processed.includes(action.id)) return state
  if(action.type==='ENTER_AFTER_HOURS'){
    if(!afterHoursOpen(state)||unlockLevel(state)<2||action.activity==='blind'&&!gradingUnlocked(state)||!isNightActivity(action.activity)||!activityAvailable(state,action.activity))return state
    return finish(recordNightVisit(state,action.activity),action.id)
  }
  if(action.type==='EXIT_AFTER_HOURS'){
    const activity = nightActivity(state)
    if(!activity || nightFinished(state))return state
    return finish({...state,afterHoursVisit:{day:state.day,activity,closed:true}},action.id)
  }
  if (action.type === 'PREPARE_BLIND_POOL') {
    if(!gradingUnlocked(state))return state
    const blindPool=prepareBlindPool(state,action.pool,action.rolls)
    let blindPools=state.blindPools
    for(const agency of BLIND_AGENCIES){
      const saved=blindPools?.[agency]
      if(!saved||saved.rankVersion===1&&!needsRestock(saved,state.day))continue
      const next=prepareBlindPool(state,action.pool,action.rolls,agency)
      if(next)blindPools={...blindPools,[agency]:next}
    }
    if(!blindPool&&blindPools===state.blindPools)return state
    return finish({...state,blindPool:blindPool??state.blindPool,blindPools},action.id)
  }
  let pool = state.blindPool
  if (!afterHoursOpen(state) || unlockLevel(state) < 2 || !gradingUnlocked(state) || !activityAvailable(state,'blind') || !pool || unlockLevel(state)<BLIND_AGENCY_LEVELS[blindAgencyOf(pool)] || !validBlindPool(pool, sourceOK, state.day)) return state
  if(action.type==='SELECT_BLIND_AGENCY'){
    if(action.poolId!==pool.id||action.agency===blindAgencyOf(pool)||!BLIND_AGENCIES.includes(action.agency)||unlockLevel(state)<BLIND_AGENCY_LEVELS[action.agency])return state
    const next=prepareBlindPool(state,action.pool,[],action.agency)
    if(!next||!validBlindPool(next,sourceOK,state.day))return state
    const blindPools={...state.blindPools,[blindAgencyOf(pool)]:pool}
    delete blindPools[action.agency]
    return finish({...recordNightVisit(state,'blind'),blindPool:next,blindPools},action.id)
  }
  if(pool.closed||needsRestock(pool,state.day))return state
  if(action.type==='REMIND_BLIND_RESTOCK'){
    if(action.poolId!==pool.id||!canRemindBlindRestock(pool))return state
    return finish({...recordNightVisit(state,'blind'),blindPool:{...pool,restockRequestedDay:state.day}},action.id)
  }
  if(action.type!=='DRAW_BLIND_BOX')return state
  if(pool.pricingVersion!==2)pool={...pool,pricingVersion:2,price:blindPoolPrice(pool.cards,blindReturnRate(pool))}
  const drawn = new Set(pool.drawn), remaining = pool.cards.filter(c => !drawn.has(c.uid))
  if (!remaining.length) return state
  if (action.expectedDrawCount !== undefined && action.expectedDrawCount !== pool.drawn.length) return state
  if (state.cash < pool.price || !Number.isFinite(action.roll)) return state
  if(action.poolId!==undefined&&action.poolId!==pool.id)return state
  if(pool.layout&&action.slot!==undefined)return state
  if(!pool.layout){
    const opened=blindOpenedSlots(pool)
    const slot=action.slot??pool.cards.findIndex((_,i)=>!opened.includes(i))
    if(!Number.isSafeInteger(slot)||slot<0||slot>=LEGACY_SIZE||opened.includes(slot))return state
    pool={...pool,openedSlots:[...opened,slot]}
  }
  const card = remaining[Math.floor(clampRoll(action.roll) * remaining.length)]
  if (state.cards.some(c => c.uid === card.uid) || state.listings.some(l => l.card?.uid === card.uid) || state.gradingJobs.some(j => j.card.uid === card.uid)) return state
  const blindPool:BlindPool={...pool,drawn:[...pool.drawn,card.uid],
    drawLog:[...(pool.drawLog??[]),{day:state.day,price:pool.price}],
    ...(pool.previousDraws?{previousDraws:pool.previousDraws.slice(0,GRID_SIZE-pool.drawn.length-1)}:{}),
    ...(remaining.length===1?{closed:{day:state.day,reason:'sold-out'}}:{})}
  return finish({...recordNightVisit(state,'blind'), cash:state.cash - pool.price,
    cards:[...state.cards, {...revalueCard(card),acquiredDay:state.day,costBasis:pool.price}],blindPool},action.id,
    [{kind:'purchase', amount:-pool.price, text:`10分福袋 · 获得 ${displayName(card.name)} · 奖池剩余 ${remaining.length - 1}/${pool.cards.length}`}])
}

/** Call only for a newly generated business day; old saved auctions retain their original contents. */
export function normalizeTrueAuction(business: BusinessState): BusinessState {
  const a = business.auction
  return {...business, auction:{...a, ...warehouseOpening(business.day,a.cards.length),
    cards:a.cards.map(card => ({...card, authenticity:{counterfeit:false, quality:1, assessment:'genuine'}})),
  }}
}
