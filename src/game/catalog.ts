import { fallback } from '../data/balance/packs.json'
import type { CatalogSet, Product } from './types'
import { curatedPack, CURATED_PACKS } from './pack-catalog'

export const STARTER_SET: CatalogSet = {
  id: CURATED_PACKS[0].id, name: CURATED_PACKS[0].name, language: 'ja', cardCount: 237,
  releaseDate: '2024-12-06', source: 'TCGdex',
}

export function packProduct(set: CatalogSet): Product {
  const curated = curatedPack(set.id)
  const premium = /a$/i.test(set.id) && /SV[48]a|S[48][ab]|VSTAR|Vmax|慶典|庆典|フェス|ハイクラス/i.test(set.id + set.name)
  const prices = curated ?? (premium ? fallback.premium : fallback.regular)
  return {
    id: `pack:${set.language}:${curated?.id ?? set.id}`, name: curated?.name ?? set.name,
    kind: 'pack', cost: prices.cost, basePrice: prices.retail,
    language: set.language, setId: curated?.id ?? set.id, image: set.image,
  }
}

export function packSize(setId: string) {
  return curatedPack(setId)?.size ?? (/^(SV4a)$/i.test(setId) ? 10 : 5)
}

export const LANGUAGE_LABELS = { ja: '日文', 'zh-tw': '繁体中文' }
export const money = (value: number) => `¥${Math.round(value).toLocaleString('zh-CN')}`
export const cardKey = (card: { id: string; language: string }) => `${card.language}:${card.id}`
