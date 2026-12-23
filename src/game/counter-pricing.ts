import { displayedCard, displayGrade } from './authenticity'
import { estimatedAgencyGrade, marketAdjustment } from './business'
import { cardValue, gradedCardValue } from './valuation'
import type { GameState, Listing, OwnedCard } from './types'
import { PRICING_REVISION } from './market-prices'
import { consignmentBasePrice } from './consignment'

export const MAX_COUNTER_QUOTE = 1_000_000
const wholePrice = (price: number) => Math.max(1, Math.min(MAX_COUNTER_QUOTE, Math.round(Number.isFinite(price) ? price : 1)))

export function adjustCounterQuote(current: number, percent: 10 | -10) {
  return wholePrice(wholePrice(current) * (1 + percent / 100))
}

// An empty record means the owner checked both faces and saw no damage.
export function hasCardEstimate(card: OwnedCard) {
  return displayGrade(card) !== undefined || card.inspectedDefectIds !== undefined
}

function rawValueAtScore(card: OwnedCard, score: number) {
  // Only an official grade earns the slab premium.
  return gradedCardValue(card, Math.min(9, score))
}

export function rawCardQuoteAtScore(card: OwnedCard, state: GameState, score: number) {
  return wholePrice(marketAdjustment(card,state,rawValueAtScore(card,score)).price)
}

/** Maximum raw-card quote when an unchecked copy proves to be a clean 10. */
export function perfectConditionQuote(card: OwnedCard, state: GameState) {
  return rawCardQuoteAtScore(displayedCard(card),state,10)
}

/** An unchecked card still needs a market reference for its default shelf ticket. */
export function cardQuoteDetails(card: OwnedCard, state: GameState) {
  card = displayedCard(card)
  let value = card.grade ? gradedCardValue(card, card.grade, card.gradingAgency) : cardValue(card)
  if (!card.grade && card.inspectedDefectIds?.length) {
    value = rawValueAtScore(card, estimatedAgencyGrade(card))
  }
  const quote = marketAdjustment(card,state,value)
  return { ...quote, price: wholePrice(quote.price) }
}

export function recommendedCardQuote(card: OwnedCard, state: GameState) {
  return cardQuoteDetails(card,state).price
}

/** Keep the buyer's base value separate from the market-adjusted price on the shelf. */
export function priceGradedListing(listing: Listing, state: GameState, reserved = false): Listing {
  const card = listing.card
  if (!card || !(card.grade || card.fakeSlab) || listing.consignment) return listing
  // Infer legacy intent before replacing the historical reference. Never guess from a discount.
  const priceMode = listing.priceMode ?? (listing.price === listing.basePrice ? 'auto' : 'manual')
  const value = card.grade ? gradedCardValue(card, card.grade, card.gradingAgency) : cardValue(card)
  const basePrice = recommendedCardQuote(card, state)
  const price = priceMode === 'auto' && !reserved ? basePrice : listing.price
  const updated = card.value === value && card.pricingRevision === PRICING_REVISION
    ? card : { ...card, value, pricingRevision: PRICING_REVISION }
  if (updated === card && priceMode === listing.priceMode && price === listing.price && basePrice === listing.basePrice) return listing
  return { ...listing, card: updated, priceMode, basePrice, price }
}

export function recommendedSaleQuote(listing: Listing, state: GameState) {
  const card = listing.card
  if (!card) return { price: wholePrice(listing.basePrice), basis: '卡包参考零售价' }
  const price = Math.max(listing.consignment?consignmentBasePrice(listing):1,recommendedCardQuote(card,state))
  const shown=displayedCard(card)
  const basis = shown.grade ? `${shown.gradingAgency ?? 'CCIC'} ${shown.grade} 分 · 当前行情` : hasCardEstimate(card)?'已检品相 · 当前行情':'未评级流通价 · 当前行情'
  return { price, basis:listing.consignment?`${basis} · 不低于寄售基准`:basis }
}
