import { classifyPullCard, packPullRates, PULL_TIERS, TREASURE_TIERS, type PullTierId } from '../game/pull-rates'
import type { Card, OwnedCard } from '../game/types'

export interface OpeningSession {
  newPrints: string[]
  cards: OwnedCard[]
  pool: readonly Card[]
  packs: number
  name: string
  image?: string
  cover?: string
  support?: number
  treasurePacks?: number[]
}

export function extractionDuration(treasure: boolean) {
  return matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : treasure ? 1190 : 920
}

export function revealPacks(cards:OwnedCard[],count:number,pool:readonly Card[]=[]) {
  // Use the full drawable pool, never the highest pull in this particular pack.
  const topTier=packPullRates(pool).tiers.filter(t=>t.cards.length).at(-1)?.id
  const size=cards.length/count
  return Array.from({length:count},(_,i)=>cards.slice(i*size,(i+1)*size).map(card=>{
    const tier=classifyPullCard(card).tier
    const manual=tier==='special'||tier==='gold'||(tier==='super'&&topTier==='super')
    const sparkle=!manual && TREASURE_TIERS.includes(tier)
    return {card,tier,packIndex:i,manual,sparkle}
  }))
}

type Packs=ReturnType<typeof revealPacks>

/** Schedule only the next turn. A face-down prize has no timer until the player flips it. */
export function nextDeal(pack:Packs[number],dealt:number,revealed:ReadonlySet<string>,treasure:boolean,reduced:boolean) {
  const previous=pack[dealt-1]
  if (dealt>=pack.length || (previous?.manual && !revealed.has(previous.card.uid))) return null
  if (reduced) {
    const stop=pack.findIndex((c,i)=>i>=dealt && c.manual && !revealed.has(c.card.uid))
    return {end:stop<0 ? pack.length : stop+1, delay:0}
  }
  let delay=235
  if (!previous) delay=550+(pack.length-1)*92
  else if (previous.manual) delay=treasure ? 500 : 695
  else if (TREASURE_TIERS.includes(previous.tier)) delay=treasure ? 410 : 695
  return {end:dealt+1,delay}
}

const tierRank = (tier:PullTierId) => PULL_TIERS.findIndex(t=>t.id===tier)

export function sortedBox(packs:Packs) {
  return packs.flat().sort((a,b)=>tierRank(b.tier)-tierRank(a.tier))
}
