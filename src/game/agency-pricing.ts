import { feeSchedules, perfectGrades } from '../data/balance/history.json'
import grading from '../data/balance/grading-prices.json'
import type { AgencyId } from './types'

// Each limit applies to the completed slab's value before temporary market events.
export const GRADING_TIERS = grading.feeTiers.map(tier => ({...tier, limit: tier.limit ?? Infinity}))
const base = GRADING_TIERS[0]
export const GRADING_FEES: Record<AgencyId,number> = { ...grading.fixedFees, CGC:base.CGC, BGS:base.BGS, PSA:base.PSA }

export function gradingSurcharge(id:AgencyId, value:number) {
  if (id==='CCIC' || id==='PCG') return 0
  const tier = GRADING_TIERS.find(t=>value<=t.limit)!
  return tier[id] - GRADING_FEES[id]
}

export function validGradingSurcharge(id: AgencyId, value: number, due: number) {
  if (due === gradingSurcharge(id, value)) return true
  if (id === 'CCIC' || id === 'PCG') return false
  return feeSchedules.some(schedule => {
    const tier = schedule.find(t => t.limit === null || value <= t.limit)
    return tier && due === tier[id] - schedule[0][id]
  })
}

// [raw price, reference 10 price]. Each agency scales only the value added.
export const GEM_CURVE = grading.gemCurve.map(([raw, price]) => [raw, price] as const)
export const GEM_PREMIUM: Record<AgencyId,number> = grading.gemPremium

// Existing blind pools retain the grade curve from when their prizes were published.
export function perfectGradeValue(raw: number, agency: AgencyId, revision?: string) {
  const rates = revision ? perfectGrades.find(p => p.pricingRevision === revision) ?? grading : grading
  const curve = rates.gemCurve
  let reference = raw * rates.aboveCurveMultiplier
  for (let i=1; i<curve.length; i++) {
    const [right, high] = curve[i]
    if (raw>right) continue
    const [left, low] = curve[i-1]
    reference = low + (raw-left)*(high-low)/(right-left)
    break
  }
  return Math.round(raw + (reference-raw)*rates.gemPremium[agency])
}

export type MailSpeed='slow'|'fast'
export function postalRate(id:AgencyId,speed:MailSpeed='slow'){
  const { slow, fast } = grading.postage
  if (speed === 'fast') return { days: fast.days, fee: Math.ceil(GRADING_FEES[id] * fast.feeMultiplier) }
  return { days: slow.days, fee: GRADING_FEES[id] }
}
