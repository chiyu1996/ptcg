import type { FinanceDay, FinanceState, GameState, LedgerEntry } from './types'
import { retainFinanceDays, validFinanceArchive } from './statistics-ledger'

export const FINANCE_DAYS = 365
export const DAILY_ENTRIES = 5000
export const emptyFinanceDay = (day: number): FinanceDay => ({ day, income: 0, expenses: 0, entries: [], partial: false })

// Legacy reports know cashflows, but cannot establish yesterday's inventory value.
export function initialFinance(state: GameState): FinanceState {
  const grouped = (day: number) => state.ledger.filter(e => e.day === day && e.amount !== 0)
  const past: FinanceDay[] = state.history.filter(h => h.day < state.day).map(h => ({
    day: h.day, income: h.revenue, expenses: Number.isFinite(h.expenses) ? h.expenses : 0,
    entries: grouped(h.day).reverse(), partial: true,
  }))
  const entries = grouped(state.day).reverse()
  const income = Math.max(entries.reduce((n,e) => n + Math.max(0,e.amount),0), (state.customerVisits ?? []).reduce((n,v) => n + v.amount,0))
  const expenses = entries.reduce((n,e) => n - Math.min(0,e.amount),0)
  return { days: [...past, { day:state.day, income, expenses, entries, partial:state.ledger.length >= 100 }].slice(-FINANCE_DAYS) }
}

export function recordFinance(state: GameState, incoming: LedgerEntry[]): FinanceState {
  const finance = state.finance ?? initialFinance(state)
  const today = finance.days.find(d => d.day === state.day) ?? emptyFinanceDay(state.day)
  const ids = new Set(today.entries.map(e => e.id))
  const fresh = incoming.filter(e => e.amount !== 0 && !ids.has(e.id))
  const entries = [...today.entries, ...fresh]
  const day: FinanceDay = { ...today, entries:entries.slice(-DAILY_ENTRIES), partial:today.partial || entries.length > DAILY_ENTRIES,
    income:today.income + fresh.reduce((n,e) => n + Math.max(0,e.amount),0),
    expenses:today.expenses - fresh.reduce((n,e) => n + Math.min(0,e.amount),0) }
  return retainFinanceDays(finance,[...finance.days.filter(d => d.day !== state.day), day].sort((a,b) => a.day-b.day),FINANCE_DAYS)
}

export function validFinance(value: unknown, day: number): value is FinanceState {
  if (!value || typeof value !== 'object' || !('days' in value) || !Array.isArray(value.days) || !value.days.length || value.days.length > FINANCE_DAYS) return false
  const nonNegative = (n:unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0
  if('archive' in value&&value.archive!==undefined&&!validFinanceArchive(value.archive as FinanceState['archive'] & {},value.days[0]?.day))return false
  let last = 0
  return value.days.every((d:FinanceDay) => {
    if (!d || !Number.isSafeInteger(d.day) || d.day <= last || d.day > day) return false
    last = d.day
    return nonNegative(d.income) && nonNegative(d.expenses) && (d.cash === undefined || nonNegative(d.cash)) && (d.assets === undefined || Number.isFinite(d.assets)) && typeof d.partial === 'boolean' && Array.isArray(d.entries) && d.entries.length <= DAILY_ENTRIES && new Set(d.entries.map(e=>e?.id)).size === d.entries.length && d.entries.every(e => e && typeof e.id === 'string' && e.day === d.day && typeof e.text === 'string' && Number.isFinite(e.amount) && e.amount !== 0 && ['sale','purchase','grading','open','restoration','commission','auction','auction-sale','auction-fee','consignment','collector-review','refund','rest','incident','unlock','support','dismissal','rent','relocation','bank'].includes(e.kind))
  })
}
