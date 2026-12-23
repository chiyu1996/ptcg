import {displayName} from '../lib/locale'
import { COMMISSION_RATES } from './commission-rates'
import { warehouse } from '../data/balance/auctions.json'
import { postage } from '../data/balance/grading-prices.json'
import { detection, market, visitors } from '../data/balance/market.json'
import { commissionPercent, CONSIGNMENT_COMMISSION } from './consignment'
import { prepareAppraisalLesson } from './appraisal-lesson'
import { confirmOwnedCard, fakeSlabFor, displayedCard, displayGrade } from './authenticity'
import { GRADING_FEES } from './agency-pricing'
import { conditionOf, isCardCondition } from './condition'
import { rollAgencyGrade, scoreAtAgency, validSavedEstimate } from './grading-instrument'
import { unlockLevel } from './progression'
import { canPlaceInCabinet } from './sale-cabinet'
import { industryStory } from './industry'
import { marketCardName, marketPokemon, prepareMarketEvents } from './market-events'
import { warehouseEvents, warehouseOpening } from './story/auction-events'
import { advanceAuction, auctionStarted, prepareAuction } from './auction-session'
import { validAuctionSession } from './auction-validation'
import { gameRandom } from './random'
import { drawBidders } from './auction-bidders'
import { shopTier } from './shop-tiers'
import { RAW_CARD_AGENCY } from './scoring'
import { cardValue, gradedCardValue, ownCard } from './valuation'
import { recordFinance } from './accounting'
import { allocateCardCosts } from './cost-basis'
import { prepareReception } from './reception'
import { validAuthenticity } from './owner'
import { afterHoursOpen, normalizeTrueAuction } from './after-hours'
import { activityAvailable, nightActivity, recordNightVisit } from './after-hours-visit'
import { classifyPullCard, PULL_TIERS } from './pull-rates'
import type { AgencyId, BusinessState, Card, GameAction, GameState, LedgerEntry, MarketTarget, OwnedCard, VisitorOffer } from './types'

export const AGENCIES: readonly { id: AgencyId; level: number; fee: number; days: number; detection: number; description: string }[] = [
  {id:'CCIC',level:3,fee:GRADING_FEES.CCIC,days:postage.slow.days,detection:detection.restoration.CCIC,description:'基础认证通道，适合初期周转'},
  {id:'PCG',level:3,fee:GRADING_FEES.PCG,days:postage.slow.days,detection:detection.restoration.PCG,description:'进阶收藏通道，提供分项记录'},
  {id:'CGC',level:4,fee:GRADING_FEES.CGC,days:postage.slow.days,detection:detection.restoration.CGC,description:'支持半分评级，修复审查更细'},
  {id:'BGS',level:5,fee:GRADING_FEES.BGS,days:postage.slow.days,detection:detection.restoration.BGS,description:'支持半分评级，保留品相分项'},
  {id:'PSA',level:5,fee:GRADING_FEES.PSA,days:postage.slow.days,detection:detection.restoration.PSA,description:'高阶认证通道，修复识别风险最高'},
]
export const agencyFor = (id: AgencyId = 'CCIC') => AGENCIES.find(a => a.id === id)
export function detectionChance(card:OwnedCard,id:AgencyId) {
  const attempts=card.restoration
  if(!attempts?.length)return 0
  const multiplier=Math.max(...attempts.map(r=>COMMISSION_RATES[r.tier??'normal'].repairDetection))
  return Math.min(detection.maximum,(agencyFor(id)?.detection??1)*multiplier+(attempts.length-1)*detection.perExtraRepair)
}
export const counterfeitDetectionChance = (card: OwnedCard) => card.authenticity?.counterfeit ? card.authenticity.forged ? detection.forged : detection.counterfeit : 0
export function agencyGrade(card: OwnedCard, id: AgencyId, state: GameState) {
  // Keep the issuing draw separate from counterfeit and repair detection.
  const roll = gameRandom(state, `grade-score:${card.uid}:${id}:${card.gradingHistory?.length ?? 0}`)()
  return rollAgencyGrade(conditionOf(card), id, roll)
}
export function estimatedAgencyGrade(card: OwnedCard, id: AgencyId = RAW_CARD_AGENCY) {
  const condition = conditionOf(card), found = new Set(card.inspectedDefectIds ?? [])
  return scoreAtAgency({...condition, defects:condition.defects.filter(mark=>found.has(mark.id))}, id)
}
export { gradeMultiplier } from './valuation'

export function matchesMarket(card: OwnedCard, target: MarketTarget) {
  if (target.kind === 'rarity') return classifyPullCard(card).tier === target.key
  if (target.kind === 'pokemon') return marketPokemon(card).includes(target.key)
  if (target.kind === 'cardName') return marketCardName(card) === target.key
  if (target.kind === 'set') return card.setId.toUpperCase() === target.key.toUpperCase()
  if (target.kind === 'language') return card.language === target.key
  if (target.kind === 'graded') return !!card.grade
  if (target.kind === 'name') return card.name.includes(target.key)
  return cardValue(card) >= market.legacyRareThreshold
}
export function marketEvents(card: OwnedCard, state: GameState) {
  return (state.business?.events ?? []).filter(e => e.startDay <= state.day && e.endDay >= state.day && matchesMarket(card,e.target))
}
export function marketAdjustment(card: OwnedCard, state: GameState, base = card.value) {
  const factor = marketEvents(card,state).reduce((v,e) => v * e.multiplier,1)
  const multiplier = Math.max(market.minimumMultiplier,Math.min(market.maximumMultiplier,factor))
  return { base, multiplier, price: Math.max(1, Math.round(base * multiplier)) }
}
export function marketValue(card: OwnedCard, state: GameState) {
  if(card.fakeSlab&&!card.slabExposed)card=displayedCard(card)
  else if(card.authenticity?.assessment==='counterfeit'&&!card.authenticity.certified)return Math.max(1,Math.round(card.value*market.counterfeitMultiplier))
  return marketAdjustment(card,state).price
}
export function listingValue(listing: GameState['listings'][number], state: GameState) {
  return listing.card ? marketValue(listing.card,state) : listing.basePrice
}
const roll = (n: number) => Number.isFinite(n) ? Math.max(0,Math.min(.999999,n)) : .5
const priceOK = (n: number) => Number.isSafeInteger(n) && n > 0 && n <= 1000000
const validSource = (c: Card) => c && typeof c.id === 'string' && typeof c.name === 'string' && typeof c.setId === 'string' && typeof c.localId === 'string' && typeof c.setName === 'string' && typeof c.source === 'string' && !!c.image && ['ja','zh-tw'].includes(c.language)

function prepare(state: GameState, pool: Card[], rolls: number[]): BusinessState | undefined {
  const valid = pool.filter(validSource).sort((a,b)=>`${a.language}:${a.setId}:${a.localId}:${a.id}`.localeCompare(`${b.language}:${b.setId}:${b.localId}:${b.id}`))
  if (!valid.length) return
  let cursor=0
  const random=()=>roll(rolls[cursor++ % Math.max(1,rolls.length)] ?? .5)
  const ranked=valid.map(card=>({card,value:cardValue(card)})).sort((a,b)=>b.value-a.value)
  const valuable=ranked.filter(c=>c.value>=visitors.consignmentThreshold)
  const consignmentPool=(valuable.length?valuable:ranked.filter(c=>c.value>=ranked[0].value*visitors.consignmentFallbackShare)).map(c=>c.card)
  const sample=(choices=valid)=>choices[Math.floor(random()*choices.length)]
  // Visitors bring a mixture of tradeable singles, rather than following set card counts.
  const prestige = shopTier(state).tier-1
  const sellerBands=visitors.sellerBands.map((band,index,bands)=>{
    const minimum=bands[index-1]?.below??0
    const maximum=band.below??Infinity
    const cards=ranked.filter(c=>c.value>=minimum&&c.value<maximum).map(c=>c.card)
    return {weight:band.weight+prestige*band.weightPerUpgrade,cards}
  }).filter(b=>b.cards.length)
  const sampleSeller=(first:boolean)=>{
    const interesting=ranked.filter(c=>c.value>=visitors.firstCardThreshold+prestige*visitors.firstCardPerUpgrade).map(c=>c.card)
    if(first&&interesting.length)return sample(interesting)
    let n=random()*sellerBands.reduce((sum,b)=>sum+b.weight,0)
    for(const band of sellerBands){if(n<band.weight)return sample(band.cards);n-=band.weight}
    return sample(sellerBands.at(-1)!.cards)
  }
  const example=sample()
  const story=industryStory(state)
  const events=prepareMarketEvents(state,valid,random,story?.event)
  const temp={...state,business:{events} as BusinessState}
  const sellers=['小林','阿岚','柚子']
  // A local owner can bring an externally graded card before the shop offers PSA.
  // Only existing wear qualifies. Keep the rest of the daily draws unchanged.
  const offerWornSlab=(card:OwnedCard)=>{
    if(prestige<3||card.grade||card.fakeSlab||card.authenticity?.counterfeit)return
    const grade=agencyGrade(card,'PSA',state)
    if(grade>6)return
    card.grade=grade
    card.gradingAgency='PSA'
    card.gradingRule='condition-v1'
    card.value=gradedCardValue(card,grade,'PSA')
  }
  const gradeAuctionCard=(card:OwnedCard)=>{
    const agency:AgencyId=prestige>=4?'PSA':prestige>=3?'CGC':'CCIC'
    const grade=agencyGrade(card,agency,state)
    card.grade=grade
    card.gradingAgency=agency
    card.gradingRule='condition-v1'
    card.value=gradedCardValue(card,grade,agency)
  }
  const askingPrice=(card:OwnedCard,draw:number)=>Math.max(1,Math.round(marketValue(card,temp)*(visitors.asking.base+draw*visitors.asking.spread)))
  const minimumPrice=(asking:number,draw:number)=>Math.round(asking*(visitors.minimumShare.base+draw*visitors.minimumShare.spread))
  const offers: VisitorOffer[]=sellers.flatMap((seller,i)=>Array.from({length:2+Math.floor(random()*3)},(_,j)=>{
    const source=i===2?sample(consignmentPool):sampleSeller(j===0),card=ownCard(source,`visitor-${state.randomSeed??'legacy'}-${state.day}-${i}-${j}-${source.language}-${source.id}`,state.day)
    if(random()<visitors.counterfeitChance){
      const quality=(1+Math.floor(random()*3)) as 1|2|3
      // Use a separate stream so a new label never changes later customers or auction lots.
      const label=gameRandom(state,'visitor-label:'+card.uid)
      if(i!==2&&prestige>=2&&label()<prestige*visitors.gradedChancePerUpgrade){
        const choices=AGENCIES.filter(a=>a.level<=unlockLevel(state))
        const agency=choices[Math.floor(label()*choices.length)].id
        card.fakeSlab=fakeSlabFor(card,agency,label()<.5?9:10,state)
      }else card.authenticity={counterfeit:true,quality,assessment:'unverified'}
    }else if(prestige>=2&&random()<prestige*visitors.gradedChancePerUpgrade){
      const choices=AGENCIES.filter(a=>a.level<=unlockLevel(state))
      if(choices.length){
        const agency=choices[Math.floor(random()*choices.length)].id
        card.gradingAgency=agency; card.grade=agencyGrade(card,agency,state); card.gradingRule='condition-v1'
        card.value=gradedCardValue(card,card.grade,agency)
      }
    }
    if(i===0&&j===0)offerWornSlab(card)
    const asking=i===2?Math.max(1,Math.round(marketValue(card,temp)*visitors.consignmentAskingMultiplier)):askingPrice(card,random())
    return {id:`offer-${state.day}-${i}-${j}`,visitId:`offer-${state.day}-${i}`,seller,card,kind:i===2?'consign' as const:'sell' as const,asking,minimum:minimumPrice(asking,random()),status:'open' as const,attempts:0,expiresDay:state.day}
  }))
  if(story?.topic==='theft'){
    const choose=gameRandom(state,`slab-arrivals:${state.day}`)
    const sellers=offers.filter(o=>o.kind==='sell').map(offer=>({offer,draw:choose()})).sort((a,b)=>a.draw-b.draw)
    // The same agencies, labels and price calculation apply to all of these slabs.
    for(const [index,{offer}] of sellers.slice(0,3).entries()){
      const card=offer.card
      delete card.fakeSlab
      card.authenticity={counterfeit:false,quality:1,assessment:'genuine'}
      card.gradingAgency='PSA';card.gradingRule='condition-v1';card.grade=agencyGrade(card,'PSA',state)
      card.value=gradedCardValue(card,card.grade,'PSA')
      if(index===0)card.certificateRevokesDay=story.start+2
      offer.asking=Math.min(1_000_000,askingPrice(card,choose()))
      offer.minimum=minimumPrice(offer.asking,choose())
    }
  }
  const count=3+Math.floor(random()*4)
  const premium = valid.filter(c => cardValue(c) >= 20)
  const poolForSale = premium.length >= count ? premium : valid
  const cards=Array.from({length:count},(_,i)=>{
    const c=sample(poolForSale)
    const card=ownCard(c,`auction-${state.day}-${i}-${c.language}-${c.id}`,state.day)
    if(i===0)offerWornSlab(card)
    if(i===count-1&&!card.grade)gradeAuctionCard(card)
    return card
  })
  const total=cards.reduce((n,c)=>n+marketValue(c,temp),0),increment=Math.max(1,Math.round(total*warehouse.incrementShare))
  const {tells,auctioneer}=warehouseEvents
  const names=drawBidders(state,'warehouse',3)
  const bidders=[tells.optimistic,tells.cautious,tells.experienced].map((tell,i)=>({
    name:names[i],tell,ceiling:Math.max(increment,Math.round(total*(warehouse.budget.base+random()*warehouse.budget.spread)))
  }))
  return {day:state.day,events,offers,auction:{
    id:`auction-${state.day}`,...warehouseOpening(state.day,count,{setId:example.setId,poolSize:valid.length}),
    cards,bidders,currentBid:Math.max(1,Math.round(total*warehouse.openingShare)),increment,leader:auctioneer,round:0,status:'active',
  }}
}

function finish(state: GameState, id: string, entries: Omit<LedgerEntry,'id'|'day'>[] = []): GameState {
  const added=entries.map((e,i)=>({...e,id:`${id}-${i}`,day:state.day}))
  return {...state,finance:recordFinance(state,added),processed:[...state.processed,id].slice(-500),ledger:[...added,...state.ledger].slice(0,100)}
}

export function businessReducer(state: GameState, action: GameAction): GameState | undefined {
  if(action.type==='RESET')return
  if(action.type==='PREPARE_BUSINESS'){
    if(state.business?.day===state.day)return state
    const business=prepare(state,action.pool,action.rolls)
    if(!business)return state
    const prepared = normalizeTrueAuction(business)
    const marketState = {...state,business:prepared}
    prepared.auction = prepareAuction(prepared.auction,state,c=>marketValue(c,marketState))
    return finish(prepareReception(prepareAppraisalLesson(state,prepared)),action.id)
  }
  if(['BUY_VISITOR_CARD','ACCEPT_CONSIGNMENT','DECLINE_OFFER'].includes(action.type)){
    if(state.reception)return state
    if(!('offerId' in action)||state.business?.day!==state.day)return state
    const business=state.business,offer=business.offers.find(o=>o.id===action.offerId&&o.status==='open'&&o.expiresDay>=state.day)
    if(!offer)return state
    const update=(value:Partial<VisitorOffer>)=>({...business,offers:business.offers.map(o=>o.id===offer.id?{...o,...value}:o)})
    if(action.type==='DECLINE_OFFER')return finish({...state,business:update({status:'declined'})},action.id)
    if(action.type==='BUY_VISITOR_CARD'){
      if(offer.kind!=='sell'||!priceOK(action.price)||action.price>offer.asking||state.cash<action.price||offer.attempts>=3)return state
      if(action.price<offer.minimum)return finish({...state,business:update({attempts:offer.attempts+1,status:offer.attempts>=2?'declined':'open'})},action.id)
      return finish({...state,cash:state.cash-action.price,cards:[...state.cards,{...confirmOwnedCard(offer.card),costBasis:action.price}],business:update({status:'accepted'})},action.id,[{kind:'purchase',amount:-action.price,text:`向 ${offer.seller} 收购 ${displayName(offer.card.name)}`}])
    }
    if(action.type==='ACCEPT_CONSIGNMENT'){
      if(offer.kind!=='consign'||!canPlaceInCabinet(state,!!displayGrade(offer.card)))return state
      const c=offer.card
      return finish({...state,business:update({status:'accepted'}),listings:[...state.listings,{id:offer.id,kind:'card',card:c,name:c.name,quantity:1,price:offer.asking,basePrice:c.value,image:c.image,consignment:{owner:offer.seller,commission:CONSIGNMENT_COMMISSION,expiresDay:state.day+3,agreedPrice:offer.asking}}]},action.id,[{kind:'consignment',amount:0,text:`接受 ${offer.seller} 的 ${displayName(c.name)} 寄售 · 基准价 ¥${offer.asking} · 基准价 ${commissionPercent}% 佣金 · 第 ${state.day+3} 天到期`}])
    }
  }
  if(action.type==='AUCTION_START'||action.type==='AUCTION_BID'||action.type==='AUCTION_FOLD'||action.type==='AUCTION_TICK'||action.type==='AUCTION_NEXT'){
    const business=state.business,a=business?.auction
    if(!business||business.day!==state.day||!a||a.status!=='active'||unlockLevel(state)<2||!afterHoursOpen(state)||!activityAvailable(state,'auction'))return state
    if(action.auctionId!==undefined&&action.auctionId!==a.id||'round' in action&&action.round!==undefined&&action.round!==a.round)return state
    if(action.type==='AUCTION_START'){
      if(nightActivity(state)!=='auction'||action.auctionId!==a.id||auctionStarted(a))return state
      return finish({...state,business:{...business,auction:{...a,started:true}}},action.id)
    }
    if(!auctionStarted(a))return state
    if(a.session){
      const auction=advanceAuction(a,action,state.cash)
      if(auction===a)return state
      const next={...recordNightVisit(state,'auction'),business:{...business,auction}}
      const index=a.session.index
      const lot=auction.session!.lots[index]
      if(action.type!=='AUCTION_TICK'||lot.winner!=='player')return finish(next,action.id)
      const price=auction.currentBid
      const card={...a.cards[index],costBasis:price}
      return finish({...next,cash:state.cash-price,cards:[...state.cards,card]},action.id,
        [{kind:'auction',amount:-price,text:`星光拍卖会 · ${displayName(card.name)} 成交`}])
    }
    // Keep an already prepared, whole-batch auction on its original terms.
    if(action.type!=='AUCTION_BID'&&action.type!=='AUCTION_FOLD')return state
    if(action.type==='AUCTION_FOLD')return finish({...recordNightVisit(state,'auction'),business:{...business,auction:{...a,status:'lost',log:[...a.log,warehouseEvents.fold].slice(-12)}}},action.id)
    const bid=a.currentBid+a.increment
    if(!priceOK(bid)||state.cash<bid)return state
    state=recordNightVisit(state,'auction')
    const competitor=[...a.bidders].filter(b=>priceOK(bid+a.increment)&&b.ceiling>=bid+a.increment).sort((x,y)=>x.ceiling-y.ceiling)[0]
    if(competitor){
      const currentBid=bid+a.increment
      const log=[...a.log,warehouseEvents.bid(bid),warehouseEvents.counter(competitor.name,currentBid,competitor.tell)].slice(-12)
      return finish({...state,business:{...business,auction:{...a,round:a.round+1,leader:competitor.name,currentBid,log}}},action.id)
    }
    const log=[...a.log,warehouseEvents.won(bid,a.cards.length)].slice(-12)
    return finish({...state,cash:state.cash-bid,cards:[...state.cards,...allocateCardCosts(a.cards,bid)],business:{...business,auction:{...a,round:a.round+1,leader:'player',currentBid:bid,status:'won',log}}},action.id,[{kind:'auction',amount:-bid,text:`真品卡牌竞拍成交 · ${a.cards.length} 张卡牌入库`}])
  }
  return undefined
}

export function validBusinessState(b: BusinessState, validCard: (c: OwnedCard)=>boolean): boolean {
  const integer=(n:unknown)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0
  const text=(s:unknown)=>typeof s==='string'&&s.length<2000
  if(!b||!integer(b.day)||!Array.isArray(b.events)||b.events.length>8||!Array.isArray(b.offers)||b.offers.length>12||!b.auction)return false
  if(!b.events.every(e=>e&&text(e.id)&&text(e.title)&&text(e.description)&&e.target&&['set','language','rare','graded','name','rarity','pokemon','cardName'].includes(e.target.kind)&&text(e.target.key)&&text(e.target.label)&&(e.target.kind!=='rarity'||PULL_TIERS.some(t=>t.id===e.target.key))&&Number.isFinite(e.multiplier)&&e.multiplier>=.5&&e.multiplier<=2&&integer(e.startDay)&&integer(e.endDay)&&e.endDay>=e.startDay))return false
  if(new Set(b.offers.map(o=>o?.id)).size!==b.offers.length||!b.offers.every(o=>o&&text(o.id)&&text(o.seller)&&['sell','consign'].includes(o.kind)&&validCard(o.card)&&priceOK(o.asking)&&integer(o.minimum)&&o.minimum<=o.asking&&['open','accepted','declined'].includes(o.status)&&integer(o.attempts)&&o.attempts<=3&&integer(o.expiresDay)))return false
  if(b.offers.some(o=>o.accusation!==undefined&&!['correct','mistake'].includes(o.accusation)))return false
  if(b.offers.some(o=>o.counterfeitPrice!==undefined&&(!integer(o.counterfeitPrice)||o.counterfeitPrice>o.asking||o.kind!=='sell'||!o.card.slabExposed&&(!o.card.authenticity?.counterfeit||o.card.authenticity.assessment!=='counterfeit'||o.card.authenticity.certified))))return false
  const a=b.auction
  return text(a.id)&&text(a.title)&&text(a.clue)&&Array.isArray(a.cards)&&a.cards.length>=3&&a.cards.length<=6&&a.cards.every(validCard)&&Array.isArray(a.bidders)&&a.bidders.length===3&&a.bidders.every(x=>x&&text(x.name)&&integer(x.ceiling)&&text(x.tell))&&priceOK(a.currentBid)&&priceOK(a.increment)&&text(a.leader)&&integer(a.round)&&['active','won','lost'].includes(a.status)&&Array.isArray(a.log)&&a.log.length<=12&&a.log.every(text)&&validAuctionSession(a)
}

export function validCardBusiness(card: OwnedCard) {
  const tier=(value:unknown)=>value===undefined||value==='normal'||value==='pro'||value==='master'
  if(!tier(card.forgeTier)||card.cracked!==undefined&&typeof card.cracked!=='boolean')return false
  if(card.certificateVersion!==undefined&&(!Number.isSafeInteger(card.certificateVersion)||card.certificateVersion<0))return false
  if(card.slabExposed!==undefined&&(typeof card.slabExposed!=='boolean'||!card.fakeSlab))return false
  const slab=card.fakeSlab
  if(slab!==undefined&&(!slab||!agencyFor(slab.agency)||!slab.agency||!tier(slab.originalTier)||!Number.isFinite(slab.grade)||slab.grade<1||slab.grade>10||
    typeof slab.serial!=='string'||!slab.serial||slab.serial.length>100))return false
  if(card.certificateRevokesDay!==undefined&&(!card.grade||card.gradingAgency!=='PSA'||!Number.isSafeInteger(card.certificateRevokesDay)||card.certificateRevokesDay<1))return false
  const found = card.inspectedDefectIds
  if (card.openingBatch!==undefined && (!Number.isSafeInteger(card.openingBatch)||card.openingBatch<1)) return false
  if (found !== undefined && (!Array.isArray(found) || found.length > 64 || new Set(found).size !== found.length || !found.every(id => conditionOf(card).defects.some(d => d.id === id)))) return false
  if(!validAuthenticity(card.authenticity)||card.authenticity?.counterfeit&&card.grade!==undefined&&!card.authenticity.certified||card.authenticity?.certified&&(!card.grade||card.authenticity.assessment!=='genuine'))return false
  if(card.gradingAgency!==undefined&&!agencyFor(card.gradingAgency))return false
  if(card.restoration!==undefined&&(!Array.isArray(card.restoration)||card.restoration.length>3||!card.restoration.every(r=>r&&tier(r.tier)&&typeof r.id==='string'&&Number.isSafeInteger(r.day)&&r.day>=1&&Number.isSafeInteger(r.fee)&&r.fee>=0&&['improved','unchanged','damaged'].includes(r.outcome)&&[r.beforeGrade,r.afterGrade].every(g=>Number.isFinite(g)&&g>=1&&g<=10))))return false
  if(card.gradingHistory!==undefined&&(!Array.isArray(card.gradingHistory)||card.gradingHistory.length>30||!card.gradingHistory.every(r=>r&&agencyFor(r.agency)&&Number.isSafeInteger(r.day)&&r.day>=1&&priceOK(r.fee)&&['graded','rejected'].includes(r.status)&&(r.estimate===undefined||validSavedEstimate(r.estimate,r.agency))&&(r.grade===undefined||Number.isFinite(r.grade)&&r.grade>=1&&r.grade<=10))))return false
  return card.condition===undefined||isCardCondition(card.condition)
}
