import { marketValue } from './business'
import { emergencyOwed } from './emergency-loan'
import { onOrder } from './supply'
import { emptyFinanceDay, FINANCE_DAYS, initialFinance } from './accounting'
import type { GameState, OwnedCard, PricePoint } from './types'
import { retainFinanceDays } from './statistics-ledger'

export const PRICE_DAYS = 180

export function ownedAssetCards(state: GameState) {
  const owned = [...state.cards, ...state.listings.flatMap(l => l.card && !l.consignment ? [l.card] : []), ...state.gradingJobs.map(j=>j.card)]
  owned.push(...(state.commissions?.jobs.map(job=>job.card)??[]))
  owned.push(...(state.weeklyAuction?.lots.filter(l=>l.status==='queued'||l.status==='active').map(l=>l.card)??[]))
  owned.push(...(state.collectorBoard?.pending.map(payment=>payment.card)??[]))
  if(state.pickup) owned.push(state.pickup.card)
  return owned
}

export function assetBreakdown(state: GameState) {
  const products = Object.values(state.stock).reduce((n,p) => n + p.quantity * p.basePrice,onOrder(state))
    + state.listings.filter(l => l.kind === 'product').reduce((n,l) => n + l.quantity * (state.stock[l.productId!]?.basePrice ?? l.basePrice),0)
  // A held slab only contributes its net realizable value until its fee is paid.
  const unpaid = state.gradingJobs.reduce((sum,job)=>sum+(job.balanceDue??0),0)
  const cards = ownedAssetCards(state).reduce((n,c) => n + marketValue(c,state),0) - unpaid
  const loan=state.emergencyLoans?.reduce((sum, note)=>sum+emergencyOwed(note.principal),0)??0
  const rent=state.resident?.debt??0
  const collectorDebt=state.collectorBoard?.debt??0
  return { cash:state.cash, products, cards, loan, rent, collectorDebt, total:state.cash + products + cards - loan - rent - collectorDebt }
}

export function getFinanceDays(state: GameState) { return (state.finance ?? initialFinance(state)).days }

export function cardPriceSeries(card: OwnedCard, state: GameState): PricePoint[] {
  return [...(card.priceHistory ?? []).filter(p=>p.day < state.day), {day:state.day, value:marketValue(card,state)}].slice(-PRICE_DAYS)
}

export function syncFinance(state: GameState): GameState {
  const finance = state.finance ?? initialFinance(state)
  const today = finance.days.find(d=>d.day === state.day) ?? emptyFinanceDay(state.day)
  const day = {...today, cash:state.cash, assets:assetBreakdown(state).total}
  const stamp = (card: OwnedCard): OwnedCard => {
    const prices = cardPriceSeries(card,state), last = card.priceHistory?.at(-1)
    return last?.day === state.day && last.value === prices.at(-1)!.value ? card : {...card, priceHistory:prices}
  }
  return {...state, finance:retainFinanceDays(finance,[...finance.days.filter(d=>d.day !== state.day),day].sort((a,b)=>a.day-b.day),FINANCE_DAYS),
    cards:state.cards.map(stamp), listings:state.listings.map(l=>l.card && !l.consignment ? {...l,card:stamp(l.card)} : l),
    ...(state.commissions?{commissions:{...state.commissions,jobs:state.commissions.jobs.map(job=>({...job,card:stamp(job.card)}))}}:{}),
    gradingJobs:state.gradingJobs.map(j=>({...j,card:stamp(j.card)})),
    ...(state.collectorBoard?{collectorBoard:{...state.collectorBoard,pending:state.collectorBoard.pending.map(payment=>({...payment,card:stamp(payment.card)}))}}:{}),
    ...(state.pickup?{pickup:{...state.pickup,card:stamp(state.pickup.card)}}:{}),
    ...(state.weeklyAuction?{weeklyAuction:{...state.weeklyAuction,lots:state.weeklyAuction.lots.map(l=>l.status==='queued'||l.status==='active'?{...l,card:stamp(l.card)}:l)}}:{})}
}

export function validPriceHistory(value: unknown): value is PricePoint[] {
  if (!Array.isArray(value) || !value.length || value.length > PRICE_DAYS) return false
  let last=0
  return value.every(p=>{
    if (!p || !Number.isSafeInteger(p.day) || p.day <= last || !Number.isFinite(p.value) || p.value < 0) return false
    last=p.day
    return true
  })
}
