import trading from '../data/balance/trading.json'

// Keep the existing low-reputation penalty. Above neutral, the bonus starts
// at half the old rate and tapers off for both traffic and offers.
export function customerReputationEffect(reputation: number) {
  const delta = reputation - trading.buyer.neutralReputation
  return delta <= 0 ? delta : delta / (2 + delta / 100)
}

export function buyerWallet(seed: number, tier: number, basketValue: number) {
  const rule = trading.buyerWallet
  const floor = rule.base + tier ** 2 * (rule.perTierSquared + seed % rule.tierVariation)
  const estimate = basketValue * (rule.basketBase + (seed % rule.basketVariationPercent) / 100) * rule.multiplier
  return Math.min(1_000_000, Math.round(Math.max(floor, estimate) * (1 + tier * rule.tierBonus)))
}

export function sellerWallet(seed: number, tier: number) {
  const rule = trading.sellerWallet
  return Math.round((rule.base + seed % rule.variation) * rule.multiplier * (1 + tier * rule.tierBonus))
}

export function chatRapport(level: number) {
  const rule = trading.negotiation
  return Math.min(rule.rapportLimit, rule.rapportBase + level * rule.rapportPerLevel)
}

export function concessionRate(excessive: boolean, greed: number) {
  const rule = trading.negotiation
  if (excessive) return rule.excessiveStep
  return greed >= rule.greedThreshold ? rule.greedyStep : rule.normalStep
}

export function directSaleChance(ratio: number, level: number) {
  const rule = trading.directSale
  const chance = rule.base - (ratio - 1) * rule.priceSensitivity + (level - 1) * rule.perLevel
  return Math.max(rule.min, Math.min(rule.max, chance))
}
