import { GEM_MULTIPLIER, perfectGradeFloor } from './agency-pricing'
import { packCondition, generateCondition } from './condition'
import type { AgencyId, Card, OwnedCard } from './types'
import { priceReference, PRICING_REVISION } from './market-prices'

export function cardValue(card: Card) {
  // Round once after applying any series and popularity premiums.
  return Math.max(1, Math.round(priceReference(card).cny))
}

function applyGrade(price: number, grade: number, agency: AgencyId, floor: number) {
  const score = Math.min(10, Math.max(1, grade))
  // 8/160 at grade 1, plus 19/160 per point through grade 9.
  if (score <= 9) return price * (8 + (score - 1) * 19) / 160
  const perfect = Math.max(floor, price * GEM_MULTIPLIER[agency])
  return price + (score - 9) * (perfect - price)
}

export function gradeMultiplier(grade: number, agency: AgencyId = 'CCIC') {
  return applyGrade(1, grade, agency, 0)
}

export function gradedCardValue(card: Card, grade: number, agency: AgencyId = 'CCIC') {
  return Math.max(1, Math.round(applyGrade(cardValue(card), grade, agency, perfectGradeFloor(agency))))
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
