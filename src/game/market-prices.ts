import pricing from '../data/balance/pricing.json'
import { classifyPullCard, type PullTierId } from './pull-rates'
import { printSubject, subjectFactors, type SubjectCard } from './card-subject'
import type { Card } from './types'

// Retain the import path for save compatibility. Prices no longer read market data.
export const PRICING_REVISION = pricing.pricingRevision
export const RARITY_PRICES: Readonly<Record<PullTierId, number>> = pricing.rarityPrices

// Use the complete playable catalog for calibration, never a draw or inventory subset.
const seriesBases: Record<string, Partial<Record<PullTierId, number>>> = pricing.seriesBasePrices
export function rarityBasePrice(setId: string, tier: PullTierId) {
  return seriesBases[setId.toUpperCase()]?.[tier] ?? RARITY_PRICES[tier]
}

// All tiers share the series premium. Grading starts from this same raw price.
const SERIES_PREMIUM: Readonly<Record<string, number>> = pricing.seriesPremium
export function seriesPremium(setId:string) {
  return SERIES_PREMIUM[setId.toUpperCase()] ?? 1
}

interface PopularPokemon { name: string; multiplier: number; aliases: readonly string[] }
export const POPULAR_POKEMON: readonly PopularPokemon[] = pricing.popularPokemon

const normalize = (name: string) => name.normalize('NFKC')
  .replace(/\([^()]*\)/g, '')
  .replace(/\s*[-–—]?\s*\d{1,3}\s*\/\s*\d{1,3}\s*$/, '')
  .replace(/[’‘]/g, "'").replace(/[\s-]/g, '').toLowerCase()
const popularNames = POPULAR_POKEMON.map(pokemon => ({ ...pokemon, aliases:pokemon.aliases.map(normalize) }))
const prefix = /^(?:.*(?:の|的|'s))?(?:(?:mega|m|メガ|超级|超級|radiant|かがやく|光辉|光輝|shining|ひかる|闪耀|閃耀|dark|わるい|light|やさしい|surfing|flying|なみのり|そらをとぶ|冲浪|衝浪|飞翔|飛翔))*$/u
const suffix = /^(?:(?:ex|gx|vmax|vstar|vunion|v|break|lv\.?x|[xyδ◇☆★]))*$/u

function subjectsOf(card: SubjectCard) {
  const print = printSubject(card)
  const parts = card.name.normalize('NFKC').replace(/\([^()]*\)/g,'')
    .split(/[&+与與]|(?<=[ァ-ヿー])と(?=[ァ-ヿ])|\s+and\s+/i).map(normalize).filter(Boolean)
  const matched = popularNames.filter(pokemon => pokemon.name === print.star || pokemon.aliases.some(alias => parts.some(part => {
    const index = part.lastIndexOf(alias)
    return index >= 0 && prefix.test(part.slice(0,index)) && suffix.test(part.slice(index + alias.length))
  })))
  // Each species contributes once. Keep the strongest premium in full and
  // add a share of the excess over 1 for each other star, independent of order.
  const best = Math.max(1,...matched.map(pokemon => pokemon.multiplier))
  const totalPremium = matched.reduce((sum,pokemon) => sum + pokemon.multiplier - 1, 0)
  const multiplier = best + (totalPremium - (best - 1)) * pricing.additionalStarPremiumShare
  return { print, parts, popularity:{ multiplier, pokemon:matched.map(pokemon => pokemon.name) } }
}

export function popularityOf(card: SubjectCard) {
  return subjectsOf(card).popularity
}

export interface PriceReference {
  basis: 'rarity'
  cny: number
  tier: PullTierId
  tierBasis: ReturnType<typeof classifyPullCard>['basis']
  basePrice: number
  seriesMultiplier: number
  subjectFactors: ReturnType<typeof subjectFactors>
  popularityMultiplier: number
  popularPokemon: string[]
}

export function priceReference(card: Card): PriceReference {
  const classification = classifyPullCard(card)
  const { print, parts, popularity } = subjectsOf(card)
  const factors = subjectFactors(card, print, parts, popularity.pokemon)
  const basePrice = rarityBasePrice(card.setId, classification.tier)
  const seriesMultiplier = seriesPremium(card.setId)
  const cny = factors.reduce((price, factor) => price * factor.multiplier, basePrice * seriesMultiplier * popularity.multiplier)
  return { basis:'rarity', tier:classification.tier, tierBasis:classification.basis, basePrice, seriesMultiplier,
    cny, subjectFactors:factors, popularityMultiplier:popularity.multiplier, popularPokemon:popularity.pokemon }
}

export const priceBasisLabel = (card: Card) => {
  const {seriesMultiplier,subjectFactors,popularityMultiplier} = priceReference(card)
  const labels = []
  if(seriesMultiplier>1)labels.push(`系列加成 ×${seriesMultiplier}`)
  for(const factor of subjectFactors)labels.push(`${factor.label} ×${factor.multiplier}`)
  if(popularityMultiplier>1)labels.push(`人气加成 ×${popularityMultiplier}`)
  return labels.join(' · ') || '稀有度定价'
}
