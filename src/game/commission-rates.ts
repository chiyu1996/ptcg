import { conditionOf } from './condition'
import { scoreAtAgency } from './grading-instrument'
import { RAW_CARD_AGENCY } from './scoring'
import type { AgencyId, CommissionKind, CommissionTier, OwnedCard } from './types'
import { cardValue, gradedCardValue } from './valuation'

export const COMMISSION_RATES = {
  normal: {
    label:'普通', capacity:5, days:1, repairBase:100, repairPercent:0,
    improve:50, unchanged:25, damage:25, repairDetection:1,
    crackFee:30, crackDamage:15, crackDays:0,
    forgeBase:200, forgePercent:0, forgeDetection:1,
  },
  pro: {
    label:'专业', capacity:3, days:3, repairBase:200, repairPercent:3,
    improve:75, unchanged:20, damage:5, repairDetection:0.5,
    crackFee:100, crackDamage:5, crackDays:0,
    forgeBase:500, forgePercent:5, forgeDetection:0.5,
  },
  master: {
    label:'大师', capacity:2, days:7, repairBase:500, repairPercent:10,
    improve:90, unchanged:10, damage:0, repairDetection:0.1,
    crackFee:300, crackDamage:0, crackDays:1,
    forgeBase:1000, forgePercent:15, forgeDetection:0.15,
  },
} as const

/** 虚假评级卡砖统一做成最高分标签，避免把评分变成无意义的选项。 */
export const FAKE_SLAB_GRADE = 10 as const

export const commissionCapacity = (kind:CommissionKind, tier:CommissionTier) =>
  COMMISSION_RATES[tier].capacity * (kind==='crack' ? 2 : 1)

export const commissionDays = (kind:CommissionKind, tier:CommissionTier) =>
  kind==='crack' ? COMMISSION_RATES[tier].crackDays : COMMISSION_RATES[tier].days

export function commissionFee(base:number, kind:CommissionKind, tier:CommissionTier) {
  const rate=COMMISSION_RATES[tier]
  if(kind==='crack')return rate.crackFee
  if(kind==='fakeSlab'||kind==='disguise')return rate.forgeBase+Math.round(base*rate.forgePercent/100)
  return rate.repairBase+Math.round(base*rate.repairPercent/100)+(kind==='crackRepair'?rate.crackFee:0)
}

export function commissionTargetPrice(card:OwnedCard,kind:CommissionKind,agency:AgencyId='PSA',_grade=10) {
  return kind==='fakeSlab'?gradedCardValue(card,FAKE_SLAB_GRADE,agency):cardValue(card)
}

/** No slab premium. A buyer taking a cracked card in bulk sees the full condition. */
export function crackedValue(card:OwnedCard) {
  if(!card.cracked||card.grade!==undefined)return card.value
  const score=scoreAtAgency(conditionOf(card),RAW_CARD_AGENCY)
  return gradedCardValue(card,Math.min(9,score))
}

export const forgeDetectionMultiplier = (card:OwnedCard) =>
  COMMISSION_RATES[card.forgeTier??'normal'].forgeDetection
