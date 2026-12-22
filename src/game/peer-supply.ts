import { peer as terms } from '../data/balance/packs.json'
import visits from '../data/story/visits.json'
import { recordFinance } from './accounting'
import { packProduct } from './catalog'
import { blendedCost } from './cost-basis'
import { CURATED_PACKS, curatedSet, packIndex, packProgressionOf, packUnlocked, supplyTerms } from './pack-catalog'
import { BOX_PACKS, gameRandom } from './random'
import type { GameAction, GameState, LedgerEntry } from './types'

interface PeerLot {
  setId:string
  boxes:number
  /** Percentage of normal procurement price, before the additional whole-lot discount. */
  discount:number
  price:number
}
export interface PeerOffer {
  day:number
  id:string
  name:string
  reason:string
  lots:PeerLot[]
  partial:boolean
}
export type PeerAction = {offerId:string;id:string} & (
  | {type:'BUY_PEER';all?:false;setId:string;boxes:number}
  | {type:'BUY_PEER';all:true}
  | {type:'DECLINE_PEER'}
)

const owners=['季姐','阿宽','老秦','阿桃','顾老板','林哥']
const { reasons } = visits.peer
const olderStart = packIndex(terms.olderSetsStartAt)
const bulkTenths = Number((terms.bulkMultiplier * 10).toFixed(2))
export const PEER_BULK_SAVINGS = (1-terms.bulkMultiplier).toLocaleString('zh-CN',{style:'percent',maximumFractionDigits:2})
export const PEER_BULK_DISCOUNT = '零一二三四五六七八九十'[bulkTenths] ?? String(bulkTenths)
const priceOf=(cost:number,discount:number)=>Math.round(cost*BOX_PACKS*discount/100)
const bulkPrice=(subtotal:number)=>Math.round(subtotal*terms.bulkMultiplier)

export function createPeerOffer(s:GameState):PeerOffer|undefined {
  if(s.day<terms.firstDay)return
  const roll=gameRandom(s,'peer-supply:'+s.day)
  if(roll()>=terms.visitChance)return
  const pick=<T,>(items:readonly T[])=>items[Math.floor(roll()*items.length)]
  // Keep one ordinary set and one older set, in this order for seeded saves.
  const sets=[pick(CURATED_PACKS.slice(0,olderStart)),pick(CURATED_PACKS.slice(olderStart))]
  if(roll()<terms.additionalSetChance)sets.push(pick(CURATED_PACKS.filter(p=>!sets.includes(p))))
  const lots=sets.map(pack=>{
    const discount=terms.minPricePercent+Math.floor(roll()*(terms.maxPricePercent-terms.minPricePercent+1))
    return {setId:pack.id,boxes:1+Math.floor(roll()*terms.maxBoxes),discount,price:priceOf(pack.cost,discount)}
  })
  return {day:s.day,id:'peer-'+s.day,name:pick(owners),reason:pick(reasons),lots,partial:false}
}

export function validPeer(offer:PeerOffer,day:number):boolean {
  if(!offer||!Number.isSafeInteger(day)||day<2||offer.day!==day||offer.id!=='peer-'+day||
    !owners.includes(offer.name)||typeof offer.reason!=='string'||!offer.reason||offer.reason.length>200||
    typeof offer.partial!=='boolean'||!Array.isArray(offer.lots)||offer.lots.length<(offer.partial?1:2)||offer.lots.length>3)return false
  const seen=new Set<string>()
  return offer.lots.every(lot=>{
    const pack=CURATED_PACKS.find(p=>p.id===lot?.setId)
    if(!pack||seen.has(pack.id))return false
    seen.add(pack.id)
    return Number.isInteger(lot.boxes) && lot.boxes >= 1 && Number.isInteger(lot.discount)
  }) && supplyTerms.some(({costs, peer}) => day >= peer.firstDay && offer.lots.every(lot =>
    lot.boxes <= peer.maxBoxes && lot.discount >= peer.minPricePercent && lot.discount <= peer.maxPricePercent &&
    lot.price === priceOf(costs[lot.setId], lot.discount)
  ))
}

export function peerTotal(offer:PeerOffer) {
  const subtotal=offer.lots.reduce((sum,lot)=>sum+lot.price*lot.boxes,0)
  return offer.partial?subtotal:bulkPrice(subtotal)
}

/** Receive paid boxes once. Payment, order history and sales permissions belong to the caller. */
export function receiveBoxes(s:GameState,setId:string,boxes:number,total:number):GameState {
  const pack=CURATED_PACKS.find(p=>p.id===setId)
  if(!pack||!Number.isSafeInteger(boxes)||boxes<1||!Number.isSafeInteger(total)||total<1)return s
  const product=packProduct(curatedSet(pack,'ja'))
  const current=s.stock[product.id],added=boxes*BOX_PACKS
  const quantity=(current?.quantity??0)+added
  if(!Number.isSafeInteger(quantity))return s
  const freePacks=current?.freePacks??0
  const unitCost=blendedCost(current?.unitCost,(current?.quantity??0)-freePacks,total/added,added)
  const item={...current,...product,image:current?.image??product.image,quantity,freePacks,unitCost}
  return {...s,stock:{...s.stock,[product.id]:item}}
}

export function peerReducer(s:GameState,a:GameAction):GameState|undefined {
  if(a.type!=='BUY_PEER'&&a.type!=='DECLINE_PEER')return
  const supply=s.supply,offer=supply?.peer
  if(!supply||!offer||!a.id||s.processed.includes(a.id)||offer.id!==a.offerId||!validPeer(offer,s.day)||
    s.businessOpenedDay!==s.day||s.businessClosedDay===s.day)return s
  const processed=[...s.processed,a.id].slice(-500)
  if(a.type==='DECLINE_PEER')return {...s,supply:{...supply,peer:undefined},processed}
  let selected:PeerLot[],remaining:PeerLot[],total:number
  if(a.all){
    if(offer.partial||'setId' in a||'boxes' in a)return s
    selected=offer.lots
    remaining=[]
    total=peerTotal(offer)
  }else{
    const lot=offer.lots.find(l=>l.setId===a.setId)
    if(!lot||!Number.isSafeInteger(a.boxes)||a.boxes<1||a.boxes>lot.boxes)return s
    selected=[{...lot,boxes:a.boxes}]
    remaining=offer.lots.map(l=>l===lot?{...l,boxes:l.boxes-a.boxes}:l).filter(l=>l.boxes>0)
    total=lot.price*a.boxes
  }
  if(s.cash<total)return s

  const progression=packProgressionOf(s)
  const openingPermits=new Set(progression.legacyStock)
  let next=s,subtotal=0,allocated=0
  for(const lot of selected){
    // Cumulative rounding assigns the last yuan to exactly one line, never to a gift box.
    subtotal+=lot.boxes*lot.price
    const paid=a.all?bulkPrice(subtotal):subtotal
    const received=receiveBoxes(next,lot.setId,lot.boxes,paid-allocated)
    if(received===next)return s
    next=received
    allocated=paid
    if(!packUnlocked(s,lot.setId))openingPermits.add('pack:ja:'+lot.setId)
  }
  const peer=remaining.length?{...offer,lots:remaining,partial:true}:undefined
  const items=selected.map(l=>l.setId+' ×'+l.boxes+'盒').join('、')
  const entry:LedgerEntry={id:'peer-'+a.id,day:s.day,kind:'purchase',amount:-total,
    text:'同行进货 · '+offer.name+' · '+items+(a.all?' · 整批再打'+PEER_BULK_DISCOUNT+'折':'')}
  return {...next,processed,cash:s.cash-total,supply:{...supply,peer},
    packProgression:openingPermits.size?{...progression,legacyStock:[...openingPermits]}:progression,
    ledger:[entry,...s.ledger].slice(0,100),finance:recordFinance(s,[entry])}
}
