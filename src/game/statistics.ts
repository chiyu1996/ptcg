import { getFinanceDays } from './finance'
import { ledgerGroup, STAT_GROUPS, summarizeFinanceDay } from './statistics-ledger'
import type { StatGroups } from './statistics-ledger'
import type { GameState } from './types'

export function dailyTradeTotals(state:GameState) {
  const visits=state.customerVisits??[]
  const lots=state.weeklyAuction?.day===state.day?state.weeklyAuction.lots.filter(l=>l.status==='sold'):[]
  const r=state.reception
  const collectorSales=state.ledger.filter(entry=>entry.day===state.day&&entry.kind==='sale'&&entry.text.startsWith('网上委托'))
  const pickups=visits.filter(v=>v.listingId.startsWith('pickup-')).length
  const customers=r?[...r.completed,r.active,...(r.retailCompleted??[]),r.retail].filter(g=>g&&g.stage!=='arriving').length+pickups:visits.length
  const revenue=(state.dailyBulkSales?.revenue??0)+visits.reduce((sum,v)=>sum+v.amount,0)+lots.reduce((sum,l)=>sum+(l.net??0),0)+collectorSales.reduce((sum,entry)=>sum+entry.amount,0)
  const units=(state.dailyBulkSales?.units??0)+visits.filter(v=>v.purchased).length+lots.length+collectorSales.length
  return {customers,revenue,units}
}

export type StatisticsPeriod='day'|'week'|'month'|'all'
export const STAT_PERIODS=[{id:'day',label:'每日统计'},{id:'week',label:'每周统计'},{id:'month',label:'每月统计'},{id:'all',label:'游戏统计'}] as const
export function statisticsWindow(period:StatisticsPeriod,day:number,throughDay:number) {
  const size=period==='day'?1:period==='week'?7:28
  const start=period==='all'?1:Math.floor((day-1)/size)*size+1
  return {start,end:period==='all'?throughDay:Math.min(start+size-1,throughDay),size}
}
export function gameStatistics(state:GameState,period:StatisticsPeriod,day:number,throughDay:number) {
  const window=statisticsWindow(period,day,throughDay)
  const days=getFinanceDays(state).filter(d=>d.day>=window.start&&d.day<=window.end)
  const archive=period==='all'&&state.finance?.archive&&state.finance.archive.throughDay<=throughDay?state.finance.archive:undefined
  let income=archive?.income??0,expenses=archive?.expenses??0,partial=archive?.partial??false
  const groups:StatGroups={...archive?.groups}
  for(const record of days){
    const summary=summarizeFinanceDay(record)
    income+=summary.income;expenses+=summary.expenses;partial||=summary.partial
    for(const [key,value] of Object.entries(summary.groups))groups[key as keyof StatGroups]=(groups[key as keyof StatGroups]??0)+value
  }
  const recordedDays=days.length+(archive?.days??0)
  partial||=recordedDays<window.end-window.start+1
  const reports=state.history.filter(r=>r.day>=window.start&&r.day<=window.end)
  if(window.start<=state.day&&state.day<=window.end&&!reports.some(r=>r.day===state.day)){
    const today=days.find(d=>d.day===state.day)
    if(today)reports.push({day:state.day,...dailyTradeTotals(state),expenses:today.expenses,graded:0,rejected:0})
  }
  const entries=days.slice().sort((a,b)=>b.day-a.day).flatMap(d=>d.entries.slice().reverse())
  return {...window,income,expenses,net:income-expenses,partial,recordedDays,archivedDays:archive?.days??0,
    categories:STAT_GROUPS.filter(g=>(groups[g.id]??0)>0).map(g=>({...g,amount:groups[g.id]!,entries:entries.filter(e=>ledgerGroup(e)===g.id)})),
    entries,reports,units:reports.reduce((n,r)=>n+r.units,0),customers:reports.reduce((n,r)=>n+r.customers,0),graded:reports.reduce((n,r)=>n+r.graded,0),rejected:reports.reduce((n,r)=>n+(r.rejected??0),0),
    completeServiceRecords:reports.length===window.end-window.start+1,
  }
}
