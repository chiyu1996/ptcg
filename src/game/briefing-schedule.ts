import { money } from './catalog'
import { collectorRequests, pickupText } from './collectors'
import { dailyBriefing } from './daily-briefing'
import { RESIDENT } from './resident'
import { weeklyRent } from './shop-tiers'
import type { GameState } from './types'
import { featureUnlocked } from './unlocks'
import { weeklySchedule } from './weekly-auction'
import { displayName, simplifiedChinese } from '../lib/locale'

export const PAGE_DAYS = 28
export type AgendaItem = {
  day: number
  kind: 'shop' | 'bill' | 'auction' | 'market'
  title: string
  detail: string
}

/** Only announced events and existing commitments belong on the calendar.
 * Never prepare another business day to find out its market rolls. */
export function briefingSchedule(state: GameState) {
  const summary = dailyBriefing(state)
  const { day, pickup, supply, bank } = state
  const items: AgendaItem[] = []
  const add = (date: number, kind: AgendaItem['kind'], title: string, detail: string) =>
    items.push({ day: date, kind, title, detail })

  if (day === 1 && !state.supply?.introduced)
    add(day, 'shop', '今天的第一单', '跟周叔拆一盒赠品，从卡册上架一张卡。接待结束后收下供货商的名片。')
  if (summary.debt) add(day, 'bill', summary.rentDue ? '今日收租' : '待补房租', `尚需支付 ${money(summary.debt)}`)
  if (bank?.loan) {
    const { due, remaining } = bank.loan
    add(Math.max(day, due), 'bill', due > day ? '贷款到期' : '贷款待还', `待还 ${money(remaining)}`)
  }
  if (bank?.investment) add(bank.investment.due, 'bill', '投资到期', `卡市投资本金 ${money(bank.investment.principal)}，到期结算盈亏。`)
  if (bank?.lastReturn?.day === day) {
    const { profit } = bank.lastReturn
    add(day, 'bill', '投资已结算', profit === 0 ? '本金已收回' : `${profit > 0 ? '盈利' : '亏损'} ${money(Math.abs(profit))}`)
  }
  for (const entry of summary.complaints) add(day, 'shop', '交易投诉', entry.text)
  if (pickup) add(pickup.day, 'shop', '开门取卡', `${pickupText(state)} · ${displayName(pickup.card.name, pickup.card.language)} · ${money(pickup.price)}`)
  if (supply?.delivered) add(day, 'shop', '林经理送货到店', `预订的 ${supply.delivered} 盒卡包已入库。`)
  if (supply?.ordered) add(day + 1, 'shop', '预订到货', `${supply.ordered} 盒卡包将在开店前入库。`)
  if (state.collectorAccess && !pickup && state.businessClosedDay !== day) {
    const posts = collectorRequests(state)
    add(day, 'shop', '网上收卡委托', posts.map(p=>p.name+'求购'+p.target).join('，')+'。加价 '+posts[0].premium+'% 起，点「委托」选一张卡，明早取卡。')
  }
  for (const listing of state.listings) {
    if (listing.consignment)
      add(listing.consignment.expiresDay, 'shop', '寄售截止', `${displayName(listing.name)} · 未售出将退回${listing.consignment.owner}。`)
  }
  if (featureUnlocked(state, 'grading')) {
    const collected = summary.returned - state.gradingJobs.filter(j=>j.balanceDue && j.dueDay===day).length
    if (collected>0) add(day, 'shop', '评级返件', `已入库 ${collected} 张，去卡册查看结果。`)
    for (const job of state.gradingJobs) {
      const label = `${job.agency ?? 'CCIC'} · ${displayName(job.card.name, job.card.language)}`
      if (job.balanceDue) add(day, 'bill', '评级待领取', `${label} · 到评级处补差 ${money(job.balanceDue)} 领取。`)
      else add(job.dueDay, 'shop', '评级结果', label)
    }
  }
  if (summary.industry) {
    const story = summary.industry
    add(day, 'shop', story.title, story.bulletin)
    if (story.topic === 'backlog') add(story.end + 1, 'shop', `${story.agency} 恢复收件`, '经济批次恢复受理。')
  }
  if (summary.auction && state.business?.day === day && summary.auction.status === 'active' &&
      !(state.afterHoursVisit?.day === day && (state.afterHoursVisit.activity !== 'auction'||state.afterHoursVisit.closed)))
    add(day, 'auction', '星光拍卖会', `闭店后开场 · ${summary.auction.cards.length} 张真卡`)
  const returns=state.commissions?.history.filter(job=>job.dueDay===day&&job.day<day)??[]
  if(returns.length){
    const counts=[
      ['改善',returns.filter(r=>r.repair==='improved').length],
      ['无改善',returns.filter(r=>r.repair==='unchanged').length],
      ['新增损伤',returns.filter(r=>r.crackDamage||r.repair==='damaged').length],
      ['拆壳完好',returns.filter(r=>r.kind==='crack'&&r.crackDamage===false).length],
      ['制假完成',returns.filter(r=>r.kind==='disguise'||r.kind==='fakeSlab').length],
    ]
    const details=counts.filter(([,count])=>count).map(([label,count])=>label+' '+count+' 张')
    add(day,'shop','工作室返件',['已入册 '+returns.length+' 张',...details].join(' · ')+'。详见委托记录。')
  }
  const upcomingJobs=new Map<number,number>()
  for(const job of state.commissions?.jobs??[])upcomingJobs.set(job.dueDay,(upcomingJobs.get(job.dueDay)??0)+1)
  for(const [due,count] of upcomingJobs)add(due,'shop','工作室预约',`预计 ${count} 张返还卡册。`)

  const page = Math.floor((day - 1) / PAGE_DAYS)
  const last = (page + 2) * PAGE_DAYS
  for (let date = (Math.floor(day / RESIDENT.interval) + 1) * RESIDENT.interval; date <= last; date += RESIDENT.interval)
    add(date, 'bill', `店铺房租 · ${money(weeklyRent(state))}`, '按当前店铺租金计算，搬迁后金额会变化。')
  if (summary.weekly) {
    for (let date = day; date <= last; date++) {
      const { theme } = weeklySchedule(date)
      const finished = state.weeklyAuction?.day === date && state.weeklyAuction.phase === 'finished'
      add(date, 'auction', `主题送拍 · ${theme.title}`, finished ? '本场送拍已结束。' : theme.condition)
    }
  }
  for (const entry of state.ledger) {
    if (entry.day > day || entry.day < Math.max(1, day - PAGE_DAYS * 2)) continue
    if (entry.kind === 'rent') add(entry.day, 'bill', '已缴房租', money(Math.abs(entry.amount)))
    if (entry.kind === 'relocation') add(entry.day, 'shop', '店铺搬迁', entry.text)
  }
  for (const event of summary.events)
    add(event.endDay, 'market', '行情最后一天', simplifiedChinese(event.target.label))

  const byDate = items.sort((a, b) => a.day - b.day)
  const upcoming = byDate.filter(item => item.day > day && item.day <= day + 7)
  function dateInfo(date: number) {
    const notes = byDate.filter(item => item.day === date && item.kind !== 'market')
    const markets = summary.events.filter(event => event.startDay <= date && event.endDay >= date)
    const kinds = new Set(notes.map(item => item.kind))
    if (markets.length) kinds.add('market')
    return { date, notes, markets, kinds: [...kinds] }
  }
  return { summary, page, dateInfo, upcoming }
}
