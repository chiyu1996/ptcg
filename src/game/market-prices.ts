import { classifyPullCard, TREASURE_TIERS, type PullTierId } from './pull-rates'
import type { Card } from './types'

// Retain the import path for save compatibility. Prices no longer read market data.
export const PRICING_REVISION = 'collector-series-v4'
export const RARITY_PRICES: Readonly<Record<PullTierId, number>> = {
  common: 1, rare: 3, double: 8, art: 25, super: 80, special: 250, gold: 500,
}

// Calibrated against each series' 200-card opening, including missing print tiers.
// Only collectible pulls carry the premium. Ordinary duplicates keep their price.
const SERIES_PREMIUM: Readonly<Record<string, number>> = {
  S12A: 1.5, S8B: 3, SV2A: 2, S6A: 5, SM11B: 14, SM12A: 35,
}
export function seriesPremium(setId:string) {
  return SERIES_PREMIUM[setId.toUpperCase()] ?? 1
}

interface PopularPokemon { name: string; multiplier: number; aliases: readonly string[] }
export const POPULAR_POKEMON: readonly PopularPokemon[] = [
  { name:'伊布', multiplier:2.5, aliases:['イーブイ','伊布','Eevee'] },
  { name:'水伊布', multiplier:2.5, aliases:['シャワーズ','水伊布','Vaporeon'] },
  { name:'雷伊布', multiplier:2.5, aliases:['サンダース','雷伊布','Jolteon'] },
  { name:'火伊布', multiplier:2.5, aliases:['ブースター','火伊布','Flareon'] },
  { name:'太阳伊布', multiplier:2.5, aliases:['エーフィ','太阳伊布','太陽伊布','Espeon'] },
  { name:'月亮伊布', multiplier:2.5, aliases:['ブラッキー','月亮伊布','Umbreon'] },
  { name:'叶伊布', multiplier:2.5, aliases:['リーフィア','叶伊布','葉伊布','Leafeon'] },
  { name:'冰伊布', multiplier:2.5, aliases:['グレイシア','冰伊布','Glaceon'] },
  { name:'仙子伊布', multiplier:2.5, aliases:['ニンフィア','仙子伊布','Sylveon'] },
  { name:'皮卡丘', multiplier:2.5, aliases:['ピカチュウ','皮卡丘','Pikachu'] },
  { name:'喷火龙', multiplier:3, aliases:['リザードン','喷火龙','噴火龍','Charizard'] },
  { name:'烈空坐', multiplier:3, aliases:['レックウザ','烈空坐','Rayquaza'] },
  { name:'梦幻', multiplier:2.5, aliases:['ミュウ','梦幻','夢幻','Mew'] },
  { name:'超梦', multiplier:2.5, aliases:['ミュウツー','超梦','超夢','Mewtwo'] },
  { name:'耿鬼', multiplier:2.5, aliases:['ゲンガー','耿鬼','Gengar'] },
  { name:'洛奇亚', multiplier:2.5, aliases:['ルギア','洛奇亚','洛奇亞','Lugia'] },
  { name:'快龙', multiplier:2.5, aliases:['カイリュー','快龙','快龍','Dragonite'] },
  { name:'甲贺忍蛙', multiplier:2, aliases:['ゲッコウガ','甲贺忍蛙','甲賀忍蛙','Greninja'] },
  { name:'路卡利欧', multiplier:2, aliases:['ルカリオ','路卡利欧','路卡利歐','Lucario'] },
  { name:'沙奈朵', multiplier:2, aliases:['サーナイト','沙奈朵','Gardevoir'] },
  { name:'卡比兽', multiplier:2, aliases:['カビゴン','卡比兽','卡比獸','Snorlax'] },
]

const normalize = (name: string) => name.normalize('NFKC')
  .replace(/\([^()]*\)/g, '')
  .replace(/\s*[-–—]?\s*\d{1,3}\s*\/\s*\d{1,3}\s*$/, '')
  .replace(/[’‘]/g, "'").replace(/[\s-]/g, '').toLowerCase()
const popularNames = POPULAR_POKEMON.map(pokemon => ({ ...pokemon, aliases:pokemon.aliases.map(normalize) }))
const prefix = /^(?:.*(?:の|的|'s))?(?:(?:mega|m|メガ|超级|超級|radiant|かがやく|光辉|光輝|shining|ひかる|闪耀|閃耀|dark|わるい|light|やさしい|surfing|flying|なみのり|そらをとぶ|冲浪|衝浪|飞翔|飛翔))*$/u
const suffix = /^(?:(?:ex|gx|vmax|vstar|vunion|v|break|lv\.?x|[xyδ◇☆★]))*$/u

export function popularityOf(card: Pick<Card, 'name'>) {
  const parts = card.name.normalize('NFKC').split(/&|\s+and\s+|と/i).map(normalize)
  const matched = popularNames.filter(pokemon => pokemon.aliases.some(alias => parts.some(part => {
    const index = part.lastIndexOf(alias)
    return index >= 0 && prefix.test(part.slice(0,index)) && suffix.test(part.slice(index + alias.length))
  })))
  // A TAG TEAM takes the highest matching bonus, never a product of bonuses.
  return { multiplier:Math.max(1,...matched.map(pokemon => pokemon.multiplier)), pokemon:matched.map(pokemon => pokemon.name) }
}

export interface PriceReference {
  basis: 'rarity'
  cny: number
  tier: PullTierId
  tierBasis: ReturnType<typeof classifyPullCard>['basis']
  basePrice: number
  seriesMultiplier: number
  popularityMultiplier: number
  popularPokemon: string[]
}

export function priceReference(card: Card): PriceReference {
  const classification = classifyPullCard(card), popularity = popularityOf(card)
  const basePrice = RARITY_PRICES[classification.tier]
  const seriesMultiplier=TREASURE_TIERS.includes(classification.tier)?seriesPremium(card.setId):1
  return { basis:'rarity', tier:classification.tier, tierBasis:classification.basis, basePrice, seriesMultiplier,
    cny:basePrice * seriesMultiplier * popularity.multiplier, popularityMultiplier:popularity.multiplier, popularPokemon:popularity.pokemon }
}

export const priceBasisLabel = (card: Card) => {
  const {seriesMultiplier,popularityMultiplier} = priceReference(card)
  const labels = []
  if(seriesMultiplier>1)labels.push(`系列加成 ×${seriesMultiplier}`)
  if(popularityMultiplier>1)labels.push(`人气加成 ×${popularityMultiplier}`)
  return labels.join(' · ') || '稀有度定价'
}
