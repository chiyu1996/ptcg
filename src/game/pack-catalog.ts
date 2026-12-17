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

// Procurement is a game estimate. See pack-price-reference.ts for retail anchors.
export const CURATED_PACKS: readonly CuratedPack[] = [
  { id: 'SV8a', name: '太晶庆典 ex', theme: '伊布家族', highlight: '以太晶伊布家族开启收藏之旅。', cost: 18, retail: 24, unlockCost: 0, size: 10, languages: ['ja'] },
  { id: 'S12a', name: 'VSTAR 宇宙', theme: '艺术典藏', highlight: '特别插画与传说宝可梦的人气高端包。', cost: 22, retail: 30, unlockCost: 800, size: 10, languages: ['ja'] },
  { id: 'S8b', name: 'VMAX 巅峰', theme: '训练家羁绊', highlight: '宝可梦与训练家同框的经典收藏系列。', cost: 28, retail: 38, unlockCost: 1800, size: 10, languages: ['ja'] },
  { id: 'SV2a', name: '宝可梦 151', theme: '初代回忆', highlight: '重温关都初代 151 只宝可梦。', cost: 35, retail: 48, unlockCost: 3600, size: 7, languages: ['ja'] },
  { id: 'S6a', name: '伊布英雄', theme: '人气珍藏', highlight: '围绕伊布进化家族展开的热门老包。', cost: 80, retail: 110, unlockCost: 7500, size: 5, languages: ['ja'] },
  { id: 'SM11b', name: '梦之联盟', theme: '经典插画', highlight: '太阳与月亮时代的训练家插画名作。', cost: 195, retail: 260, unlockCost: 15000, size: 5, languages: ['ja'] },
  { id: 'SM12a', name: 'TAG TEAM GX 全明星', theme: '压轴收藏', highlight: '宝可梦搭档齐聚的高价经典补充包。', cost: 600, retail: 800, unlockCost: 28000, size: 10, languages: ['ja'] },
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
