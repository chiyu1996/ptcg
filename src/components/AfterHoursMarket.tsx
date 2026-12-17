import { useState } from 'react'
import { ArrowLeft, Clock3, Gavel, LockKeyhole } from './PixelIcons'
import { afterHoursOpen } from '../game/after-hours'
import { activityAvailable, nightActivity, type NightActivity } from '../game/after-hours-visit'
import { newId } from '../hooks/useGame'
import type { Card, CounterCustomer, GameAction, GameState, OwnedCard } from '../game/types'
import { WarehouseAuction } from './WarehouseAuction'
import { BlindBoxBooth } from './BlindBoxBooth'
import { WeeklyAuction } from './WeeklyAuction'
import { weeklySchedule } from '../game/weekly-auction'
import './night-market.css'

export interface AfterHoursMarketProps {
  state: GameState
  act: (action: GameAction, message: string) => boolean | void
  detail: (card: OwnedCard) => void
  cardPool?: Card[]
  finishDay?:()=>void
}
const unfinished=(guest?:CounterCustomer)=>guest&&(guest.stage!=='resolved'||guest.items?.some(item=>item.status==='pending'))?1:0

export function AfterHoursMarket(props:AfterHoursMarketProps) {
  const [room,setRoom]=useState<'auction'|'blind'|'weekly'|null>(null)
  const {state}=props,open=afterHoursOpen(state),r=state.reception
  const choice=nightActivity(state)
  const left=(r?.queue.length??0)+(r?.retailQueue?.length??0)+unfinished(r?.active)+unfinished(r?.retail)
  const enter=(activity:NightActivity)=>{if(open&&activityAvailable(state,activity)&&props.act({type:'ENTER_AFTER_HOURS',activity,id:newId()},'')!==false)setRoom(activity)}
  return <section className="night-market" aria-label="闭店市场" data-after-hours-open={open} data-market-view={room??'street'}>
    <nav className="night-locations" aria-label="市场地点">{room?<button onClick={()=>setRoom(null)}><ArrowLeft size={17}/>后街</button>:null}<span><Clock3 size={15}/>{room==='blind'?'盲盒小店':room==='auction'?'仓库拍卖':room==='weekly'?'主题拍卖':`第 ${state.day} 夜`}</span><small>{choice?`今晚已选 · ${choice==='auction'?'拍卖':'盲盒'}`:'今晚名额 1 / 1'}</small>{room==='auction'?<button onClick={()=>setRoom('weekly')}><Gavel size={17}/>主题拍卖{state.day===weeklySchedule(state.day).day?' · 今晚':''}</button>:null}</nav>
    {!open?<div className="night-closed" role="status"><LockKeyhole size={18}/><span>打烊后开放{left?` · ${left} 位客人待接待`:''}</span></div>:null}
    {!room?<div className="night-activities" aria-label="后街活动">
      <button className="night-activity-logo" disabled={!open||state.business?.day!==state.day||!activityAvailable(state,'auction')} onClick={()=>enter('auction')} aria-label="前往拍卖会"><img src="/images/after-hours-auction.svg" alt="星光拍卖会"/><strong>{choice==='blind'?'明日开放':choice==='auction'?'继续参加':'前往拍卖会'}</strong></button>
      <button className="night-activity-logo" disabled={!open||!state.blindPool||!activityAvailable(state,'blind')} onClick={()=>enter('blind')} aria-label="前往盲盒店"><img src="/images/after-hours-blind.svg" alt="秘宝盲盒"/><strong>{choice==='auction'?'明日开放':choice==='blind'?'继续选购':'前往盲盒店'}</strong></button>
      
      <button className="night-weekly-registration" onClick={()=>setRoom('weekly')}><Gavel size={16}/>主题拍卖报名</button>
    </div>:room==='auction'?<WarehouseAuction key={state.business?.auction.id??state.day} {...props} blocked={!open||!activityAvailable(state,'auction')}/>:room==='weekly'?<WeeklyAuction key={weeklySchedule(state.day).week} {...props} blocked={!open||!activityAvailable(state,'auction')}/>:<BlindBoxBooth key={state.blindPool?.id??state.day} {...props} blocked={!open||!activityAvailable(state,'blind')}/>}
    {open&&props.finishDay?<footer className="night-finish"><button className="button primary" onClick={props.finishDay}>结束今天并结算 →</button></footer>:null}
  </section>
}
export default AfterHoursMarket
