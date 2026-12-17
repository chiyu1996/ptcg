import {displayName} from '../lib/locale'
import { prepareAppraisalLesson } from './appraisal-lesson'
import { GRADING_FEES } from './agency-pricing'
import { assessCondition, conditionOf, isCardCondition, reduceWear } from './condition'
import { scoreAtAgency, validAgencyScore } from './grading-instrument'
import { levelOf } from './progression'
import { canPlaceInCabinet } from './sale-cabinet'
import { industryStory } from './industry'
import { gameRandom } from './random'
import { shopTier } from './shop-tiers'
import { cardValue, gradedCardValue, ownCard } from './valuation'
import { recordFinance } from './accounting'
import { addCardCost, allocateCardCosts } from './cost-basis'
import { prepareReception } from './reception'
import { completeOwnerCraft, ownerCraftRemaining, ownerOf, skillLevel, validAuthenticity } from './owner'
import { afterHoursOpen, normalizeTrueAuction } from './after-hours'
import { activityAvailable, recordNightVisit } from './after-hours-visit'
import { classifyPullCard, PULL_TIERS } from './pull-rates'
import { popularityOf } from './market-prices'
import { cardPokemonNames } from '../lib/card-names'
import { activeStaff, consumeStaffUse, prepareStaffDay, repairRemaining } from './staff'
import type { AgencyId, BusinessState, Card, GameAction, GameState, LedgerEntry, MarketEvent, MarketTarget, OwnedCard, VisitorOffer } from './types'

export const AGENCIES: readonly { id: AgencyId; level: number; fee: number; days: number; detection: number; description: string }[] = [
  {id:'CCIC',level:3,fee:GRADING_FEES.CCIC,days:7,detection:.35,description:'基础认证通道，适合初期周转'},
  {id:'PCG',level:4,fee:GRADING_FEES.PCG,days:7,detection:.45,description:'进阶收藏通道，提供分项记录'},
  {id:'CGC',level:5,fee:GRADING_FEES.CGC,days:7,detection:.6,description:'支持半分评级，修复审查更细'},
  {id:'BGS',level:6,fee:GRADING_FEES.BGS,days:7,detection:.75,description:'支持半分评级，保留品相分项'},
  {id:'PSA',level:7,fee:GRADING_FEES.PSA,days:7,detection:.9,description:'高阶认证通道，修复识别风险最高'},
]
export const agencyFor = (id: AgencyId = 'CCIC') => AGENCIES.find(a => a.id === id)
export const detectionChance = (card: OwnedCard, id: AgencyId) => card.restoration?.length ? Math.min(.98, (agencyFor(id)?.detection ?? 1) + (card.restoration.length - 1) * .05) : 0
export const counterfeitDetectionChance = (card: OwnedCard) => card.authenticity?.counterfeit ? card.authenticity.forged ? .97 : .995 : 0
export function agencyGrade(card: OwnedCard, id: AgencyId) {
  return scoreAtAgency(conditionOf(card), id)
}
export function estimatedAgencyGrade(card: OwnedCard, id: AgencyId = 'CCIC') {
  const condition = conditionOf(card), found = new Set(card.inspectedDefectIds ?? [])
  return scoreAtAgency({...condition, defects:condition.defects.filter(mark=>found.has(mark.id))}, id)
}
export const restorationFee = (card: OwnedCard) => 120 + (card.restoration?.length ?? 0) * 80
export function repairChances(state:GameState, manual:boolean) {
  const level=skillLevel(manual?(ownerOf(state).repairXp??0):(activeStaff(state,'restorer')?.skillXp??0))
  const improve=manual?35+(level-1)*4:55+(level-1)*2
  return {improve, unchanged:25, damage:75-improve}
}
export { gradeMultiplier } from './valuation'

export function matchesMarket(card: OwnedCard, target: MarketTarget) {
  if (target.kind === 'rarity') return classifyPullCard(card).tier === target.key
  if (target.kind === 'pokemon') return [...cardPokemonNames(card), ...popularityOf(card).pokemon].includes(target.key)
  if (target.kind === 'set') return card.setId.toUpperCase() === target.key.toUpperCase()
  if (target.kind === 'language') return card.language === target.key
  if (target.kind === 'graded') return !!card.grade
  if (target.kind === 'name') return card.name.includes(target.key)
  return cardValue(card) >= 180
}
export function marketEvents(card: OwnedCard, state: GameState) {
  return (state.business?.events ?? []).filter(e => e.startDay <= state.day && e.endDay >= state.day && matchesMarket(card,e.target))
}
export function marketValue(card: OwnedCard, state: GameState) {
  if(card.authenticity?.assessment==='counterfeit'&&!card.authenticity.certified)return Math.max(1,Math.round(card.value*.05))
  const factor = marketEvents(card,state).reduce((v,e) => v * e.multiplier,1)
  return Math.max(1,Math.round(card.value * Math.max(.5,Math.min(2,factor))))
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
  const valuable=ranked.filter(c=>c.value>=250)
  const consignmentPool=(valuable.length?valuable:ranked.filter(c=>c.value>=ranked[0].value*.8)).map(c=>c.card)
  const sample=(choices=valid)=>choices[Math.floor(random()*choices.length)]
  // Visitors bring a mixture of tradeable singles, rather than following set card counts.
  const prestige = shopTier(state).tier-1
  const sellerBands=[
    {weight:20-prestige*2,cards:ranked.filter(c=>c.value<8).map(c=>c.card)},
    {weight:40-prestige*4,cards:ranked.filter(c=>c.value>=8&&c.value<80).map(c=>c.card)},
    {weight:25+prestige*2,cards:ranked.filter(c=>c.value>=80&&c.value<250).map(c=>c.card)},
    {weight:15+prestige*4,cards:ranked.filter(c=>c.value>=250).map(c=>c.card)},
  ].filter(b=>b.cards.length)
  const sampleSeller=(first:boolean)=>{
    const interesting=ranked.filter(c=>c.value>=25+prestige*28).map(c=>c.card)
    if(first&&interesting.length)return sample(interesting)
    let n=random()*sellerBands.reduce((sum,b)=>sum+b.weight,0)
    for(const band of sellerBands){if(n<band.weight)return sample(band.cards);n-=band.weight}
    return sample(sellerBands.at(-1)!.cards)
  }
  const example=sample()
  const rarities=PULL_TIERS.filter(t=>valid.some(c=>classifyPullCard(c).tier===t.id))
  const pokemon=[...new Set(valid.flatMap(c=>[...cardPokemonNames(c),...popularityOf(c).pokemon]))]
  const speciesEvent=pokemon.length>0&&random()<.5
  const rarity=rarities[Math.floor(random()*rarities.length)],name=pokemon[Math.floor(random()*pokemon.length)]
  const target:MarketTarget=speciesEvent?{kind:'pokemon',key:name,label:`${name}卡牌`}:{kind:'rarity',key:rarity.id,label:`${rarity.codes} · ${rarity.label}`}
  const up=random()<.5
  const event: MarketEvent={id:`market-${state.day}`,title:up?'收藏热潮升温':'市场进入冷静期',description:up?'社群讨论与收藏需求增加，符合条件的卡牌参考价上调。':'买方需求回落，符合条件的卡牌参考价下调。',target,multiplier:up?1.2+Math.floor(random()*4)*.1:.65+Math.floor(random()*3)*.05,startDay:state.day,endDay:state.day+1+Math.floor(random()*3)}
  const story=industryStory(state)
  const museum:MarketEvent[] = story?.topic==='museum'?[{id:`museum-${story.start}`,title:'灰毡帽皮卡丘热潮',description:story.bulletin,target:{kind:'pokemon',key:'皮卡丘',label:'皮卡丘'},multiplier:1.3,startDay:story.start,endDay:story.end}]:[]
  const events=[...(state.business?.events ?? []).filter(e=>e.endDay>=state.day&&!museum.some(m=>m.id===e.id)),event,...museum].slice(-8)
  const temp={...state,business:{events} as BusinessState}
  const sellers=['小林','阿岚','柚子']
  const offers: VisitorOffer[]=sellers.flatMap((seller,i)=>Array.from({length:2+Math.floor(random()*3)},(_,j)=>{
    const source=i===2?sample(consignmentPool):sampleSeller(j===0),card=ownCard(source,`visitor-${state.randomSeed??'legacy'}-${state.day}-${i}-${j}-${source.language}-${source.id}`,state.day)
    if(random()<.22)card.authenticity={counterfeit:true,quality:(1+Math.floor(random()*3)) as 1|2|3,assessment:'unverified'}
    if(prestige>=2&&!card.authenticity?.counterfeit&&random()<prestige*.055){
      const choices=AGENCIES.filter(a=>a.level<=levelOf(state.xp))
      if(choices.length){
        const agency=choices[Math.floor(random()*choices.length)].id
        card.gradingAgency=agency; card.grade=agencyGrade(card,agency); card.gradingRule='condition-v1'
        card.value=gradedCardValue(card,card.grade,agency)
      }
    }
    const asking=Math.max(1,Math.round(marketValue(card,temp)*(i===2?1.1:.72+random()*.4)))
    return {id:`offer-${state.day}-${i}-${j}`,visitId:`offer-${state.day}-${i}`,seller,card,kind:i===2?'consign' as const:'sell' as const,asking,minimum:Math.round(asking*(.75+random()*.15)),status:'open' as const,attempts:0,expiresDay:state.day}
  }))
  if(story?.topic==='theft'){
    const choose=gameRandom(state,`slab-arrivals:${state.day}`)
    const sellers=offers.filter(o=>o.kind==='sell').map(offer=>({offer,draw:choose()})).sort((a,b)=>a.draw-b.draw)
    // The same agencies, labels and price calculation apply to all of these slabs.
    for(const [index,{offer}] of sellers.slice(0,3).entries()){
      const card=offer.card
      card.authenticity={counterfeit:false,quality:1,assessment:'genuine'}
      card.gradingAgency='PSA';card.gradingRule='condition-v1';card.grade=agencyGrade(card,'PSA')
      card.value=gradedCardValue(card,card.grade,'PSA')
      if(index===0)card.certificateRevokesDay=story.start+2
      offer.asking=Math.min(1_000_000,Math.max(1,Math.round(marketValue(card,temp)*(.72+choose()*.4))))
      offer.minimum=Math.round(offer.asking*(.75+choose()*.15))
    }
  }
  const count=3+Math.floor(random()*4),cards=Array.from({length:count},(_,i)=>{const c=sample();return ownCard(c,`auction-${state.day}-${i}-${c.language}-${c.id}`,state.day)})
  const total=cards.reduce((n,c)=>n+marketValue(c,temp),0),increment=Math.max(1,Math.round(total*.05))
  const bidders=['阿牧','莉娜','老陈'].map((name,i)=>({name,ceiling:Math.max(increment,Math.round(total*(.55+random()*.75))),tell:['反复查看包装，似乎看好系列潜力','出价节奏谨慎，重视收购成本','收藏经验丰富，也可能高估拍品'][i]}))
  return {day:state.day,events,offers,auction:{id:`auction-${state.day}`,title:`第 ${state.day} 天 · 收藏散卡盲盒`,clue:`${count} 张散卡 · ${example.setId} 等当前卡池 · 未评级 · 品相与稀有度未知。来源池共 ${valid.length} 张，非官方封装。`,cards,bidders,currentBid:Math.max(1,Math.round(total*.3)),increment,leader:'拍卖师',round:0,status:'active',log:['拍卖师：盲盒已封存，内容与对手预算不会因刷新改变。']}}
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
    return business?finish(prepareReception(prepareAppraisalLesson(prepareStaffDay(state),normalizeTrueAuction(business))),action.id):state
  }
  if(action.type==='RESTORE_CARD'){
    const card=state.cards.find(c=>c.uid===action.uid),condition=card&&conditionOf(card)
    const manual=action.operator==='owner',remaining=manual?ownerCraftRemaining(state,'repair'):repairRemaining(state)
    if(manual&&levelOf(state.xp)<4||!card||card.grade||!condition?.defects.length||remaining<=0||(card.restoration?.length??0)>=3||state.cash<restorationFee(card)||!Number.isFinite(action.roll))return state
    const fee=restorationFee(card),r=roll(action.roll)*100,chance=repairChances(state,manual)
    const outcome=r<chance.improve?'improved':r<chance.improve+chance.unchanged?'unchanged':'damaged'
    const defects=condition.defects.map(d=>({...d}))
    if(outcome==='improved'){
      const target=[...assessCondition(condition).deductions].sort((a,b)=>b.points-a.points)[0].defectId,index=defects.findIndex(d=>d.id===target)
      const repaired=reduceWear(defects[index])
      if(repaired)defects[index]=repaired
      else defects.splice(index,1)
    }else if(outcome==='damaged'){
      if(defects.length>=32)defects.pop()
      defects.push({id:`repair-${action.id}`,kind:'dent',face:'front',severity:3,x:36,y:42,size:4,angle:12})
    }
    const nextCondition={version:1 as const,defects},beforeGrade=assessCondition(condition).grade,afterGrade=assessCondition(nextCondition).grade
    const restored: OwnedCard={...addCardCost(card,fee),condition:nextCondition,...(card.inspectedDefectIds?{inspectedDefectIds:card.inspectedDefectIds.filter(id=>defects.some(d=>d.id===id))}:{}),restoration:[...(card.restoration??[]),{id:action.id,day:state.day,fee,outcome,beforeGrade,afterGrade}]}
    const worked={...state,cash:state.cash-fee,cards:state.cards.map(c=>c.uid===card.uid?restored:c)}
    return finish(manual?completeOwnerCraft(worked,'repair'):consumeStaffUse(worked,'restorer'),action.id,[{kind:'restoration',amount:-fee,text:`${manual?'店长':'修复员'}修复 ${displayName(card.name)} · ${outcome==='improved'?'瑕疵改善':outcome==='damaged'?'新增压痕':'未见改善'}`}])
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
      return finish({...state,cash:state.cash-action.price,cards:[...state.cards,{...offer.card,costBasis:action.price}],business:update({status:'accepted'})},action.id,[{kind:'purchase',amount:-action.price,text:`向 ${offer.seller} 收购 ${displayName(offer.card.name)}`}])
    }
    if(action.type==='ACCEPT_CONSIGNMENT'){
      if(offer.kind!=='consign'||!canPlaceInCabinet(state,!!offer.card.grade))return state
      const c=offer.card
      return finish({...state,business:update({status:'accepted'}),listings:[...state.listings,{id:offer.id,kind:'card',card:c,name:c.name,quantity:1,price:offer.asking,basePrice:c.value,image:c.image,consignment:{owner:offer.seller,commission:.2,expiresDay:state.day+3,agreedPrice:offer.asking}}]},action.id,[{kind:'consignment',amount:0,text:`接受 ${offer.seller} 的 ${displayName(c.name)} 寄售 · 基准价 ¥${offer.asking} · 基准价 20% 佣金 · 第 ${state.day+3} 天到期`}])
    }
  }
  if(action.type==='AUCTION_BID'||action.type==='AUCTION_FOLD'){
    const business=state.business,a=business?.auction
    if(!business||business.day!==state.day||!a||a.status!=='active'||levelOf(state.xp)<2||!afterHoursOpen(state)||!activityAvailable(state,'auction'))return state
    if(action.auctionId!==undefined&&action.auctionId!==a.id||action.round!==undefined&&action.round!==a.round)return state
    if(action.type==='AUCTION_FOLD')return finish({...recordNightVisit(state,'auction'),business:{...business,auction:{...a,status:'lost',log:[...a.log,'你退出竞价，未扣款；本场不再参与。'].slice(-12)}}},action.id)
    const bid=a.currentBid+a.increment
    if(!priceOK(bid)||state.cash<bid)return state
    state=recordNightVisit(state,'auction')
    const competitor=[...a.bidders].filter(b=>priceOK(bid+a.increment)&&b.ceiling>=bid+a.increment).sort((x,y)=>x.ceiling-y.ceiling)[0]
    if(competitor)return finish({...state,business:{...business,auction:{...a,round:a.round+1,leader:competitor.name,currentBid:bid+a.increment,log:[...a.log,`你出价 ¥${bid}`,`${competitor.name} 跟价 ¥${bid+a.increment} · ${competitor.tell}`].slice(-12)}}},action.id)
    return finish({...state,cash:state.cash-bid,cards:[...state.cards,...allocateCardCosts(a.cards,bid)],business:{...business,auction:{...a,round:a.round+1,leader:'player',currentBid:bid,status:'won',log:[...a.log,`其他买家退出，你以 ¥${bid} 拍得真品卡牌，${a.cards.length} 张卡已入库。`].slice(-12)}}},action.id,[{kind:'auction',amount:-bid,text:`真品卡牌竞拍成交 · ${a.cards.length} 张卡牌入库`}])
  }
  return undefined
}

export function validBusinessState(b: BusinessState, validCard: (c: OwnedCard)=>boolean): boolean {
  const integer=(n:unknown)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0
  const text=(s:unknown)=>typeof s==='string'&&s.length<2000
  if(!b||!integer(b.day)||!Array.isArray(b.events)||b.events.length>8||!Array.isArray(b.offers)||b.offers.length>12||!b.auction)return false
  if(!b.events.every(e=>e&&text(e.id)&&text(e.title)&&text(e.description)&&e.target&&['set','language','rare','graded','name','rarity','pokemon'].includes(e.target.kind)&&text(e.target.key)&&text(e.target.label)&&(e.target.kind!=='rarity'||PULL_TIERS.some(t=>t.id===e.target.key))&&Number.isFinite(e.multiplier)&&e.multiplier>=.5&&e.multiplier<=2&&integer(e.startDay)&&integer(e.endDay)&&e.endDay>=e.startDay))return false
  if(new Set(b.offers.map(o=>o?.id)).size!==b.offers.length||!b.offers.every(o=>o&&text(o.id)&&text(o.seller)&&['sell','consign'].includes(o.kind)&&validCard(o.card)&&priceOK(o.asking)&&integer(o.minimum)&&o.minimum<=o.asking&&['open','accepted','declined'].includes(o.status)&&integer(o.attempts)&&o.attempts<=3&&integer(o.expiresDay)))return false
  if(b.offers.some(o=>o.counterfeitPrice!==undefined&&(!integer(o.counterfeitPrice)||o.counterfeitPrice>o.asking||o.kind!=='sell'||!o.card.authenticity?.counterfeit||o.card.authenticity.assessment!=='counterfeit'||o.card.authenticity.certified)))return false
  const a=b.auction
  return text(a.id)&&text(a.title)&&text(a.clue)&&Array.isArray(a.cards)&&a.cards.length>=3&&a.cards.length<=6&&a.cards.every(validCard)&&Array.isArray(a.bidders)&&a.bidders.length===3&&a.bidders.every(x=>x&&text(x.name)&&integer(x.ceiling)&&text(x.tell))&&priceOK(a.currentBid)&&priceOK(a.increment)&&text(a.leader)&&integer(a.round)&&['active','won','lost'].includes(a.status)&&Array.isArray(a.log)&&a.log.length<=12&&a.log.every(text)
}

export function validCardBusiness(card: OwnedCard) {
  if(card.certificateRevokesDay!==undefined&&(!card.grade||card.gradingAgency!=='PSA'||!Number.isSafeInteger(card.certificateRevokesDay)||card.certificateRevokesDay<1))return false
  const found = card.inspectedDefectIds
  if (found !== undefined && (!Array.isArray(found) || found.length > 64 || new Set(found).size !== found.length || !found.every(id => conditionOf(card).defects.some(d => d.id === id)))) return false
  if(!validAuthenticity(card.authenticity)||card.authenticity?.counterfeit&&card.grade!==undefined&&!card.authenticity.certified||card.authenticity?.certified&&(!card.grade||card.authenticity.assessment!=='genuine'))return false
  if(card.gradingAgency!==undefined&&!agencyFor(card.gradingAgency))return false
  if(card.restoration!==undefined&&(!Array.isArray(card.restoration)||card.restoration.length>3||!card.restoration.every(r=>r&&typeof r.id==='string'&&Number.isSafeInteger(r.day)&&r.day>=1&&Number.isSafeInteger(r.fee)&&r.fee>=0&&['improved','unchanged','damaged'].includes(r.outcome)&&[r.beforeGrade,r.afterGrade].every(g=>Number.isFinite(g)&&g>=1&&g<=10))))return false
  if(card.gradingHistory!==undefined&&(!Array.isArray(card.gradingHistory)||card.gradingHistory.length>30||!card.gradingHistory.every(r=>r&&agencyFor(r.agency)&&Number.isSafeInteger(r.day)&&r.day>=1&&priceOK(r.fee)&&['graded','rejected'].includes(r.status)&&(r.estimate===undefined||validAgencyScore(r.estimate,r.agency))&&(r.grade===undefined||Number.isFinite(r.grade)&&r.grade>=1&&r.grade<=10))))return false
  return card.condition===undefined||isCardCondition(card.condition)
}
