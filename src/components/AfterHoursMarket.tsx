import { useLayoutEffect, useRef } from 'react'
import { useWindowActive } from '../hooks/useWindow'
import { ArrowLeft, ArrowRight, Clock3, Coins, LockKeyhole } from './PixelIcons'
import { money } from '../game/catalog'
import { afterHoursOpen } from '../game/after-hours'
import { gradingUnlocked } from '../game/progression'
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
  const active=useWindowActive()
  const exit=()=>{
    if(room&&!finished&&act({type:'EXIT_AFTER_HOURS',id:newId()},'')===false)return
    onExit?.()
  }
  useLayoutEffect(()=>{back.current?.focus({preventScroll:true})},[room])
  useLayoutEffect(()=>{
    if(!active||finished)return
    // A nested inspector, prize reveal or dispensing animation handles Escape first.
    const keydown=(event:KeyboardEvent)=>{
      if(event.key!=='Escape'||event.defaultPrevented||event.repeat||event.isComposing)return
      if(event.composedPath().some(node=>node instanceof HTMLDialogElement)||document.querySelector('dialog[open]'))return
      event.preventDefault()
      back.current?.click()
    }
    document.addEventListener('keydown',keydown)
    return ()=>document.removeEventListener('keydown',keydown)
  },[active,finished])
  if(finished)return null
  const left=(r?.queue.length??0)+(r?.retailQueue?.length??0)+unfinished(r?.active)+unfinished(r?.retail)
  const enter=(activity:NightActivity)=>{
    if(open&&activityAvailable(state,activity))act({type:'ENTER_AFTER_HOURS',activity,id:newId()},'')
  }
  const canSubmit = !room && state.cards.some(card=>weeklyCardEligible(card,schedule.week))
  const destinations = [
    { id:'auction', label:'前往拍卖会', ready:state.business?.day===state.day, note:state.business?.day===state.day?'举牌竞拍':'拍品准备中' },
    { id:'weekly', label:'主题送拍', ready:canSubmit, note:canSubmit?`今日主题 · ${schedule.theme.title}`:`${schedule.theme.title} · 暂无合适的卡` },
    { id:'blind', label:'前往福袋店', ready:gradingUnlocked(state)&&!!state.blindPool, note:!gradingUnlocked(state)?'Lv.3 · 营业额 ¥3,000 开放':state.blindPool?`${money(state.blindPool.price)} / 袋`:'福袋准备中' },
  ] as const
  return <section className="night-market night-page" aria-label="小店后街" data-after-hours-open={open} data-market-view={room??'street'}>
    <nav className="night-locations" aria-label="市场地点">
      <div className="night-place">
        <button ref={back} data-night-target="back" onClick={exit}><ArrowLeft size={16}/>{room?'退出回店':'返回店铺'}</button>
        <div className="night-caption">
          <h1>{room?titles[room]:'小店后街'}</h1>
          <span><Clock3 size={14}/>第 {state.day} {open?'夜':'天'}</span>
          {open?<small>{room?'退出后只能结算':'每晚只能参加一项活动'}</small>:
            <small role="status"><LockKeyhole size={13}/>打烊后开放{left?` · ${left} 位客人待接待`:''}</small>}
        </div>
      </div>
      <div className="night-funds">
        <span className="night-wallet"><Coins size={19}/>{money(state.cash)}</span>
        {!room&&open&&props.finishDay&&<button className="night-settle" aria-label="结束今天并结算 →" onClick={props.finishDay}>结束今天并结算 <ArrowRight size={15}/></button>}
      </div>
    </nav>
    {!room&&<div className="night-storefronts" role="group" aria-label="后街活动">
      <img src="/images/shop-rooms/cartoon/night.webp" className="night-scenery" alt="" fetchPriority="high"/>
      {destinations.map(({id,label,ready,note})=>{
        const disabled=!open||!ready
        return <button key={id} className="night-door" data-night-target={id} disabled={disabled}
          onClick={()=>enter(id)} aria-label={label} aria-describedby={`night-${id}-note`}>
          <span className="night-sign">
            <strong>{titles[id]}</strong>
            <small id={`night-${id}-note`}>{note}</small>
            {disabled?<LockKeyhole size={18}/>:<ArrowRight size={18}/>}
          </span>
        </button>
      })}
    </div>}
    {room==='auction'&&<WarehouseAuction key={state.business?.auction.id??state.day} {...props} blocked={!open}/>}
    {room==='weekly'&&<WeeklyAuction key={state.day} {...props} blocked={!open}/>}
    {room==='blind'&&gradingUnlocked(state)&&<BlindBoxBooth key={state.blindPool?.id??state.day} {...props} blocked={!open}/>}
  </section>
}
