import japanesePrints from '../data/japanese-print-rarities.json'
import type { Card } from './types'

// Per-slot game weights, shared by the probability display and the actual draw.
// These are deliberately separate from source rarity metadata and real-world pull rates.
export const PULL_TIERS = [
  { id: 'common', label: '普通', codes: 'C / U', weight: 6500 },
  { id: 'rare', label: '稀有', codes: 'R / K', weight: 2000 },
  { id: 'double', label: '双稀有', codes: 'RR / RRR', weight: 1000 },
  { id: 'art', label: '插画 / 闪卡', codes: 'AR / CHR / S', weight: 300 },
  { id: 'super', label: '高稀有', codes: 'SR / SSR / CSR', weight: 130 },
  { id: 'special', label: '特别珍藏', codes: 'SAR / HR', weight: 60 },
  { id: 'gold', label: '金卡', codes: 'UR / MUR', weight: 10 },
] as const

export type PullTierId = typeof PULL_TIERS[number]['id']
type PullBasis = 'rarity' | 'series' | 'name' | 'unknown'

export const TREASURE_PACK_CHANCE = .005
export const TREASURE_TIERS: readonly PullTierId[] = ['art', 'super', 'special', 'gold']

const PRINT_RARITIES: Readonly<Record<string,string>>=japanesePrints
function catalogRarity(card:Card){
  const raw=card.rarity?.trim()
  if(raw && !/^(none|unknown|n\/a|null)$/i.test(raw))return raw
  return card.language==='ja' ? PRINT_RARITIES[card.id.toUpperCase()] : undefined
}

const RARITY_ALIASES: Record<PullTierId, readonly string[]> = {
  common: ['C', 'U', 'COMMON', 'UNCOMMON', 'NORMAL', '普通', 'コモン', 'アンコモン'],
  rare: ['R', 'K', 'PR', 'A', 'RARE', 'RAREHOLO', 'HOLORARE', 'RADIANTRARE', 'AMAZINGRARE', '稀有'],
  double: ['RR', 'RRR', 'DOUBLERARE', 'TRIPLERARE', 'RAREHOLOEX', 'RAREHOLOGX', 'RAREHOLOV', 'RAREHOLOVMAX', 'RAREHOLOVSTAR'],
  art: ['AR', 'CHR', 'S', 'ACE', 'ILLUSTRATIONRARE', 'ARTRARE', 'CHARACTERRARE', 'SHINYRARE', 'RARESHINY', 'ACESPECRARE'],
  super: ['SR', 'SSR', 'CSR', 'SUPERRARE', 'ULTRARARE', 'RAREULTRA', 'SECRETRARE', 'RARESECRET', 'SHINYULTRARARE', 'RARESHINYGX', 'CHARACTERSUPERRARE'],
  special: ['SAR', 'HR', 'SPECIALILLUSTRATIONRARE', 'SPECIALARTRARE', 'HYPERRARE', 'RAINBOWRARE', 'RARERAINBOW'],
  gold: ['UR', 'MUR', 'GOLDRARE', 'GOLDSECRETRARE'],
}

// Incomplete catalogs use these game groupings for known printed-number ranges.
// A grouping is not written back as an asserted official rarity.
const SERIES_TIERS: Record<string, readonly (readonly [number, number, PullTierId])[]> = {
  SV8A: [[188, 199, 'super'], [200, 232, 'special'], [233, 237, 'gold']],
  S12A: [[173, 209, 'art'], [210, 244, 'special'], [245, 258, 'super'], [259, 262, 'gold']],
  S8B: [[185, 212, 'art'], [213, 277, 'super'], [278, 285, 'gold']],
  SV2A: [[166, 183, 'art'], [184, 199, 'super'], [200, 207, 'special'], [208, 210, 'gold']],
  S6A: [[70, 100, 'super']],
  SM11B: [[50, 61, 'art'], [62, 68, 'super'], [69, 72, 'special'], [73, 75, 'gold']],
  SM12A: [[174, 210, 'super'], [211, 219, 'special'], [220, 226, 'gold']],
}

export function classifyPullCard(card: Card, catalog: 'current' | 'pre-index' = 'current'): { tier: PullTierId; basis: PullBasis } {
  const source = catalog === 'pre-index' ? card.rarity : catalogRarity(card)
  const rarity = (source ?? '').normalize('NFKC').toUpperCase().replace(/[\s_-]+/g, '')
  const known = PULL_TIERS.find(t => RARITY_ALIASES[t.id].includes(rarity))
  if (known) return { tier: known.id, basis: 'rarity' }

  // Five-digit website identifiers are not printed collector numbers.
  const printed = card.number?.match(/^(\d{1,3})(?:\s*\/\s*\d{1,3})?$/)?.[1]
    ?? (/^\d{1,3}$/.test(card.localId) ? card.localId : undefined)
  const range = printed === undefined ? undefined : SERIES_TIERS[card.setId.toUpperCase()]?.find(([lo, hi]) => Number(printed) >= lo && Number(printed) <= hi)
  if (range) return { tier: range[2], basis: 'series' }

  const name = card.name.normalize('NFKC').replace(/\s/g, '')
  if (/(?:ex|GX|V(?:MAX|STAR|-UNION)?)$/i.test(name)) return { tier: 'double', basis: 'name' }
  if (/^(?:かがやく|Radiant|光輝|光辉)/i.test(name)) return { tier: 'rare', basis: 'name' }
  return { tier: 'common', basis: 'unknown' }
}

const PRINT_CODES = new Set('C U R K RR RRR AR CHR S SR SSR CSR SAR HR UR MUR ACE A PR TR'.split(' '))
const SOURCE_CODES: Record<string,string> = {
  COMMON:'C',UNCOMMON:'U',RARE:'R',HOLORARE:'R',RADIANTRARE:'K',AMAZINGRARE:'A',DOUBLERARE:'RR',TRIPLERARE:'RRR',
  ARTRARE:'AR',ILLUSTRATIONRARE:'AR',CHARACTERRARE:'CHR',SHINYRARE:'S',SUPERRARE:'SR',CHARACTERSUPERRARE:'CSR',
  SHINYULTRARARE:'SSR',SPECIALILLUSTRATIONRARE:'SAR',SPECIALARTRARE:'SAR',HYPERRARE:'HR',GOLDRARE:'UR',ACESPECRARE:'ACE',
}
const TIER_CODES: Record<PullTierId,string> = { common:'C',rare:'R',double:'RR',art:'AR',super:'SR',special:'SAR',gold:'UR' }

/** Keep a source code when available. Mark a game classification explicitly when print metadata is missing. */
export function cardRarityLabel(card:Card):string {
  const raw=(catalogRarity(card)??'').normalize('NFKC').trim(), key=raw.toUpperCase().replace(/[\s_-]+/g,'')
  if(PRINT_CODES.has(key))return key
  if(SOURCE_CODES[key])return SOURCE_CODES[key]
  if(raw && !['NONE','UNKNOWN','N/A','NULL','NORMAL'].includes(key) && classifyPullCard(card).basis!=='rarity')return raw
  const c=classifyPullCard(card)
  const code=c.tier==='super' && card.setId.toUpperCase()==='S8B' && c.basis==='series' && Number(card.localId)<=254?'CSR':
    c.tier==='art' && ['S8B','SM11B'].includes(card.setId.toUpperCase()) && c.basis==='series'?'CHR':
    c.tier==='double' && /VMAX|VSTAR/i.test(card.name)?'RRR':TIER_CODES[c.tier]
  return code+'档'
}

export interface PullRate {
  id: PullTierId
  label: string
  codes: string
  weight: number
  cards: Card[]
  probability: number
}

export function packPullRates(pool: readonly Card[]) {
  const tiers: PullRate[] = PULL_TIERS.map(t => ({ ...t, cards: [], probability: 0 }))
  let inferredCount = 0, unknownCount = 0
  for (const card of pool) {
    if (!card.image || !card.id) continue
    const classification = classifyPullCard(card)
    tiers.find(t => t.id === classification.tier)!.cards.push(card)
    if (classification.basis !== 'rarity') inferredCount++
    if (classification.basis === 'unknown') unknownCount++
  }
  const totalWeight = tiers.reduce((sum, t) => sum + (t.cards.length ? t.weight : 0), 0)
  for (const tier of tiers) tier.probability = tier.cards.length ? tier.weight / totalWeight : 0
  return { tiers, totalWeight, totalCards: tiers.reduce((sum, t) => sum + t.cards.length, 0), inferredCount, unknownCount }
}

export function drawPack(pool: Card[], size: number, random: () => number = Math.random): Card[] {
  if (!Number.isSafeInteger(size) || size <= 0 || size > 100) return []
  const { tiers, totalWeight } = packPullRates(pool)
  const available = tiers.filter(t => t.cards.length)
  if (!available.length) return []
  return Array.from({ length: size }, () => {
    const raw = random()
    let remaining = (Number.isFinite(raw) ? Math.max(0, Math.min(1 - Number.EPSILON, raw)) : .5) * totalWeight
    for (const tier of available) {
      if (remaining < tier.weight) {
        // One uniform roll selects both the tier interval and an entry within it.
        return tier.cards[Math.min(tier.cards.length - 1, Math.floor(remaining / tier.weight * tier.cards.length))]
      }
      remaining -= tier.weight
    }
    return available.at(-1)!.cards.at(-1)!
  })
}

/** Ordinary slots retain their published weights; the last slot has its own distribution. */
export function sealedPackRates(pool:readonly Card[],size:number) {
  const rates=packPullRates(pool)
  const eligible=rates.tiers.filter(t=>t.cards.length&&!['common','rare'].includes(t.id))
  const rare=eligible.length?eligible:rates.tiers.filter(t=>t.cards.length).slice(-1)
  const rareWeight=rare.reduce((n,t)=>n+t.weight,0)
  return {...rates,ordinarySlots:Math.max(0,size-1),rareSlots:rates.totalCards?1:0,fallback:eligible.length===0,
    tiers:rates.tiers.map(t=>({...t,rareProbability:rare.includes(t)?t.weight/rareWeight:0}))}
}

export function drawSealedPack(pool:Card[],size:number,random:()=>number=Math.random):Card[] {
  if(!Number.isSafeInteger(size)||size<=0||size>100)return []
  const rates=sealedPackRates(pool,size)
  if(!rates.totalCards)return []
  const choose=(rare:boolean)=>{
    const n=random(),r=Number.isFinite(n)?Math.max(0,Math.min(1-Number.EPSILON,n)):.5
    let remaining=r
    const available=rates.tiers.filter(t=>(rare?t.rareProbability:t.probability)>0)
    for(const tier of available){
      const probability=rare?tier.rareProbability:tier.probability
      if(remaining<probability)return tier.cards[Math.min(tier.cards.length-1,Math.floor(remaining/probability*tier.cards.length))]
      remaining-=probability
    }
    return available.at(-1)!.cards.at(-1)!
  }
  return Array.from({length:size},(_,i)=>choose(i===size-1))
}

/** Conditional slot probabilities after the independent treasure-pack roll succeeds. */
export function treasurePackRates(pool: readonly Card[]) {
  const rates = packPullRates(pool)
  const available = rates.tiers.filter(t => TREASURE_TIERS.includes(t.id) && t.cards.length)
  const weight = available.reduce((n,t) => n + t.weight, 0)
  return {
    chance: weight ? TREASURE_PACK_CHANCE : 0,
    tiers: rates.tiers.map(t => ({ ...t, treasureProbability: available.includes(t) ? t.weight / weight : 0 })),
    totalCards: available.reduce((n,t) => n + t.cards.length, 0),
  }
}

export interface PackOpeningResult { cards: Card[]; treasure: boolean }

/** One independent pack roll, followed by one weighted roll per card. */
export function drawPackOpening(pool: Card[], size: number, random: () => number = Math.random): PackOpeningResult {
  if (!Number.isSafeInteger(size) || size <= 0 || size > 100 || !pool.some(c => c.id && c.image)) return { cards: [], treasure: false }
  const rates = treasurePackRates(pool)
  const roll = random()
  // Invalid randomness must not accidentally award a treasure pack.
  const treasure = Number.isFinite(roll) && roll >= 0 && roll < rates.chance
  const treasurePool = rates.tiers.filter(t => t.treasureProbability > 0).flatMap(t => t.cards)
  return {
    cards: treasure ? drawPack(treasurePool, size, random) : drawSealedPack(pool, size, random),
    treasure,
  }
}

export function validTreasurePacks(indices: readonly number[], packs: number, cards: readonly Card[], size: number) {
  return Array.isArray(indices) && indices.length <= packs && new Set(indices).size === indices.length
    && indices.every(index => Number.isSafeInteger(index) && index >= 0 && index < packs
      && cards.slice(index * size, (index + 1) * size).length === size
      && cards.slice(index * size, (index + 1) * size).every(c => TREASURE_TIERS.includes(classifyPullCard(c).tier)))
}
