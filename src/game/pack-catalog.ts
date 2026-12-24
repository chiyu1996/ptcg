import { supply } from '../data/balance/history.json'
import packs from '../data/balance/packs.json'
import type { CatalogSet, GameState, Language, PackProgression, Product } from './types'

export interface CuratedPack {
  id: string
  name: string
  theme: string
  highlight: string
  cost: number
  retail: number
  unlockCost: number
  size: number
  languages: readonly Language[]
}

// Procurement is a game estimate; retail amounts are part of the curated pack catalog.
export const CURATED_PACKS: readonly CuratedPack[] = packs.catalog.map(pack => ({
  ...pack, languages: ['ja'] as const,
}))

// Prices on paid orders and same-day peer offers must match a published catalog.
interface SupplyTerms {
  costs: Record<string, number>
  peer: Pick<typeof packs.peer, 'firstDay' | 'maxBoxes' | 'minPricePercent' | 'maxPricePercent'>
}
export const supplyTerms: readonly SupplyTerms[] = [
  { costs: Object.fromEntries(CURATED_PACKS.map(pack=>[pack.id, pack.cost])), peer: packs.peer },
  ...supply,
]

export const curatedPack = (id?: string) => CURATED_PACKS.find(p => p.id.toUpperCase() === id?.toUpperCase())
export const packIndex = (id: string) => CURATED_PACKS.findIndex(p => p.id.toUpperCase() === id.toUpperCase())
export const packLanguage = (pack: CuratedPack, preferred: Language): Language => pack.languages.includes(preferred) ? preferred : pack.languages[0]
export const curatedSet = (pack: CuratedPack, language: Language): CatalogSet => ({ id: pack.id, name: pack.name, language, cardCount: 0, source: 'curated' })

export function packProgressionOf(state: GameState): PackProgression {
  // Existing Japanese stock keeps its opening license; removed-language assets stay sellable.
  return state.packProgression ?? { unlocked: 1, legacyStock: Object.values(state.stock).filter(p => p.kind === 'pack').map(p => p.id) }
}

export function packUnlocked(state: GameState, id: string) {
  const index = packIndex(id)
  return index >= 0 && index < packProgressionOf(state).unlocked
}

export function canBuyPack(state: GameState, product: Product) {
  const pack = curatedPack(product.setId)
  return !!pack && product.kind === 'pack' && !!product.language && pack.languages.includes(product.language)
    && product.id === `pack:${product.language}:${pack.id}` && packUnlocked(state, pack.id)
}

export function canOpenPack(state: GameState, product: Product) {
  return product.language === 'ja' && (canBuyPack(state, product) || !!packProgressionOf(state).legacyStock?.includes(product.id))
}

export function validPackProgression(value: unknown): value is PackProgression {
  if (!value || typeof value !== 'object') return false
  const p = value as PackProgression
  return Number.isInteger(p.unlocked) && p.unlocked >= 1 && p.unlocked <= CURATED_PACKS.length
    && (p.legacyStock === undefined || Array.isArray(p.legacyStock) && p.legacyStock.length <= 1000
      && new Set(p.legacyStock).size === p.legacyStock.length && p.legacyStock.every(id => typeof id === 'string' && /^pack:(ja|zh-tw):[A-Za-z0-9_.-]+$/.test(id)))
}
