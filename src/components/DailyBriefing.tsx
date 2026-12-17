import { useEffect, useId, useRef } from 'react'
import { ArrowRight, Sun } from './PixelIcons'
import { dailyBriefing } from '../game/daily-briefing'
import { collectorRequest, pickupText } from '../game/collectors'
import { weeklyRent } from '../game/shop-tiers'
import { featureUnlocked } from '../game/unlocks'
import { money } from '../game/catalog'
import { displayName, simplifiedChinese } from '../lib/locale'
import type { GameState } from '../game/types'
import './daily-briefing.css'

export function DailyBriefing({state,start,journey}:{state:GameState;start:()=>void;journey:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null),title=useId(),summary=dailyBriefing(state)
  useEffect(()=>{
    const panel=dialog.current!,previous=document.activeElement instanceof HTMLElement?document.activeElement:null
    panel.showModal()
    const overflow=document.body.style.overflow;document.body.style.overflow='hidden'
    return ()=>{panel.close();document.body.style.overflow=overflow;if(previous?.isConnected)previous.focus({preventScroll:true})}
  },[])
  useEffect(()=>{if(summary.ready&&document.activeElement===dialog.current)dialog.current?.querySelector<HTMLButtonElement>('.morning-open-sign')?.focus({preventScroll:true})},[summary.ready])
  const event=summary.events[0],previous=summary.yesterday
  const request=collectorRequest(state)
  return <dialog ref={dialog} className="morning-dialog" aria-labelledby={title} onCancel={e=>{e.preventDefault();e.stopPropagation()}}>
    <div className="morning-table">
      <aside className="morning-opening">
        <span className="morning-sun"><Sun size={34}/></span><span className="morning-time">08:30</span>
        <button className="morning-open-sign" disabled={!summary.ready} onClick={start} autoFocus><strong>{summary.ready?'开始营业':'准备开门'}</strong><span><ArrowRight size={18}/></span></button>
        <button className="morning-journey-button" aria-label="店铺与登顶主线 ↗" onClick={journey}>店铺搬迁 ↗</button><div className="morning-cup" aria-hidden="true"><i/><span/></div>
      </aside>
      <article className="morning-paper">
        <header className="morning-masthead"><span className="morning-emblem" aria-hidden="true">✦</span><h1 id={title}>今日简报</h1><span className="morning-stamp"><b>第 {state.day} 天</b></span></header>
        <div className="morning-ribbon"><span>资金 <b>{money(state.cash)}</b></span><span>声望 <b>{summary.reputation}</b></span><span>体力 <b>{summary.stamina} / 100</b></span></div>
        <div className="morning-columns">
          <section className="morning-lead"><h2>{event?simplifiedChinese(event.title):'暂无行情变动'}</h2>{event?<><div className={`morning-market-print ${event.multiplier<1?'is-down':''}`}><strong>{event.multiplier>=1?'↗':'↘'} {Math.round(Math.abs(event.multiplier-1)*100)}%</strong><span>{simplifiedChinese(event.target.label)}</span></div><small>第 {event.startDay}–{event.endDay} 天</small></>:<div className="morning-shop-print" aria-hidden="true"><i/><b>PTCG：可能是假的</b></div>}
            {summary.events.slice(1).map(item=><div className="morning-short" key={item.id}><h3>{simplifiedChinese(item.title)}</h3><p>{simplifiedChinese(item.target.label)} · {item.multiplier>=1?'上涨':'下跌'} {Math.round(Math.abs(item.multiplier-1)*100)}%，持续至第 {item.endDay} 天。</p></div>)}
          </section>
          <section className="morning-town"><h2>今日来客</h2><div className="morning-guest-count"><b>{summary.ready?summary.guests:'—'}</b></div><p>{summary.ready?`${summary.buyers} 选购 · ${summary.sellers} 售卡 · ${summary.consignors} 寄售`:'准备中…'}</p>
            {previous?<div className="morning-short"><h3>昨日经营</h3><p>收入 <b>{money(previous.revenue)}</b><br/>{previous.customers} 位客人 · {previous.units} 件售出</p></div>:null}
            {state.pickup&&<div className="morning-short"><h3>开门取卡</h3><p>{pickupText(state)}<br/>{displayName(state.pickup.card.name,state.pickup.card.language)} · {money(state.pickup.price)}</p></div>}
            {state.collectorAccess&&<div className="morning-short"><h3>{request.name}的求购单</h3><p>{request.target} · 加价 {request.premium}% 起<br/>在卡册预约，明早取卡。</p></div>}
          </section>
          <section className="morning-notices"><h2>今日事项</h2>
            {!!state.supply?.delivered&&<div className="morning-short"><h3>林经理送货到店</h3><p>预订的 {state.supply.delivered} 盒卡包已入库。</p></div>}
            {state.day===1&&<div className="morning-notice"><h3>今天的第一单</h3><p>周叔教你开店。拆一盒赠品，去卡册上架一张卡。接待结束后，记得收下供货商的名片。</p></div>}
            {summary.industry?<div className="morning-notice"><h3>{summary.industry.title}</h3><p>{summary.industry.bulletin}</p></div>:null}
            {summary.complaints.map(entry=><div className="morning-short morning-rent-due" key={entry.id}><h3>交易投诉</h3><p>{entry.text}</p></div>)}
            {summary.auction?<div className="morning-notice"><h3>仓库拍卖</h3><p>{summary.auction.cards.length} 张真卡 · 闭店后</p></div>:null}
            {summary.weekly?<div className="morning-short"><h3>{summary.weekly.day===state.day?'今晚主题拍卖开场！':'本周主题拍卖预告'}</h3><p>{summary.weekly.theme.title} · 第 {summary.weekly.day} 天<br/>{summary.weekly.theme.condition}</p></div>:null}
            {featureUnlocked(state,'staff')&&summary.staff.length?<div className="morning-short"><h3>员工</h3><p>{summary.staff.map(member=>`${member.label}${member.working?'到岗':'待补薪'}`).join('、')}</p>{summary.wages>0?<small>工资 −{money(summary.wages)}</small>:null}</div>:null}
            {featureUnlocked(state,'grading')&&(summary.grading||summary.returned)?<div className="morning-short"><h3>评级委托</h3><p>{[summary.returned && `已返件 ${summary.returned} 张`, summary.grading && `评级中 ${summary.grading} 张`].filter(Boolean).join(' · ')}</p></div>:null}
            <div className={`morning-short ${summary.debt?'morning-rent-due':''}`}><h3>{summary.rentDue?'今日收租':'下次房租'}</h3><p>{summary.debt?`待付 ${money(summary.debt)}`:`第 ${Math.ceil((state.day+1)/7)*7} 天 · ${money(weeklyRent(state))}`}</p></div>
          </section>
        </div>
      </article>
    </div>
  </dialog>
}
