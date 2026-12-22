import {displayName, simplifiedChinese} from '../lib/locale'
import { cardPokemonNames } from '../lib/card-names'
import { weekly } from '../data/balance/auctions.json'
import { recordFinance } from './accounting'
import { recordSale } from './achievements'
import { afterHoursOpen } from './after-hours'
import { activityAvailable, nightActivity } from './after-hours-visit'
import { marketValue } from './business'
import { classifyPullCard } from './pull-rates'
import { popularityOf } from './market-prices'
import { gameRandom } from './random'
import { drawBidders } from './auction-bidders'
import { BIDDER_NAMES } from '../data/auction-bidders'
import { featureUnlocked } from './unlocks'
import { weeklyEvents, weeklyThemes } from './story/auction-events'
import type { GameAction, GameState, LedgerEntry, OwnedCard, WeeklyAuction, WeeklyLot } from './types'

export const WEEKLY_COMMISSION = weekly.commission
export const suggestedWeeklyReserve = (card:OwnedCard,state:GameState) =>
  Math.max(1,Math.round(marketValue(card,state)*weekly.suggestedReserveShare))
// Finished lots and budgets already drawn in older saves keep their original terms.
const maximumBudget = Math.max(weekly.previousBudgetCap,weekly.budget.base+weekly.budget.spread)
export const WEEKLY_LOT_LIMIT = 3
// Old auction logs use this exact seat order.
export const WEEKLY_BIDDERS = ['阿牧','莉娜','老陈','小枫','小葵','阿哲','柚子','小夏','阿岚','小林','阿诚','千寻','小遥','阿澈','小光','阿岳','小满','阿森','小悠','小雪','阿渡','小禾','阿青','小铃']
export function weeklyBidders(state:GameState) {
  const auction=state.weeklyAuction
  if(auction?.day===state.day)return auction.bidderNames??WEEKLY_BIDDERS
  return drawBidders(state,'weekly',WEEKLY_BIDDERS.length)
}
export const WEEKLY_THEMES = [
  {...weeklyThemes.eevee,id:'eevee'},
  {...weeklyThemes.pikachu,id:'pikachu'},
  {...weeklyThemes.charmander,id:'charmander'},
  {...weeklyThemes.psa10,id:'psa10'},
  {...weeklyThemes.art,id:'art'},
  {...weeklyThemes.popular,id:'popular'},
] as const
// Keep the wire field "week". New sessions use the business day as the ID.
export function weeklySchedule(day:number) {
  return {week:day,day,theme:WEEKLY_THEMES[(day-1)%WEEKLY_THEMES.length]}
}
const families = {
  eevee: ['伊布','水伊布','雷伊布','火伊布','太阳伊布','月亮伊布','叶伊布','冰伊布','仙子伊布'],
  pikachu: ['皮丘','皮卡丘','雷丘'],
  charmander: ['小火龙','火恐龙','喷火龙'],
}
function matchesFamily(card:OwnedCard, family:string[]) {
  // Match exact species, including tag teams and owner/regional forms, not
  // Trainer cards whose titles happen to mention a species.
  const names = simplifiedChinese(card.name.normalize('NFKC')).split(/[&+与]|と/)
  return names.some(name => {
    const base = name.replace(/\s+/g,'').replace(/^.*(?:的|の)/,'')
      .replace(/^(阿罗拉|アローラ|冲浪|飞翔|なみのり|そらをとぶ|超级|メガ|M)/,'')
      .replace(/(?:ex|gx|vmax|vstar|v-?union|v|break|◇|☆|δ)$/i,'')
    return family.includes(base) || cardPokemonNames({language:card.language,name:base}).some(n=>family.includes(n))
  })
}
const legacyThemes = ['art','popular','power','graded'] as const
export function matchesWeeklyTheme(card:OwnedCard,week:number,legacy=false) {
  const theme=legacy ? legacyThemes[(week-1)%legacyThemes.length] : weeklySchedule(week).theme.id
  if(theme==='eevee'||theme==='pikachu'||theme==='charmander')return matchesFamily(card,families[theme])
  if(theme==='psa10')return card.grade===10 && card.gradingAgency==='PSA'
  const tier=classifyPullCard(card).tier
  if(theme==='art')return ['art','super','special','gold'].includes(tier)
  if(theme==='popular')return popularityOf(card).multiplier>1
  if(theme==='power')return /(?:ex|gx|vmax|vstar|vunion|v)\s*$/i.test(card.name)||['double','art','super','special','gold'].includes(tier)
  return (card.grade??0)>=9
}
export function weeklyCardEligible(card:OwnedCard,week:number,legacy=false) {
  const genuine=card.authenticity?.assessment==='genuine'&&(!card.authenticity.counterfeit||card.authenticity.certified)
  return !card.fakeSlab&&!!genuine&&matchesWeeklyTheme(card,week,legacy)
}
export const heldWeeklyCards=(state:GameState)=>state.weeklyAuction?.lots.filter(l=>l.status==='queued'||l.status==='active').map(l=>l.card)??[]
/** Old pre-registrations may be for a different day and theme. Return those
 * cards once. Started events retain the exact bidder budgets, step and ID. */
export function migrateWeeklyAuction(state:GameState):GameState {
  const a=state.weeklyAuction
  if(!a||a.day===a.week)return state
  if(a.phase==='registering')return {...state,cards:[...state.cards,...heldWeeklyCards(state)],weeklyAuction:undefined}
  return a.day===state.day && nightActivity(state)!=='weekly' ? {...state,afterHoursVisit:{day:state.day,activity:'weekly'}} : state
}
const integer=(n:unknown,min=0,max=Number.MAX_SAFE_INTEGER):n is number=>Number.isSafeInteger(n)&&(n as number)>=min&&(n as number)<=max
function finish(state:GameState,id:string,entries:Omit<LedgerEntry,'id'|'day'>[]=[]):GameState {
  const added=entries.map((e,i)=>({...e,id:`${id}-${i}`,day:state.day}))
  return {...state,finance:recordFinance(state,added),ledger:[...added,...state.ledger].slice(0,100),processed:[...state.processed,id].slice(-500)}
}
const message=(a:WeeklyAuction,text:string)=>[...a.log,text].slice(-40)

/** A saved step is one bid, one hammer call, or one settlement. Speed only changes the timer. */
export function advanceWeeklyAuction(state:GameState):GameState {
  const a=state.weeklyAuction
  if(!a||a.phase!=='running')return state
  const names=a.bidderNames??WEEKLY_BIDDERS
  const index=a.lots.findIndex(l=>l.status==='active'),lot=a.lots[index]
  if(!lot)return state
  const increment=Math.max(1,Math.round(lot.estimate*weekly.incrementShare)),target=lot.bidder===undefined?lot.reserve:lot.currentBid+increment
  let bidder:number|undefined
  for(let i=0;i<WEEKLY_BIDDERS.length;i++){
    const candidate=(lot.cursor+i)%WEEKLY_BIDDERS.length
    if(candidate!==lot.bidder&&lot.ceilings[candidate]>=target){bidder=candidate;break}
  }
  const id=`weekly-${a.week}-step-${a.step}`
  if(bidder!==undefined){
    const changed={...lot,currentBid:target,bidder,bids:lot.bids+1,calls:0,cursor:(bidder+1)%WEEKLY_BIDDERS.length}
    const log=message(a,weeklyEvents.bid(bidder,names[bidder],target))
    return finish({...state,weeklyAuction:{...a,step:a.step+1,lots:a.lots.map((l,i)=>i===index?changed:l),log}},id)
  }
  if(lot.calls<2){
    const calls=lot.calls+1
    const log=message(a,weeklyEvents.call(calls,lot.bidder===undefined?undefined:lot.currentBid))
    return finish({...state,weeklyAuction:{...a,step:a.step+1,lots:a.lots.map((l,i)=>i===index?{...l,calls}:l),log}},id)
  }
  const sold=lot.bidder!==undefined,gross=sold?lot.currentBid:0,fee=sold?Math.ceil(gross*WEEKLY_COMMISSION):0,net=gross-fee
  const lots=a.lots.map((l,i):WeeklyLot=>i===index?{...l,status:sold?'sold':'unsold',calls:3,gross,fee,net}:{...l})
  const next=lots.findIndex(l=>l.status==='queued')
  if(next>=0)lots[next]={...lots[next],status:'active'}
  const cardName=displayName(lot.card.name)
  const log=message(a,sold?weeklyEvents.sold(cardName,gross,fee,net):weeklyEvents.unsold(cardName))
  const weeklyAuction:WeeklyAuction={...a,step:a.step+1,lots,phase:next>=0?'running':'finished',log}
  const reputation=sold&&state.owner&&lot.card.authenticity?.counterfeit?{...state.owner,reputation:Math.max(0,state.owner.reputation-5)}:state.owner
  const settled=finish({...state,weeklyAuction,cash:state.cash+net,revenue:state.revenue+net,xp:state.xp+net,owner:reputation,cards:sold?state.cards:[...state.cards,lot.card]},id,
    sold?[{kind:'auction-sale',amount:gross,text:`主题拍卖 · ${displayName(lot.card.name)} · ${names[lot.bidder!]}拍得`},{kind:'auction-fee',amount:-fee,text:`主题拍卖 · ${displayName(lot.card.name)} · ${WEEKLY_COMMISSION*100}% 成交佣金`}]:[])
  // Both manual bids and automatic closing settle each lot here, on the auction day.
  return sold?recordSale(settled,gross,lot.card,'weekly'):settled
}

/** Submitted cards remain shop assets; unstarted lots return when their event day ends. */
export function closeWeeklyDay(state:GameState):GameState {
  const auction=state.weeklyAuction
  if(!auction||auction.day>state.day)return state
  let next=state
  // Opening fixes all bidder valuations; closing the shop can safely finish the same session.
  for(let i=0;i<400&&next.weeklyAuction?.phase==='running';i++)next=advanceWeeklyAuction(next)
  const a=next.weeklyAuction!
  if(a.phase==='registering')return {...next,cards:[...next.cards,...a.lots.map(l=>l.card)],weeklyAuction:{...a,phase:'finished',lots:a.lots.map(l=>({...l,status:'unsold' as const,gross:0,fee:0,net:0})),log:message(a,weeklyEvents.expired)}}
  return next
}

export function weeklyAuctionReducer(state:GameState,action:GameAction):GameState|undefined {
  if(action.type!=='SUBMIT_WEEKLY_CARD'&&action.type!=='WITHDRAW_WEEKLY_CARD'&&action.type!=='START_WEEKLY_AUCTION'&&action.type!=='ADVANCE_WEEKLY_AUCTION')return
  const schedule=weeklySchedule(state.day)
  const a=state.weeklyAuction?.day===state.day?state.weeklyAuction:undefined
  if(!featureUnlocked(state,'afterHours')||state.pendingDayReport!==undefined||action.week!==(a?.week??schedule.week)||state.businessOpenedDay!==undefined&&state.businessOpenedDay<state.day)return state
  if(!afterHoursOpen(state)||nightActivity(state)!=='weekly'||!activityAvailable(state,'weekly'))return state
  if(!a && state.weeklyAuction && state.weeklyAuction.phase!=='finished')return state
  if(action.type==='SUBMIT_WEEKLY_CARD'){
    const card=state.cards.find(c=>c.uid===action.uid)
    if(!card||!weeklyCardEligible(card,schedule.week)||a&&a.phase!=='registering'||(a?.lots.length??0)>=WEEKLY_LOT_LIMIT||!integer(action.reserve,1,1_000_000))return state
    const auction:WeeklyAuction=a??{bidderNames:weeklyBidders(state),week:schedule.week,day:schedule.day,phase:'registering',lots:[],step:0,log:[]}
    const lot:WeeklyLot={card,reserve:action.reserve,estimate:marketValue(card,state),status:'queued',ceilings:[],currentBid:0,bids:0,calls:0,cursor:0}
    return finish({...state,cards:state.cards.filter(c=>c.uid!==card.uid),weeklyAuction:{...auction,lots:[...auction.lots,lot],log:message(auction,weeklyEvents.submitted(displayName(card.name),action.reserve))}},action.id)
  }
  if(!a)return state
  if(action.type==='WITHDRAW_WEEKLY_CARD'){
    const lot=a.lots.find(l=>l.card.uid===action.uid)
    if(a.phase!=='registering'||!lot)return state
    return finish({...state,cards:[...state.cards,lot.card],weeklyAuction:{...a,lots:a.lots.filter(l=>l!==lot),log:message(a,weeklyEvents.withdrawn(displayName(lot.card.name)))}},action.id)
  }
  if(action.type==='START_WEEKLY_AUCTION'){
    if(a.phase!=='registering'||!a.lots.length)return state
    const lots=a.lots.map((l,index)=>{
      const estimate=marketValue(l.card,state)
      // Adjacent bidder numbers must not give the entire room correlated skip rolls.
      const random=gameRandom(state,`consign:${a.day}:${l.card.uid}`)
      const ceilings=WEEKLY_BIDDERS.map(()=>{
        const {base,spread}=weekly.budget
        return random()<weekly.skipChance?0:Math.max(1,Math.round(estimate*(base+random()*spread)))
      })
      return {...l,estimate,ceilings,status:index===0?'active' as const:'queued' as const}
    })
    return finish({...state,weeklyAuction:{...a,lots,phase:'running',log:message(a,weeklyEvents.opening(WEEKLY_BIDDERS.length))}},action.id)
  }
  if(a.phase!=='running'||action.step!==a.step)return state
  return advanceWeeklyAuction(state)
}

export function validWeeklyAuction(a:WeeklyAuction,day:number,validCard:(card:OwnedCard)=>boolean):boolean {
  if(!a||!integer(a.week,1)||!integer(a.day,1)||!['registering','running','finished'].includes(a.phase)||!integer(a.step,0,400)||!Array.isArray(a.log)||a.log.length>40||!a.log.every(t=>typeof t==='string')||!Array.isArray(a.lots)||a.lots.length>WEEKLY_LOT_LIMIT||new Set(a.lots.map(l=>l?.card?.uid)).size!==a.lots.length)return false
  const names=a.bidderNames
  if(names!==undefined&&(!Array.isArray(names)||names.length!==WEEKLY_BIDDERS.length||new Set(names).size!==names.length||!names.every(name=>BIDDER_NAMES.includes(name))))return false
  const legacy=a.day===a.week*7
  if(legacy ? a.week>Math.ceil(day/7) : a.day!==a.week||a.day>day)return false
  if(a.phase==='running'&&(a.day!==day||!a.lots.length)||a.phase==='registering'&&a.day<day||a.phase==='finished'&&a.day>day)return false
  const active=a.lots.filter(l=>l?.status==='active').length
  if(active!==(a.phase==='running'?1:0))return false
  let waiting=false
  return a.lots.every(l=>{
    if(!l||!validCard(l.card)||!weeklyCardEligible(l.card,a.week,legacy)||!integer(l.reserve,1,1_000_000)||!integer(l.estimate,1)||!['queued','active','sold','unsold'].includes(l.status)||!Array.isArray(l.ceilings)||!integer(l.currentBid)||!integer(l.bids,0,100)||!integer(l.calls,0,3)||!integer(l.cursor,0,23)||l.bidder!==undefined&&!integer(l.bidder,0,23))return false
    if(a.phase==='registering')return l.status==='queued'&&!l.ceilings.length&&!l.currentBid&&!l.bids&&!l.calls&&l.bidder===undefined&&l.gross===undefined&&l.fee===undefined&&l.net===undefined
    if(l.ceilings.length!==24&&!(a.phase==='finished'&&l.status==='unsold'&&!l.ceilings.length))return false
    if(!l.ceilings.every(n=>integer(n,0,Math.max(1,Math.round(l.estimate*maximumBudget)))))return false
    if(l.bidder===undefined?l.currentBid!==0||l.bids!==0:l.currentBid<l.reserve||l.currentBid>l.ceilings[l.bidder]||l.bids<1)return false
    if(l.status==='queued'||l.status==='active'){
      if(a.phase!=='running'||l.status==='active'&&(waiting||l.calls===3)||l.status==='queued'&&(l.currentBid!==0||l.bidder!==undefined||l.bids!==0||l.calls!==0)||l.gross!==undefined||l.fee!==undefined||l.net!==undefined)return false
      waiting=true;return true
    }
    if(waiting||!integer(l.gross)||!integer(l.fee)||!integer(l.net))return false
    if(l.status!=='sold')return l.bidder===undefined&&l.gross===0&&l.fee===0&&l.net===0
    const gross=l.gross
    const validFee=l.fee===Math.ceil(gross*WEEKLY_COMMISSION)||weekly.previousCommissions.some(rate=>l.fee===Math.ceil(gross*rate))
    return l.bidder!==undefined&&l.calls===3&&l.gross===l.currentBid&&validFee&&l.net===l.gross-l.fee
  })
}
