import pricing from '../data/balance/pricing.json'
import grading from '../data/balance/grading-prices.json'
import { perfectGradeValue } from './agency-pricing'
import { packCondition, generateCondition } from './condition'
import type { AgencyId, Card, OwnedCard } from './types'
import { priceReference, PRICING_REVISION } from './market-prices'

export function cardValue(card: Card) {
  // Round once after applying any series and popularity premiums.
  return Math.max(pricing.minimumPrice, Math.round(priceReference(card).cny))
}

// Grade 9 is the raw price. Preserve integer weights until the final division.
const { onePointWeight, stepWeight, rawPerfectMultiplier } = grading.condition
const rawWeight = onePointWeight + 8 * stepWeight
function conditionValue(raw:number, grade:number) {
  return raw * (onePointWeight + (Math.max(1,grade) - 1) * stepWeight) / rawWeight
}

// Preserve the raw-card buyer's existing premium at 10, independent of certification.
export function gradeMultiplier(grade: number) {
  return grade<=9 ? conditionValue(1,grade) : 1 + (Math.min(10,grade) - 9) * (rawPerfectMultiplier - 1)
}

export function gradedCardValue(card: Card, grade: number, agency: AgencyId = 'CCIC') {
  const raw = cardValue(card)
  if (grade<=9) return Math.max(pricing.minimumPrice, Math.round(conditionValue(raw,grade)))
  const perfect = perfectGradeValue(raw,agency)
  return Math.round(raw + Math.min(1,grade-9) * (perfect-raw))
}
export function revalueCard(card: OwnedCard): OwnedCard {
  if (card.pricingRevision === PRICING_REVISION) return card
  return { ...card, value: card.grade ? gradedCardValue(card, card.grade, card.gradingAgency) : cardValue(card), pricingRevision: PRICING_REVISION }
}

export function ownCard(card: Card, uid: string, day: number): OwnedCard {
  return { ...card, uid, acquiredDay: day, value: cardValue(card), pricingRevision: PRICING_REVISION, condition: generateCondition(uid) }
}

export function ownPackCard(card: Card, uid: string, day: number): OwnedCard {
  const copy = ownCard(card, uid, day)
  return { ...copy, condition:packCondition(uid,copy.condition!), authenticity: { counterfeit: false, quality: 1, assessment: 'genuine' } }
}
