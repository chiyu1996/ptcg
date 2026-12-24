import { useEffect, useId, useMemo, useState } from 'react'
import { ArrowRight, Check, ChevronLeft, ChevronRight, Coins, ReceiptText, X } from './PixelIcons'
import { WindowView } from './WindowHost'
import { gameStatistics, STAT_PERIODS } from '../game/statistics'
import type { StatisticsPeriod } from '../game/statistics'
import { getFinanceDays } from '../game/finance'
import { levelOf } from '../game/progression'
import { premisesOf, SHOP_TIERS, shopTier } from '../game/shop-tiers'
import { relocationRequirements } from '../game/premises'
import { collectorOffers, collectorProfile, collectorRequest } from '../game/collectors'
import { money } from '../game/catalog'
import { simplifiedChinese } from '../lib/locale'
import type { GameState } from '../game/types'
import '../styles/components/day-statistics.css'

const signed=(n:number)=>`${n>0?'+':n<0?'−':''}${money(Math.abs(n))}`

export function DayStatistics({state,day,closing=false,onClose,onMove}:{state:GameState;day:number;closing?:boolean;onClose:()=>void;onMove?:()=>void}) {
  const title=useId(),panel=useId()
  const [period,setPeriod]=useState<StatisticsPeriod>('day'),[anchor,setAnchor]=useState(day)
  const summary=useMemo(()=>gameStatistics(state,period,anchor,day),[state,period,anchor,day])
  const [expanded,setExpanded]=useState<string>(),[entryLimit,setEntryLimit]=useState(20)
  const firstDay=getFinanceDays(state)[0]?.day??day
  const cash=getFinanceDays(state).find(record=>record.day===day)?.cash
  const weeklyOpen=collectorOffers(state,'weekly').filter(order=>order.claimedDay===undefined)
  const current=shopTier(state),next=SHOP_TIERS.find(shop=>shop.tier===current.tier+1),requirements=next?relocationRequirements(state):[],canMove=requirements.every(item=>item.met)
  const canRelocateToday=closing&&!!next&&!!onMove&&premisesOf(state).movedDay<state.day
  useEffect(()=>{setExpanded(undefined);setEntryLimit(20)},[period,anchor])
  const label=STAT_PERIODS.find(p=>p.id===period)!.label
  const range=summary.start===summary.end?`第 ${summary.start} 天`:`第 ${summary.start}–${summary.end} 天`
  const periodLabel=period==='week'?`第 ${Math.floor((summary.start-1)/7)+1} 周 · ${range}`:period==='month'?`第 ${Math.floor((summary.start-1)/28)+1} 月 · ${range}`:range
  const pick=(next:StatisticsPeriod)=>{setPeriod(next);setAnchor(day)}
  return <WindowView className="closing-statistics" labelledBy={title} title={closing?undefined:'营业统计'} closeLabel="关闭营业统计" data={{statisticsPeriod:period,throughDay:day}} onBack={onClose}>
    {closing&&<header className="statistics-heading">
      <div><ReceiptText size={22}/><span>PTCG：可能是假的 <i>/</i> 打烊结算</span></div>
      <span className="statistics-day-ticket">第 {day} 天 · 营业终了</span>
      <button className="statistics-close" aria-label="关闭营业统计" onClick={onClose}><X size={23}/></button>
    </header>}
    <div className="statistics-book">
      <aside className="statistics-bookmarks">
        <div className="statistics-seal" aria-hidden="true"><Coins size={44}/><i/><i/><i/></div>
        <nav className="statistics-tabs" aria-label="统计周期">{STAT_PERIODS.map(p=><button key={p.id} aria-pressed={period===p.id} aria-controls={panel} onClick={()=>pick(p.id)}><span>{p.label}</span><ChevronRight size={17}/></button>)}</nav>
        <div className="statistics-shop-stamp"><span>店铺 Lv.{levelOf(state)}</span>{period==='all'?<span>已累计开包 {state.packsOpened.toLocaleString('zh-CN')} 次</span>:null}</div>
      </aside>
      <section className="statistics-paper" id={panel} aria-label={label}>
        <div className="statistics-paper-top"><div><h2 id={closing?title:undefined}>{label}</h2></div><div className="statistics-period-nav"><button aria-label="上一统计周期" disabled={period==='all'||summary.start<=firstDay} onClick={()=>setAnchor(summary.start-1)}><ChevronLeft size={18}/></button><span>{periodLabel}</span><button aria-label="下一统计周期" disabled={period==='all'||summary.end>=day} onClick={()=>setAnchor(summary.start+summary.size)}><ChevronRight size={18}/></button></div></div>
        <div className="statistics-paper-scroll" key={`${period}:${anchor}`}>
          <div className={`statistics-balance${summary.net<0?' is-loss':''}`}><span>{period==='day'?'当日结余':period==='all'?'累计结余':'本期结余'}</span><strong>{summary.recordedDays?signed(summary.net):'—'}</strong>{!summary.recordedDays?<p>暂无记录</p>:null}</div>
          <div className="statistics-totals"><span>收入 <b>{summary.recordedDays?money(summary.income):'—'}</b></span><span>支出 <b>{summary.recordedDays?money(summary.expenses):'—'}</b></span><span>已记录 {summary.recordedDays} 个营业日</span></div>
          {closing&&period==='day'&&anchor===day&&!!state.supply?.delivered&&<p className="next-collector">明早到货 · 林经理送来 {state.supply.delivered} 盒预订卡包，货款已付。</p>}
          {closing&&period==='day'&&anchor===day&&<p className="next-collector">
            {weeklyOpen.length?<><b>本周委托还剩 {weeklyOpen.length} 位</b>　{weeklyOpen.map(order=>collectorProfile(order.collector).name+'求购'+collectorRequest(order).target).join('，')} · 第 {weeklyOpen[0].deadline} 天打烊前截止。</>:
            <>明早开门刷新今日临时委托。</>}
          </p>}
          {summary.partial?<p className="statistics-partial"><ReceiptText size={15}/>此时段部分流水缺失</p>:null}
          <div className="statistics-rows" aria-label="分类收支">{(['income','expense'] as const).map(direction=>{
            const groups=summary.categories.filter(g=>g.direction===direction)
            return <section className={`statistics-direction statistics-${direction}`} key={direction}>
              <h3>{direction==='income'?'收入明细':'支出明细'}</h3>
              {groups.length?groups.map(group=><div className="statistics-category" key={group.id}>
                <button className="statistics-category-row" aria-expanded={expanded===group.id} onClick={()=>{setExpanded(current=>current===group.id?undefined:group.id);setEntryLimit(20)}}><span><i>{direction==='income'?'+':'−'}</i>{group.label}</span><strong>{direction==='income'?'+':'−'}{money(group.amount)}</strong><ChevronRight size={15}/></button>
                {expanded===group.id?<div className="statistics-category-detail" aria-label={`${group.label}明细`}>
                  {group.entries.length?<><ol>{group.entries.slice(0,entryLimit).map(entry=><li key={entry.id}><span><small>第 {entry.day} 天</small>{simplifiedChinese(entry.text)}</span><b>{signed(entry.amount)}</b></li>)}</ol>{group.entries.length>entryLimit?<button className="statistics-more" onClick={()=>setEntryLimit(n=>n+20)}>再看 20 笔（还有 {group.entries.length-entryLimit} 笔）</button>:null}</>:<p>该分类仅留存汇总</p>}
                </div>:null}
              </div>):<p className="statistics-empty">{summary.recordedDays?direction==='income'?'暂无收入':'暂无支出':'暂无流水'}</p>}
            </section>
          })}</div>
          {summary.reports.length?<div className="statistics-trade-counts"><span>{!summary.completeServiceRecords?'已保留的接待记录 · ':''}接待 <b>{summary.customers}</b> 位客人</span><span>售出 <b>{summary.units}</b> 件商品</span>{summary.graded||summary.rejected?<span>评级完成 <b>{summary.graded}</b> 张{summary.rejected?` · 拒评 ${summary.rejected} 张`:''}</span>:null}</div>:null}
          {summary.archivedDays?<p className="statistics-archive"><Check size={14}/>更早 {summary.archivedDays} 天已归档</p>:null}
        </div>
      </section>
    </div>
    <footer className="statistics-footer"><span><Check size={16}/>{cash!==undefined?`当日现金 ${money(cash)} · `:''}{closing?'进度已自动保存':'每日结算时保存'}</span>
      <div className="statistics-footer-actions">
        {canRelocateToday&&<button className="statistics-move" disabled={!canMove} title={requirements.map(item=>item.label).join(' · ')} onClick={onMove}>
          搬迁至 Lv.{next.level} · {money(next.fee)}
        </button>}
        <button className="statistics-continue" onClick={onClose} data-window-focus>{closing?`迎接第 ${state.day} 天`:'收好账册'}<ArrowRight size={18}/></button>
      </div>
    </footer>
  </WindowView>
}
