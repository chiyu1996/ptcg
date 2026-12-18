import { useLayoutEffect, useRef } from 'react'
import { useWindowBack } from '../hooks/useWindow'
import { ArrowLeft, Clock3, LockKeyhole } from './PixelIcons'
import { afterHoursOpen } from '../game/after-hours'
import { activityAvailable, nightActivity, nightFinished, type NightActivity } from '../game/after-hours-visit'
import { newId } from '../lib/crypto-random'
import type { Card, CounterCustomer, GameAction, GameState, OwnedCard } from '../game/types'
import { WarehouseAuction } from './WarehouseAuction'
import { BlindBoxBooth } from './BlindBoxBooth'
import { WeeklyAuction } from './WeeklyAuction'
import { weeklyCardEligible, weeklySchedule } from '../game/weekly-auction'
import '../styles/components/night-market.css'

export interface AfterHoursMarketProps {
  state: GameState
  act: (action: GameAction, message: string) => boolean | void
  detail: (card: OwnedCard) => void
  cardPool?: Card[]
  finishDay?:()=>void
  onExit?:()=>void
}
const unfinished=(guest?:CounterCustomer)=>guest&&(guest.stage!=='resolved'||guest.items?.some(item=>item.status==='pending'))?1:0
const titles = { auction:'星光拍卖会', weekly:'主题送拍', blind:'秘宝福袋' }

export function AfterHoursMarket(props: AfterHoursMarketProps) {
  const {state,act,onExit}=props
  const open=afterHoursOpen(state), r=state.reception
  const room=nightActivity(state), finished=nightFinished(state)
  const schedule=weeklySchedule(state.day)
  const back=useRef<HTMLButtonElement>(null)
  const exit=()=>{
    if(room&&!finished&&act({type:'EXIT_AFTER_HOURS',id:newId()},'')===false)return
    onExit?.()
  }
  useWindowBack(room ? exit : undefined)
  useLayoutEffect(()=>{back.current?.focus({preventScroll:true})},[room])
  if(finished)return null
  const left=(r?.queue.length??0)+(r?.retailQueue?.length??0)+unfinished(r?.active)+unfinished(r?.retail)
  const enter=(activity:NightActivity)=>{
    if(open&&activityAvailable(state,activity))act({type:'ENTER_AFTER_HOURS',activity,id:newId()},'')
  }
  const canSubmit = !room && state.cards.some(card=>weeklyCardEligible(card,schedule.week))
  return <section className="night-market" aria-label="闭店市场" data-after-hours-open={open} data-market-view={room??'street'}>
    <nav className="night-locations" aria-label="市场地点">
      {room&&<button ref={back} data-night-target="back" onClick={exit}><ArrowLeft size={17}/>退出回店</button>}
      <span><Clock3 size={15}/>{room?titles[room]:`第 ${state.day} 夜`}</span>
      <small>{room?'退出后只能打烊':'每晚只能参加一项活动'}</small>
    </nav>
    {!open&&<div className="night-closed" role="status"><LockKeyhole size={18}/><span>打烊后开放{left?` · ${left} 位客人待接待`:''}</span></div>}
    {!room&&<div className="night-activities" aria-label="后街活动">
      <button className="night-activity-logo" data-night-target="auction" disabled={!open||state.business?.day!==state.day} onClick={()=>enter('auction')} aria-label="前往拍卖会">
        <img src="/images/after-hours-auction.svg" alt={titles.auction}/><strong>举牌竞拍</strong>
      </button>
      <button className="night-activity-logo" data-night-target="weekly" disabled={!open||!canSubmit} onClick={()=>enter('weekly')} aria-label="主题送拍" aria-describedby="night-theme">
        <span id="night-theme">今日主题 · {schedule.theme.title}</span>
        <img src="/images/after-hours-consign.svg" alt={titles.weekly}/><strong>{canSubmit?'送拍我的卡':'暂无符合主题的卡'}</strong>
      </button>
      <button className="night-activity-logo" data-night-target="blind" disabled={!open||!state.blindPool} onClick={()=>enter('blind')} aria-label="前往福袋店">
        <img src="/images/after-hours-blind.svg" alt={titles.blind}/><strong>前往福袋店</strong>
      </button>
    </div>}
    {room==='auction'&&<WarehouseAuction key={state.business?.auction.id??state.day} {...props} blocked={!open}/>}
    {room==='weekly'&&<WeeklyAuction key={state.day} {...props} blocked={!open}/>}
    {room==='blind'&&<BlindBoxBooth key={state.blindPool?.id??state.day} {...props} blocked={!open}/>}
    {!room&&open&&props.finishDay&&<footer className="night-finish"><button className="button primary" onClick={props.finishDay}>结束今天并结算 →</button></footer>}
  </section>
}
