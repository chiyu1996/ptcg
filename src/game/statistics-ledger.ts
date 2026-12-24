import type { FinanceArchive, FinanceDay, FinanceState, LedgerEntry } from './types'

export const STAT_GROUPS = [
  {id:'sales',label:'单卡销售',direction:'income'},
  {id:'bulk-sales',label:'批量回收',direction:'income'},
  {id:'pickups',label:'收卡委托',direction:'income'},
  {id:'collector-reviews',label:'收卡委托复核',direction:'expense'},
  {id:'consignments',label:'寄售差价与佣金',direction:'income'},
  {id:'auction-sales',label:'主题拍卖成交',direction:'income'},
  {id:'support',label:'开包补贴与库存退回',direction:'income'},
  {id:'investment-gain',label:'历史理财收益',direction:'income'},
  {id:'bank-expenses',label:'借款利息与历史理财支出',direction:'expense'},
  {id:'other-income',label:'其他与未分类收入',direction:'income'},
  {id:'purchases',label:'卡包进货与单卡收购',direction:'expense'},
  {id:'market',label:'拍卖与福袋购入',direction:'expense'},
  {id:'auction-fees',label:'送拍成交佣金',direction:'expense'},
  {id:'grading',label:'卡片评级',direction:'expense'},
  {id:'commission',label:'工作室委托',direction:'expense'},
  {id:'restoration',label:'卡片修复',direction:'expense'},
  {id:'staff',label:'员工雇佣与工资',direction:'expense'},
  {id:'rent',label:'店铺房租',direction:'expense'},
  {id:'relocation',label:'店铺搬迁与装修',direction:'expense'},
  {id:'unlock',label:'供货升级与服务开通',direction:'expense'},
  {id:'disguise',label:'卡片伪装',direction:'expense'},
  {id:'rest',label:'店主休息补给',direction:'expense'},
  {id:'dismissal',label:'福袋换店',direction:'expense'},
  {id:'other-expense',label:'其他与未分类支出',direction:'expense'},
] as const
export type StatGroupId = typeof STAT_GROUPS[number]['id']
export type StatGroups = Partial<Record<StatGroupId, number>>
export function ledgerGroup(entry:LedgerEntry):StatGroupId {
  if(entry.kind==='sale'&&entry.text.startsWith('一键出售'))return 'bulk-sales'
  if(entry.kind==='sale'&&(entry.text.startsWith('预约取卡')||entry.text.startsWith('网上委托')))return 'pickups'
  if(entry.kind==='collector-review')return 'collector-reviews'
  if(entry.kind==='bank')return entry.amount>0?'investment-gain':'bank-expenses'
  if(entry.amount>0)return entry.kind==='auction-sale'?'auction-sales':entry.kind==='sale'?'sales':entry.kind==='consignment'?'consignments':entry.kind==='support'||entry.kind==='refund'?'support':'other-income'
  if(entry.kind==='auction-fee')return 'auction-fees'
  if(entry.kind==='purchase')return /盲盒|福袋/.test(entry.text)?'market':'purchases'
  if(entry.kind==='auction')return 'market'
  if(entry.kind==='rest')return /工资|招募|雇佣/.test(entry.text)?'staff':/制假员|伪装/.test(entry.text)?'disguise':'rest'
  if(['grading','restoration','commission','rent','unlock','dismissal','relocation'].includes(entry.kind))return entry.kind as StatGroupId
  return 'other-expense'
}

/** Historical aggregate cashflows are authoritative, even when old ledgers were truncated. */
export function summarizeFinanceDay(day:FinanceDay) {
  const groups:StatGroups={}
  for(const entry of day.entries){const key=ledgerGroup(entry);groups[key]=(groups[key]??0)+Math.abs(entry.amount)}
  let partial=day.partial
  for(const direction of ['income','expense'] as const){
    const keys=STAT_GROUPS.filter(g=>g.direction===direction).map(g=>g.id)
    const known=keys.reduce((sum,key)=>sum+(groups[key]??0),0),total=direction==='income'?day.income:day.expenses
    const unknown=direction==='income'?'other-income':'other-expense'
    if(known>total+.001){for(const key of keys)delete groups[key];groups[unknown]=total;partial=true}
    else if(total-known>.001){groups[unknown]=(groups[unknown]??0)+total-known;partial=true}
  }
  return {income:day.income,expenses:day.expenses,groups,partial}
}

/** Keep daily detail bounded, while preserving lifetime cashflow totals by category. */
export function retainFinanceDays(finance:FinanceState,days:FinanceDay[],limit:number):FinanceState {
  const dropped=days.slice(0,Math.max(0,days.length-limit)),kept=days.slice(-limit)
  if(!dropped.length)return {...finance,days:kept}
  let archive:FinanceArchive=finance.archive??{throughDay:0,days:0,income:0,expenses:0,groups:{},partial:false}
  for(const day of dropped){
    // A previously archived day must never be added twice.
    if(day.day<=archive.throughDay)continue
    const summary=summarizeFinanceDay(day),groups={...archive.groups}
    for(const [key,value] of Object.entries(summary.groups))groups[key]=(groups[key]??0)+value
    archive={throughDay:day.day,days:archive.days+1,income:archive.income+day.income,expenses:archive.expenses+day.expenses,groups,partial:archive.partial||summary.partial||day.day!==archive.throughDay+1}
  }
  return {days:kept,archive}
}

export function validFinanceArchive(a:FinanceArchive,firstDay:number) {
  if(!a||!Number.isSafeInteger(a.throughDay)||a.throughDay<1||a.throughDay>=firstDay||!Number.isSafeInteger(a.days)||a.days<1||a.days>a.throughDay||typeof a.partial!=='boolean'||!a.groups||typeof a.groups!=='object'||Array.isArray(a.groups))return false
  const valid=(n:unknown)=>typeof n==='number'&&Number.isFinite(n)&&n>=0
  if(!valid(a.income)||!valid(a.expenses)||!Object.entries(a.groups).every(([key,n])=>STAT_GROUPS.some(g=>g.id===key)&&valid(n)))return false
  const sum=(direction:'income'|'expense')=>STAT_GROUPS.filter(g=>g.direction===direction).reduce((n,g)=>n+(a.groups[g.id]??0),0)
  return Math.abs(sum('income')-a.income)<.01&&Math.abs(sum('expense')-a.expenses)<.01
}
