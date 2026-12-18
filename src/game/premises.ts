import { recordFinance } from './accounting'
import { ownerOf } from './owner'
import { LEVEL_THRESHOLDS } from './progression'
import { premisesOf, SHOP_TIERS } from './shop-tiers'
import type { GameAction, GameState, LedgerEntry } from './types'

export function relocationRequirements(state:GameState) {
  const next=SHOP_TIERS[premisesOf(state).tier]
  if(!next)return []
  const requiredXp=LEVEL_THRESHOLDS[next.level-1]
  const r=state.reception
  const morning=state.businessOpenedDay!==undefined&&state.businessOpenedDay<state.day&&state.pendingDayReport===undefined&&
    !r?.active&&!r?.retail&&!r?.completed.length&&!r?.retailCompleted?.length
  return [
    {label:`经营经验 ${state.xp.toLocaleString('zh-CN')} / ${requiredXp.toLocaleString('zh-CN')}`,met:state.xp>=requiredXp},
    {label:`店铺声望 ${next.reputation}`,met:ownerOf(state).reputation>=next.reputation},
    {label:`累计营业额 ¥${next.revenue.toLocaleString('zh-CN')}`,met:state.revenue>=next.revenue},
    {label:'已结清全部欠租',met:!(state.resident?.debt)},
    {label:'营业前办理搬迁',met:morning},
    {label:`搬迁资金 ¥${next.fee.toLocaleString('zh-CN')}`,met:state.cash>=next.fee},
  ]
}

export function premisesReducer(state:GameState,action:GameAction):GameState|undefined {
  if(action.type!=='UPGRADE_PREMISES')return
  const current=premisesOf(state),next=SHOP_TIERS[current.tier]
  if(action.fromTier!==current.tier||!next||relocationRequirements(state).some(c=>!c.met))return state
  const entry:LedgerEntry={id:`${action.id}-move`,day:state.day,kind:'relocation',amount:-next.fee,text:`搬迁至${next.area} · ${next.name} · 装修与搬迁费`}
  return {...state,cash:state.cash-next.fee,premises:{tier:next.tier,movedDay:state.day,...(next.tier===7?{completedDay:state.day}:{})},
    ledger:[entry,...state.ledger].slice(0,100),finance:recordFinance(state,[entry]),processed:[...state.processed,action.id].slice(-500)}
}
