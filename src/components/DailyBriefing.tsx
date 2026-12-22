import { useId, useMemo, useState } from 'react'
import { WindowView } from './WindowHost'
import { ArrowRight, ChevronLeft, ChevronRight, Coins, Gavel, Heart, Package, Sparkles, Store, Sun, TrendingUp, Wallet } from './PixelIcons'
import { briefingSchedule, calendarPageStart, PAGE_DAYS, type AgendaItem } from '../game/briefing-schedule'
import { money } from '../game/catalog'
import { marketHoldings } from '../game/market-holdings'
import { relocationRequirements } from '../game/premises'
import { shopTier } from '../game/shop-tiers'
import type { GameState } from '../game/types'
import { simplifiedChinese } from '../lib/locale'
import '../styles/components/daily-briefing.css'

type BriefingProps = { state: GameState } & (
  | { start: () => void; journey: () => void; onClose?: never }
  | { start?: never; journey?: never; onClose: () => void }
)

const categories = {
  shop: { label: '店务', Icon: Package },
  bill: { label: '账款', Icon: Coins },
  auction: { label: '拍卖', Icon: Gavel },
  market: { label: '行情', Icon: TrendingUp },
}
const weekdays = ['一', '二', '三', '四', '五', '六', '日']

function Mark({ kind }: { kind: AgendaItem['kind'] }) {
  const { Icon } = categories[kind]
  return <i className="diary-mark" data-kind={kind} aria-hidden="true"><Icon size={14}/></i>
}

export function DailyBriefing({ state, start, journey, onClose }: BriefingProps) {
  const title = useId()
  const { summary, last, dateInfo, upcoming } = useMemo(() => briefingSchedule(state), [state])
  const [selected, select] = useState(state.day)
  const first = calendarPageStart(selected)
  const days = Array.from({ length: PAGE_DAYS }, (_, i) => dateInfo(first + i))
  const { notes, markets } = days[selected - first]
  const today = selected === state.day
  const holdings = useMemo(() => marketHoldings(state, summary.events), [state, summary.events])
  const premises = shopTier(state)
  const requirements = journey ? relocationRequirements(state) : []
  const canMove = requirements.length > 0 && requirements.every(item => item.met)

  return <WindowView className="morning-dialog shop-diary" labelledBy={title} onBack={onClose} onBackdrop={onClose}
    title={onClose?'经营日历':undefined} closeLabel="关闭日历">
    {!onClose&&<header className="diary-header">
      <Sun size={26}/>
      <h1 id={title}>今日简报</h1>
      <span className="diary-today">第 {state.day} 天</span>
      <div className="diary-finances">
        <span><Wallet size={16}/>资金 <b>{money(state.cash)}</b></span>
        <span><Sparkles size={16}/>声望 <b>{summary.reputation}</b></span>
        <span><Heart size={16}/>体力 <b>{summary.stamina}</b></span>
      </div>
    </header>}
    <div className="diary-spread">
      <section className="diary-calendar" aria-label="经营日历">
        <div className="diary-nav">
          <button aria-label="上两周" disabled={first === 1} onClick={() => select(first - PAGE_DAYS)}><ChevronLeft size={14}/></button>
          <h2>第 {first}–{first + PAGE_DAYS - 1} 天</h2>
          <button aria-label="下两周" disabled={first + PAGE_DAYS > last} onClick={() => select(first + PAGE_DAYS)}><ChevronRight size={14}/></button>
          <button className="diary-return" disabled={today} onClick={() => select(state.day)}>回到今天</button>
        </div>
        <div className="diary-weekdays" aria-hidden="true">{weekdays.map(label => <span key={label}>{label}</span>)}</div>
        <div className="diary-grid">
          {days.map(({ date, notes, markets, kinds }) => {
            const hint = [...notes.map(item => item.title), ...markets.map(event => simplifiedChinese(event.target.label))].join('、')
            return <button key={date} className="diary-day" data-past={date < state.day}
              aria-current={date === state.day ? 'date' : undefined} aria-pressed={date === selected}
              aria-label={`第 ${date} 天`} title={hint || undefined} onClick={() => select(date)}>
              <b>{date}</b>
              <span>{kinds.map(kind => <Mark key={kind} kind={kind}/>)}</span>
            </button>
          })}
        </div>
        <div className="diary-key">
          {(['shop', 'market', 'bill', 'auction'] as const).filter(kind => kind !== 'auction' || summary.weekly)
            .map(kind => <span key={kind}><Mark kind={kind}/>{categories[kind].label}</span>)}
        </div>
      </section>
      <article className="diary-page" key={selected} aria-live="polite" aria-label={`第 ${selected} 天事项`}>
        <header><h2>{today ? '今日事项' : '当日事项'}</h2><strong>第 {selected} 天</strong></header>
        {notes.length ? <ul className="diary-notes">
          {notes.map((item, i) => <li key={i}>
            <Mark kind={item.kind}/>
            <div><h3>{item.title}</h3><p>{item.detail}</p></div>
          </li>)}
        </ul> : <p className="diary-empty">{selected < state.day ? '没有留存的事项。' : '暂无已安排的事项。'}</p>}
        <section className="diary-market">
          <h2><TrendingUp size={17}/>{today ? '今日行情' : '已知行情'}
            {today && markets.length > 0 && <small title="同一张卡受多条行情影响时只计一次，寄售卡不计入。">共影响自有卡 {holdings.total} 张</small>}
          </h2>
          {markets.length ? markets.map(event => <div key={event.id} className="diary-quote">
            <div><h3>{simplifiedChinese(event.target.label)}
              {today && <small>持有 {holdings.byEvent.get(event.id) ?? 0} 张</small>}
            </h3>
              <p>{simplifiedChinese(event.title)} · 第 {event.startDay}–{event.endDay} 天</p>
              <p>{simplifiedChinese(event.description)}</p>
            </div>
            <b data-fall={event.multiplier < 1}>{event.multiplier < 1 ? '−' : '+'}{Math.round(Math.abs(event.multiplier - 1) * 100)}%</b>
          </div>) : <p className="diary-empty">{today ? '暂无行情变动。' : '暂无已知行情。'}</p>}
        </section>
      </article>
      {upcoming.length > 0 && <section className="diary-next">
        <h2>接下来七天 <small>第 {state.day + 1}–{state.day + 7} 天</small></h2>
        <div className="diary-upcoming">
          {upcoming.map((item, i) => <button key={i} aria-pressed={selected === item.day} onClick={() => select(item.day)}>
            <time>第 {item.day} 天</time><Mark kind={item.kind}/>
            <span>{item.title}{item.kind === 'market' && ` · ${item.detail}`}</span><ChevronRight size={12}/>
          </button>)}
        </div>
      </section>}
    </div>
    <footer className="diary-footer">
      <Store size={21}/><div><b>Lv.{premises.level} · {premises.name}</b><small>{premises.area}</small></div>
      {onClose ? <button className="diary-primary" onClick={onClose}>返回店铺 <ArrowRight size={16}/></button> : <>
        <button className="diary-move" aria-label="店铺与登顶主线 ↗" onClick={journey}>{canMove ? `搬迁升至 Lv.${premises.level+1}` : '店铺搬迁'} ↗</button>
        <button className="diary-primary morning-open-sign" disabled={!summary.ready} onClick={start} data-window-focus>
          {summary.ready ? '开始营业' : '准备开门'}<ArrowRight size={17}/>
        </button>
      </>}
    </footer>
  </WindowView>
}
