import { estimatedAgencyGrade, marketValue } from './business'
import { cardValue, gradedCardValue } from './valuation'
import type { GameState, Listing, OwnedCard } from './types'
import { consignmentBasePrice } from './consignment'

export const MAX_COUNTER_QUOTE = 1_000_000
const wholePrice = (price: number) => Math.max(1, Math.min(MAX_COUNTER_QUOTE, Math.round(Number.isFinite(price) ? price : 1)))

export function adjustCounterQuote(current: number, percent: 10 | -10) {
  return wholePrice(wholePrice(current) * (1 + percent / 100))
}

export function recommendedCardQuote(card: OwnedCard, state: GameState) {
  let value = cardValue(card)
  if (card.grade) value = gradedCardValue(card, card.grade, card.gradingAgency)
  else if (card.inspectedDefectIds?.length) {
    // The slab premium belongs to an official grade. A visual inspection can
    // discount a raw card using only the wear the player has already found.
    value = gradedCardValue(card, Math.min(9, estimatedAgencyGrade(card)))
  }
  return wholePrice(marketValue({ ...card, value, authenticity: undefined }, state))
}

export function recommendedSaleQuote(listing: Listing, state: GameState) {
  const card = listing.card
  if (!card) return { price: wholePrice(listing.basePrice), basis: '卡包参考零售价' }
  const price = Math.max(listing.consignment?consignmentBasePrice(listing):1,recommendedCardQuote(card,state))
  const basis = card.grade ? `${card.gradingAgency ?? 'CCIC'} ${card.grade} 分 · 当前行情` : card.inspectedDefectIds?.length?'已检品相 · 当前行情':'未评级流通价 · 当前行情'
  return { price, basis:listing.consignment?`${basis} · 不低于寄售基准`:basis }
}
