import {displayName} from '../lib/locale'
import { recordFinance } from './accounting'
import { afterHoursOpen } from './after-hours'
import { activityAvailable, recordNightVisit } from './after-hours-visit'
import { marketValue } from './business'
import { classifyPullCard } from './pull-rates'
import { popularityOf } from './market-prices'
import { featureUnlocked } from './unlocks'
import type { GameAction, GameState, LedgerEntry, OwnedCard, WeeklyAuction, WeeklyLot } from './types'

export const WEEKLY_COMMISSION = .08
export const WEEKLY_LOT_LIMIT = 3
export const WEEKLY_BIDDERS = ['阿牧','莉娜','老陈','小枫','小葵','阿哲','柚子','小夏','阿岚','小林','阿诚','千寻','小遥','阿澈','小光','阿岳','小满','阿森','小悠','小雪','阿渡','小禾','阿青','小铃']
export const WEEKLY_THEMES = [
  {id:'art',title:'闪耀插画之夜',condition:'插画／闪卡及以上稀有度',description:'AR、CHR、S、SR、SAR、UR 等插画与高稀有卡。'},
  {id:'popular',title:'人气宝可梦专场',condition:'带有人气加成的宝可梦',description:'伊布家族、皮卡丘、喷火龙等，稀有度不限。'},
  {id:'power',title:'王牌宝可梦专场',condition:'ex／GX／V 系列或双稀有及以上',description:'王牌战力登场：ex、GX、V、VMAX、VSTAR，或 RR 及以上卡。'},
  {id:'graded',title:'高分评级收藏会',condition:'已评级且分数不低于 9 分',description:'各机构 9、9.5、10 分评级卡，机构不限。'},
] as const
export function weeklySchedule(day:number) {
  const week=Math.floor((day-1)/7)+1
  return {week,day:week*7,theme:WEEKLY_THEMES[(week-1)%WEEKLY_THEMES.length]}
}
export function matchesWeeklyTheme(card:OwnedCard,week:number) {
  const theme=WEEKLY_THEMES[(week-1)%WEEKLY_THEMES.length].id,tier=classifyPullCard(card).tier
  if(theme==='art')return ['art','super','special','gold'].includes(tier)
  if(theme==='popular')return popularityOf(card).multiplier>1
  if(theme==='power')return /(?:ex|gx|vmax|vstar|vunion|v)\s*$/i.test(card.name)||['double','art','super','special','gold'].includes(tier)
  return (card.grade??0)>=9
}
export function weeklyCardEligible(card:OwnedCard,week:number) {
  const genuine=card.authenticity?.assessment==='genuine'&&(!card.authenticity.counterfeit||card.authenticity.certified)
  return !!genuine&&matchesWeeklyTheme(card,week)
}
export const heldWeeklyCards=(state:GameState)=>state.weeklyAuction?.lots.filter(l=>l.status==='queued'||l.status==='active').map(l=>l.card)??[]
const integer=(n:unknown,min=0,max=Number.MAX_SAFE_INTEGER):n is number=>Number.isSafeInteger(n)&&(n as number)>=min&&(n as number)<=max
function random(seed:string) {let n=2166136261;for(let i=0;i<seed.length;i++)n=Math.imul(n^seed.charCodeAt(i),16777619);return(n>>>0)/4294967296}
function finish(state:GameState,id:string,entries:Omit<LedgerEntry,'id'|'day'>[]=[]):GameState {
  const added=entries.map((e,i)=>({...e,id:`${id}-${i}`,day:state.day}))
  return {...state,finance:recordFinance(state,added),ledger:[...added,...state.ledger].slice(0,100),processed:[...state.processed,id].slice(-500)}
}
const message=(a:WeeklyAuction,text:string)=>[...a.log,text].slice(-40)

/** A saved step is one bid, one hammer call, or one settlement. Speed only changes the timer. */
export function advanceWeeklyAuction(state:GameState):GameState {
  const a=state.weeklyAuction
  if(!a||a.phase!=='running')return state
  const index=a.lots.findIndex(l=>l.status==='active'),lot=a.lots[index]
  if(!lot)return state
  const increment=Math.max(1,Math.round(lot.estimate*.06)),target=lot.bidder===undefined?lot.reserve:lot.currentBid+increment
  let bidder:number|undefined
  for(let i=0;i<WEEKLY_BIDDERS.length;i++){
    const candidate=(lot.cursor+i)%WEEKLY_BIDDERS.length
    if(candidate!==lot.bidder&&lot.ceilings[candidate]>=target){bidder=candidate;break}
  }
  const id=`weekly-${a.week}-step-${a.step}`
  if(bidder!==undefined){
    const changed={...lot,currentBid:target,bidder,bids:lot.bids+1,calls:0,cursor:(bidder+1)%WEEKLY_BIDDERS.length}
    return finish({...state,weeklyAuction:{...a,step:a.step+1,lots:a.lots.map((l,i)=>i===index?changed:l),log:message(a,`${String(bidder+1).padStart(2,'0')}号 ${WEEKLY_BIDDERS[bidder]} · 出价 ¥${target}`)}},id)
  }
  if(lot.calls<2){
    const calls=lot.calls+1
    return finish({...state,weeklyAuction:{...a,step:a.step+1,lots:a.lots.map((l,i)=>i===index?{...l,calls}:l),log:message(a,lot.bidder===undefined?`暂时无人出价，询价${calls===1?'一次':'两次'}……`:`¥${lot.currentBid}，${calls===1?'一次':'两次'}！`)}},id)
  }
  const sold=lot.bidder!==undefined,gross=sold?lot.currentBid:0,fee=sold?Math.ceil(gross*WEEKLY_COMMISSION):0,net=gross-fee
  const lots=a.lots.map((l,i):WeeklyLot=>i===index?{...l,status:sold?'sold':'unsold',calls:3,gross,fee,net}:{...l})
  const next=lots.find(l=>l.status==='queued');if(next)next.status='active'
  const weeklyAuction:WeeklyAuction={...a,step:a.step+1,lots,phase:next?'running':'finished',log:message(a,sold?`落槌！${displayName(lot.card.name)} · ¥${gross} 成交，佣金 ¥${fee}，到账 ¥${net}`:`${displayName(lot.card.name)} 流拍，卡牌已退回收藏册。`)}
  const reputation=sold&&state.owner&&lot.card.authenticity?.counterfeit?{...state.owner,reputation:Math.max(0,state.owner.reputation-5)}:state.owner
  return finish({...state,weeklyAuction,cash:state.cash+net,revenue:state.revenue+net,xp:state.xp+net,owner:reputation,cards:sold?state.cards:[...state.cards,lot.card]},id,
    sold?[{kind:'auction-sale',amount:gross,text:`主题拍卖 · ${displayName(lot.card.name)} · ${WEEKLY_BIDDERS[lot.bidder!]}拍得`},{kind:'auction-fee',amount:-fee,text:`主题拍卖 · ${displayName(lot.card.name)} · ${WEEKLY_COMMISSION*100}% 成交佣金`}]:[])
}

/** Submitted cards remain shop assets; unstarted lots return when their event day ends. */
export function closeWeeklyDay(state:GameState):GameState {
  const auction=state.weeklyAuction
  if(!auction||auction.day>state.day)return state
  let next=state
  // Opening fixes all bidder valuations; closing the shop can safely finish the same session.
  for(let i=0;i<400&&next.weeklyAuction?.phase==='running';i++)next=advanceWeeklyAuction(next)
  const a=next.weeklyAuction!
  if(a.phase==='registering')return {...next,cards:[...next.cards,...a.lots.map(l=>l.card)],weeklyAuction:{...a,phase:'finished',lots:a.lots.map(l=>({...l,status:'unsold' as const,gross:0,fee:0,net:0})),log:message(a,'本周未开场，所有送拍卡已退回收藏册。')}}
  return next
}

export function weeklyAuctionReducer(state:GameState,action:GameAction):GameState|undefined {
  if(action.type!=='SUBMIT_WEEKLY_CARD'&&action.type!=='WITHDRAW_WEEKLY_CARD'&&action.type!=='START_WEEKLY_AUCTION'&&action.type!=='ADVANCE_WEEKLY_AUCTION')return
  const schedule=weeklySchedule(state.day)
  if(!featureUnlocked(state,'afterHours')||state.pendingDayReport!==undefined||action.week!==schedule.week||state.businessOpenedDay!==undefined&&state.businessOpenedDay<state.day)return state
  const a=state.weeklyAuction?.week===schedule.week?state.weeklyAuction:undefined
  if(action.type==='SUBMIT_WEEKLY_CARD'){
    const card=state.cards.find(c=>c.uid===action.uid)
    if(!card||!weeklyCardEligible(card,schedule.week)||a&&a.phase!=='registering'||(a?.lots.length??0)>=WEEKLY_LOT_LIMIT||!integer(action.reserve,1,1_000_000))return state
    const auction:WeeklyAuction=a??{week:schedule.week,day:schedule.day,phase:'registering',lots:[],step:0,log:[]}
    const lot:WeeklyLot={card,reserve:action.reserve,estimate:marketValue(card,state),status:'queued',ceilings:[],currentBid:0,bids:0,calls:0,cursor:0}
    return finish({...state,cards:state.cards.filter(c=>c.uid!==card.uid),weeklyAuction:{...auction,lots:[...auction.lots,lot],log:message(auction,`${displayName(card.name)} 已送拍，保留价 ¥${action.reserve}`)}},action.id)
  }
  if(!a)return state
  if(action.type==='WITHDRAW_WEEKLY_CARD'){
    const lot=a.lots.find(l=>l.card.uid===action.uid)
    if(a.phase!=='registering'||!lot)return state
    return finish({...state,cards:[...state.cards,lot.card],weeklyAuction:{...a,lots:a.lots.filter(l=>l!==lot),log:message(a,`${displayName(lot.card.name)} 已撤回收藏册。`)}},action.id)
  }
  if(schedule.day!==state.day||!afterHoursOpen(state)||!activityAvailable(state,'auction'))return state
  if(action.type==='START_WEEKLY_AUCTION'){
    if(a.phase!=='registering'||!a.lots.length)return state
    state=recordNightVisit(state,'auction')
    const lots=a.lots.map((l,index)=>{
      const estimate=marketValue(l.card,state)
      const ceilings=WEEKLY_BIDDERS.map((_,bidder)=>{
        const seed=`weekly-v1:${a.week}:${l.card.uid}:${bidder}`
        return random(seed)<.4?0:Math.max(1,Math.round(estimate*(.55+random(seed+':budget'))))
      })
      return {...l,estimate,ceilings,status:index===0?'active' as const:'queued' as const}
    })
    return finish({...state,weeklyAuction:{...a,lots,phase:'running',log:message(a,'24 位竞拍者已入场，第一件拍品开始询价！')}},action.id)
  }
  if(a.phase!=='running'||action.step!==a.step)return state
  return advanceWeeklyAuction(recordNightVisit(state,'auction'))
}

export function validWeeklyAuction(a:WeeklyAuction,day:number,validCard:(card:OwnedCard)=>boolean):boolean {
  if(!a||!integer(a.week,1)||a.day!==a.week*7||a.week>weeklySchedule(day).week||!['registering','running','finished'].includes(a.phase)||!integer(a.step,0,400)||!Array.isArray(a.log)||a.log.length>40||!a.log.every(t=>typeof t==='string')||!Array.isArray(a.lots)||a.lots.length>WEEKLY_LOT_LIMIT||new Set(a.lots.map(l=>l?.card?.uid)).size!==a.lots.length)return false
  if(a.phase==='running'&&(a.day!==day||!a.lots.length)||a.phase==='registering'&&a.day<day||a.phase==='finished'&&a.day>day)return false
  const active=a.lots.filter(l=>l?.status==='active').length
  if(active!==(a.phase==='running'?1:0))return false
  let waiting=false
  return a.lots.every(l=>{
    if(!l||!validCard(l.card)||!weeklyCardEligible(l.card,a.week)||!integer(l.reserve,1,1_000_000)||!integer(l.estimate,1)||!['queued','active','sold','unsold'].includes(l.status)||!Array.isArray(l.ceilings)||!integer(l.currentBid)||!integer(l.bids,0,100)||!integer(l.calls,0,3)||!integer(l.cursor,0,23)||l.bidder!==undefined&&!integer(l.bidder,0,23))return false
    if(a.phase==='registering')return l.status==='queued'&&!l.ceilings.length&&!l.currentBid&&!l.bids&&!l.calls&&l.bidder===undefined&&l.gross===undefined&&l.fee===undefined&&l.net===undefined
    if(l.ceilings.length!==24&&!(a.phase==='finished'&&l.status==='unsold'&&!l.ceilings.length))return false
    if(!l.ceilings.every(n=>integer(n,0,Math.max(1,Math.round(l.estimate*1.55)))))return false
    if(l.bidder===undefined?l.currentBid!==0||l.bids!==0:l.currentBid<l.reserve||l.currentBid>l.ceilings[l.bidder]||l.bids<1)return false
    if(l.status==='queued'||l.status==='active'){
      if(a.phase!=='running'||l.status==='active'&&waiting||l.status==='queued'&&(l.currentBid!==0||l.bidder!==undefined||l.bids!==0||l.calls!==0)||l.gross!==undefined||l.fee!==undefined||l.net!==undefined)return false
      waiting=true;return true
    }
    if(waiting||!integer(l.gross)||!integer(l.fee)||!integer(l.net))return false
    return l.status==='sold'?l.bidder!==undefined&&l.calls===3&&l.gross===l.currentBid&&l.fee===Math.ceil(l.gross*WEEKLY_COMMISSION)&&l.net===l.gross-l.fee:l.bidder===undefined&&l.gross===0&&l.fee===0&&l.net===0
  })
}
