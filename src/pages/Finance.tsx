import {amounts,bankOpen,owed} from '../game/banking'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight, ChevronLeft, ChevronRight, ReceiptText } from '../components/PixelIcons'
import { assetBreakdown, getFinanceDays } from '../game/finance'
import { money } from '../game/catalog'
import { simplifiedChinese } from '../lib/locale'
import { TrendChart } from '../components/TrendChart'
import { useOnRoomLeave, useWindowBack } from '../hooks/useWindow'
import '../styles/pages/ledger.css'
import { DayStatistics } from '../components/DayStatistics'
import type { FinanceDay, LedgerEntry, PricePoint } from '../game/types'
import type { ViewProps } from '../ui-types'
import { residentOf, RESIDENT } from '../game/resident'
import { newId } from '../lib/crypto-random'

const KIND_LABEL: Record<LedgerEntry['kind'],string>={bank:'投资和贷款',sale:'销售收入',purchase:'进货收卡',grading:'评级费用',open:'开包',commission:'工作室委托',restoration:'修复费用',auction:'拍卖支出','auction-sale':'送拍成交','auction-fee':'拍卖佣金',consignment:'寄售结算',refund:'库存退回',rest:'店主补给',incident:'交易纠纷',unlock:'卡包解锁',support:'新手开包补贴',dismissal:'福袋换店费',rent:'店铺房租',relocation:'搬迁装修'}
const signed=(value:number)=>`${value>0?'+':value<0?'−':''}${money(Math.abs(value))}`

export default function Finance(p: ViewProps) {
  const [view, setView] = useState<'assets'|'bank'|'receipt'>('assets')
  const opener = useRef<HTMLElement | null>(null)
  const show = (next:typeof view) => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setView(next)
  }
  useWindowBack(view==='assets' ? undefined : () => {
    setView('assets')
    requestAnimationFrame(()=>opener.current?.focus({preventScroll:true}))
  })
  const [amount,setAmount]=useState(amounts[0])
  const {investment,loan,lastReturn}=p.state.bank??{}
  const [range,setRange]=useState(30),[selectedDay,setSelectedDay]=useState(p.state.day),[period,setPeriod]=useState(Math.floor((p.state.day-1)/28)),[expensesOnly,setExpensesOnly]=useState(false)
  const days=useMemo(()=>getFinanceDays(p.state),[p.state.finance,p.state.history,p.state.day,p.state.ledger,p.state.customerVisits])
  const dayMap=useMemo(()=>new Map(days.map(d=>[d.day,d])),[days])
  const assets=useMemo(()=>assetBreakdown(p.state),[p.state])
  const points:PricePoint[]=days.filter(d=>d.assets!==undefined&&(range===0||d.day>p.state.day-range)).map(d=>({day:d.day,value:d.assets!}))
  const selected=dayMap.get(selectedDay),entries=(selected?.entries??[]).filter(e=>!expensesOnly||e.amount<0).slice().reverse()
  const [entryLimit,setEntryLimit]=useState(30)
  const [statisticsOpen,setStatisticsOpen]=useState(false)
  useOnRoomLeave(()=>{setStatisticsOpen(false);setView('assets')})
  const lastPeriod=Math.floor((p.state.day-1)/28),start=period*28+1
  const net=selected?selected.income-selected.expenses:0
  const today=dayMap.get(p.state.day)
  const todayNet=(today?.income??0)-(today?.expenses??0)
  useEffect(()=>{setSelectedDay(p.state.day);setPeriod(Math.floor((p.state.day-1)/28))},[p.state.day])
  useEffect(()=>setEntryLimit(30),[selectedDay,expensesOnly])
  const select=(day:number)=>{setSelectedDay(day);setPeriod(Math.floor((day-1)/28));if(range&&day<=p.state.day-range)setRange(0)}
  const changeRange=(next:number)=>{setRange(next);if(next&&selectedDay<=p.state.day-next){setSelectedDay(p.state.day);setPeriod(lastPeriod)}}
  const pickPeriod=(next:number)=>{
    setPeriod(next)
    const first=days.find(d=>d.day>=next*28+1&&d.day<=next*28+28)
    if(first)select(first.day)
  }
  return <div className="finance-page page-enter">
    {residentOf(p.state).debt>0?<div className="rent-ledger-note"><span>{RESIDENT.name}的租金账 · 待付房租 <b>{money(residentOf(p.state).debt)}</b></span><button className="button secondary" disabled={p.state.cash<residentOf(p.state).debt} onClick={()=>p.act({type:'PAY_RENT',id:newId()},'欠租已补缴，记入今日开销。')}>补缴房租</button></div>:null}
    <header className="room-tools ledger-tabs">
      <button aria-pressed={view==='assets'} onClick={()=>show('assets')}>资产走势</button>
      <button className="ledger-slip" aria-pressed={view==='receipt'&&selectedDay===p.state.day} onClick={()=>{select(p.state.day);show('receipt')}}>
        <ReceiptText size={20}/>今日收支票据 <strong>净收益 {signed(todayNet)}</strong><ArrowUpRight size={15}/>
      </button>
      {bankOpen(p.state)&&<button aria-pressed={view==='bank'} onClick={()=>show('bank')}>投资和贷款{loan&&loan.due<=p.state.day?' · 待还款':''}</button>}
      <button className="ledger-statistics" onClick={()=>setStatisticsOpen(true)}>营业统计 <ArrowUpRight size={15}/></button>
    </header>
    <div className="finance-ledger-book">
    <section hidden={view!=='assets'} className="panel asset-chart-panel" aria-label="净资产走势图">
      <div className="finance-panel-head"><div><span className="finance-eyebrow">净资产</span><strong className="finance-total">{money(assets.total)}</strong></div><div className="finance-range" aria-label="资产记录范围">{[{n:7,label:'近 7 天'},{n:30,label:'近 30 天'},{n:0,label:'全部'}].map(r=><button key={r.n} aria-pressed={range===r.n} onClick={()=>changeRange(r.n)}>{r.label}</button>)}</div></div>
      <TrendChart points={points} label="净资产走势" selectedDay={selectedDay} onSelectDay={select}/>
      <details className="asset-explanation"><summary>资产明细</summary><div><span>现金 <b>{money(assets.cash)}</b></span><span>卡包库存 <b>{money(assets.products)}</b></span><span>自有单卡 <b>{money(assets.cards)}</b></span>{assets.investment>0&&<span>投资 <b>{money(assets.investment)}</b></span>}{assets.loan>0&&<span>待还 <b>−{money(assets.loan)}</b></span>}{assets.rent>0&&<span>欠租 <b>−{money(assets.rent)}</b></span>}</div></details>
    </section>
      {view==='bank'&&bankOpen(p.state)&&(
        <section className="bank-book" aria-label="投资和贷款">
          <header>可用资金 <b>{money(p.state.cash)}</b></header>
          <div className="bank-amounts">{amounts.map(n=><button key={n} aria-pressed={n===amount} onClick={()=>setAmount(n)}>{money(n)}</button>)}</div>
          <section><h3>投资</h3>
            {investment?<b>{money(investment.principal)} · 第 {investment.due} 天结算</b>:<button className="button primary" disabled={p.state.cash<amount||!!loan&&loan.due<=p.state.day} onClick={()=>p.act({type:'INVEST',amount,id:newId()},'')}>投资 {money(amount)} · 3 天 · −20% 至 +20%</button>}
            {lastReturn&&<p>第 {lastReturn.day} 天投资盈亏 {signed(lastReturn.profit)}</p>}
          </section>
          <section><h3>贷款</h3>
            {loan?<><p>第 {loan.due} 天到期 · 未还 {money(loan.remaining)}</p><button className="button secondary" disabled={p.state.cash<loan.remaining} onClick={()=>p.act({type:'REPAY',id:newId()},'')}>结清 {money(loan.remaining)}</button><p>到期自动扣款，余额不足时逐日抵扣。</p></>:<><p>7 天 · 利息 5% · 到期还 {money(owed(amount))}</p><button className="button secondary" onClick={()=>p.act({type:'BORROW',amount,id:newId()},'')}>借入 {money(amount)}</button></>}
          </section>
        </section>
      )}
      {view==='receipt'&&(
      <section className="panel day-transactions" aria-label="每日收支明细">
        <h3 aria-live="polite">第 {selectedDay} 天 · 收支票据</h3>
        {selected?<><div className="daily-totals"><span>入账<b className="finance-gain">{signed(selected.income)}</b></span><span>开销<b className="finance-loss">{selected.expenses?`−${money(selected.expenses)}`:money(0)}</b></span><span>净收益<b className={net<0?'finance-loss':'finance-gain'}>{signed(net)}</b></span></div>
          <div className="transaction-filters" aria-label="收支明细筛选"><button aria-pressed={!expensesOnly} onClick={()=>setExpensesOnly(false)}>全部明细</button><button aria-pressed={expensesOnly} onClick={()=>setExpensesOnly(true)}>仅看开销</button><span>{entries.length} 笔</span></div>
          {selected.partial?<p className="finance-partial">部分历史明细缺失。</p>:null}
          <div className="daily-entry-list">{entries.length?entries.slice(0,entryLimit).map(e=><article key={e.id}><div><span>{KIND_LABEL[e.kind]??'收支记录'}</span><p>{simplifiedChinese(e.text)}</p></div><strong className={e.amount<0?'finance-loss':'finance-gain'}>{signed(e.amount)}</strong></article>):<div className="financial-empty"><ReceiptText size={25}/><p>{expensesOnly?'当天没有已记录的开销。':'当天没有已记录的收支。'}</p></div>}</div>
          {entries.length>entryLimit?<button className="text-button finance-more" onClick={()=>setEntryLimit(n=>n+30)}>查看更多明细（剩余 {entries.length-entryLimit} 笔）</button>:null}
        </>:<div className="financial-empty"><ReceiptText size={25}/><p>这一天没有可用记录。</p></div>}
      </section>
      )}
      <section className="panel revenue-calendar" aria-label="每日收益日历">
        <div className="finance-panel-head"><div><h2>每日收益</h2></div><div className="calendar-navigation"><button className="icon-button" aria-label="上一期营业日历" disabled={period===0} onClick={()=>pickPeriod(period-1)}><ChevronLeft size={17}/></button><button className="icon-button" aria-label="下一期营业日历" disabled={period>=lastPeriod} onClick={()=>pickPeriod(period+1)}><ChevronRight size={17}/></button></div></div>
        <div className="calendar-period"><strong>第 {start}–{start+27} 天</strong></div>
        <div className="revenue-calendar-grid">{Array.from({length:28},(_,i)=>{
          const day=start+i,record=dayMap.get(day),future=day>p.state.day,result=record?record.income-record.expenses:0
          return <CalendarDay key={day} day={day} record={record} future={future} today={day===p.state.day} selected={day===selectedDay} value={result} onSelect={()=>{select(day);show('receipt')}}/>
        })}</div>
        <div className="calendar-key"><span className="calendar-key-gain">＋ 正收益</span><span className="calendar-key-loss">− 净支出</span><span>— 无记录</span></div>
      </section>
    </div>
      {statisticsOpen?<DayStatistics state={p.state} day={p.state.day} onClose={()=>setStatisticsOpen(false)}/>:null}
  </div>
}

function CalendarDay({day,record,future,today,selected,value,onSelect}:{day:number;record?:FinanceDay;future:boolean;today:boolean;selected:boolean;value:number;onSelect:()=>void}) {
  const kind=!record?'unknown':value>0?'gain':value<0?'loss':'flat'
  const amount=!record?'—':`${value>0?'+':value<0?'−':''}${Math.abs(value)>=10000?`${(Math.abs(value)/10000).toFixed(1)}万`:Math.abs(value).toLocaleString()}`
  return <button className={`revenue-day ${kind} ${today?'today':''}`} disabled={future||!record} aria-pressed={selected} aria-label={`第 ${day} 天${today?'，今日':''}，${record?`净收益 ${signed(value)}`:future?'尚未营业':'无记录'}`} onClick={onSelect}><span>{day}{today?<i>今</i>:null}</span><strong>{amount}</strong></button>
}
