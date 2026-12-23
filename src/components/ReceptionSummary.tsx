import { useId, useState } from 'react'
import { receptionTotals } from '../game/reception'
import type { GameState } from '../game/types'
import '../styles/components/reception-summary.css'

function Contribution({label,count}:{label:string;count:number}) {
  return <span className="traffic-row">{label}<b>{count>0?'+':''}{count} 位</b></span>
}

export function ReceptionSummary({state}:{state:GameState}) {
  const id=useId()
  const [dismissed,setDismissed]=useState(false)
  const {details:d,total,buyers,sellers,consignors,pickups,served,serving,waiting,departed}=receptionTotals(state)
  return <span className="queue-summary" tabIndex={0} role="group" aria-describedby={id}
    aria-label={`接待 ${served} 位，等候 ${waiting} 位`} data-dismissed={dismissed}
    onMouseEnter={()=>setDismissed(false)} onFocus={()=>setDismissed(false)}
    onKeyDown={event=>{
      if(event.key==='Escape'){event.stopPropagation();setDismissed(true)}
    }}>
    <i/>接待 {served} 位 <em>·</em> 等候 {waiting} 位
    <span className="traffic-tooltip" id={id} role="tooltip">
      <strong className="traffic-row">今日客流<b>共 {total} 位</b></strong>
      {d?<><span className="traffic-row">基础买家<b>{d.base} 位</b></span>
        <Contribution label={`店铺等级 Lv.${d.shop.level}`} count={d.levelBonus}/>
        <Contribution label={`声望 ${d.reputation} · ×${d.multiplier.toFixed(2)} 后四舍五入`} count={d.reputationBonus}/>
        {!!d.adjustment&&<Contribution label={d.adjustment<0?'声望调整后最多 22 位':'保底 2 位'} count={d.adjustment}/>}
        <Contribution label={`魅力 Lv.${d.charmLevel}`} count={d.charmBonus}/>
        <Contribution label={`地点 · ${d.shop.name}`} count={d.shop.guests}/>
        {!!d.cap&&<Contribution label="买家上限 24 位" count={d.cap}/>}
      </>:<small>{state.reception?'今天仅保留了来客人数。下次开店后可查看店铺等级、声望、魅力和地点的影响。':'正在准备今日来客。'}</small>}
      <span className="traffic-mix">买家 {buyers} · 卖家 {sellers} · 寄售 {consignors}{pickups>0&&` · 预约取卡 ${pickups}`}</span>
      <span className="traffic-status">已接待 {served} · 接待中 {serving} · 等候 {waiting}{departed>0&&` · 离队 ${departed}`}</span>
      <small>{departed>0?'打烊时，未接待的等候顾客已离队。':'同一位顾客带多张卡也只计 1 位。'}{d&&'客流按开店时的加成计算。'}</small>
    </span>
  </span>
}
