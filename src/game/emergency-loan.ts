import { recordFinance } from './accounting'
import type { GameState, LedgerEntry } from './types'

export const LENDER_NAME = '顾先生'
export const EMERGENCY_RATE = 30
export const LOAN_DAYS = 7
export type EmergencyLoan = { principal: number; due: number }
export const emergencyOwed = (principal: number) => principal + Math.ceil(principal * EMERGENCY_RATE / 100)

export const isBankrupt = (state: GameState) => state.bankrupt === true
export function dueLoan(state: GameState) {
  const loan = state.emergencyLoans?.[0]
  return loan?.due === state.day ? loan : undefined
}

export function validEmergencyLoans(state: GameState) {
  const loans = state.emergencyLoans
  if (state.bankrupt !== undefined) {
    const due = dueLoan(state)
    if (!isBankrupt(state) || !due || state.cash >= emergencyOwed(due.principal)) return false
  }
  if (loans === undefined) return true
  return Array.isArray(loans) && loans.length <= LOAN_DAYS + 1 && loans.every((loan, index) =>
    loan && Number.isSafeInteger(loan.principal) && loan.principal > 0 && loan.principal <= 1_000_000_000 &&
    Number.isSafeInteger(loan.due) && loan.due > LOAN_DAYS && loan.due <= state.day + LOAN_DAYS &&
    loan.due >= state.day &&
    (!index || loans[index - 1].due < loan.due))
}

export function coverShortfall(state: GameState): GameState {
  if (state.cash >= 0) return state
  const due = state.day + LOAN_DAYS
  const loans = [...state.emergencyLoans ?? []]
  const prior = loans.at(-1)?.due === due ? loans.pop()!.principal : 0
  const deficit = Math.ceil(-state.cash)
  const principal = prior + deficit
  const interest = emergencyOwed(principal) - emergencyOwed(prior) - deficit
  const entry: LedgerEntry = { id: 'emergency-' + state.day + '-' + principal, kind: 'bank', day: state.day,
    amount: -interest, text: `${LENDER_NAME}垫付 ¥${deficit} · 第 ${due} 天还款 · 借款利息` }
  return { ...state, cash: state.cash + deficit, emergencyLoans: [...loans, {principal, due}],
    finance: recordFinance(state, [entry]), ledger: [entry, ...state.ledger].slice(0, 100) }
}

export function collectEmergencyLoan(state: GameState): GameState {
  const loan = dueLoan(state)
  if (!loan) return state
  const payment = emergencyOwed(loan.principal)
  if (state.cash < payment) return {...state, bankrupt:true}
  const entry: LedgerEntry = { id: 'repaid-' + state.day, kind: 'bank', day: state.day,
    amount: 0, text: `已向${LENDER_NAME}归还应急借款本息 ¥${payment}` }
  return { ...state, cash: state.cash - payment, emergencyLoans: state.emergencyLoans?.slice(1),
    ledger: [entry, ...state.ledger].slice(0, 100) }
}
