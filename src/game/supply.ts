import { CURATED_PACKS, packProgressionOf, packUnlocked, supplyTerms } from './pack-catalog'
import { shopTier } from './shop-tiers'
import { createPeerOffer, receiveBoxes, validPeer } from './peer-supply'
import { BOX_PACKS } from './random'
import type { GameState } from './types'

type Supply=NonNullable<GameState['supply']>
export const supplyOf=(s:GameState):Supply=>s.supply??{introduced:true,ordered:0,orders:[]}
// The shop route and the paid pack route both preserve the highest supply level
// reached. Five boxes are available per supply level.
export const supplyLevel=(s:GameState)=>Math.max(packProgressionOf(s).unlocked,shopTier(s).tier)
export const dailyBoxes=(s:GameState)=>supplyLevel(s)*5
export const boxesLeft=(s:GameState)=>dailyBoxes(s)-supplyOf(s).ordered
export const onOrder=(s:GameState)=>s.supply?.orders.reduce((sum,o)=>sum+o.total,0)??0

export function orderBoxes(s:GameState,setId:string,boxes:number) {
  const supply=supplyOf(s),pack=CURATED_PACKS.find(p=>p.id===setId)
  if(!pack||!supply.introduced||!packUnlocked(s,setId)||s.businessClosedDay===s.day||
    (s.businessOpenedDay!==undefined&&s.businessOpenedDay!==s.day)||
    !Number.isSafeInteger(boxes)||boxes<1||boxes>boxesLeft(s))return
  const total=pack.cost*BOX_PACKS*boxes
  if(total>s.cash)return
  const order={setId,boxes,total}
  return {pack,order,supply:{...supply,ordered:supply.ordered+boxes,orders:[...supply.orders,order]}}
}

/** Order cost is an asset until delivery. Only the order date has a cash expense. */
export function deliverOrders(next:GameState):GameState {
  const supply=supplyOf(next)
  let result=next
  for(const order of supply.orders)result=receiveBoxes(result,order.setId,order.boxes,order.total)
  return {...result,supply:{introduced:supply.introduced,ordered:0,orders:[],delivered:supply.ordered}}
}

export function preparePeer(s:GameState) {
  if(!s.randomSeed||s.day<2||!supplyOf(s).introduced)return s
  const supply=supplyOf(s),peer=createPeerOffer(s)
  return peer?{...s,supply:{...supply,peer}}:s
}

export function validSupply(s:GameState) {
  const x=s.supply
  if(x===undefined)return true
  if(!x||typeof x.introduced!=='boolean'||!Array.isArray(x.orders)||x.orders.length>dailyBoxes(s)||
    !Number.isSafeInteger(x.ordered)||x.ordered<0||x.ordered>dailyBoxes(s)||(!x.introduced&&x.ordered>0))return false
  if(x.delivered!==undefined&&(!Number.isSafeInteger(x.delivered)||x.delivered<0||x.delivered>dailyBoxes(s)))return false
  if(x.peer!==undefined&&!validPeer(x.peer,s.day))return false
  return x.orders.every(order=>{
    const pack=CURATED_PACKS.find(p=>p.id===order?.setId)
    return !!pack&&packUnlocked(s,pack.id)&&Number.isSafeInteger(order.boxes)&&order.boxes>=1&&supplyTerms.some(({costs})=>order.total===costs[pack.id]*BOX_PACKS*order.boxes)
  })&&x.orders.reduce((sum,o)=>sum+o.boxes,0)===x.ordered
}
