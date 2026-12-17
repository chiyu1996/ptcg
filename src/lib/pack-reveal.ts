import { classifyPullCard, TREASURE_TIERS } from '../game/pull-rates'
import type { OwnedCard } from '../game/types'

export function revealPacks(cards:OwnedCard[],count:number) {
  const size=cards.length/count
  return Array.from({length:count},(_,i)=>cards.slice(i*size,(i+1)*size).map(card=>{
    const tier=classifyPullCard(card).tier
    return {card,tier,manual:tier==='special'||tier==='gold'}
  }))
}

type Packs=ReturnType<typeof revealPacks>

/** A manual slot is ready for input at its scheduled time, without delaying the next slot. */
export function dealSchedule(pack:Packs[number],treasure:boolean) {
  let delay=550+(pack.length-1)*92
  return pack.map(({tier})=>{
    const at=delay
    delay+=TREASURE_TIERS.includes(tier)?(treasure?410:695):235
    return at
  })
}

export function pendingReveals(packs:Packs,revealed:ReadonlySet<string>) {
  return packs.flatMap((pack,index)=>pack.flatMap(({card,manual})=>manual&&!revealed.has(card.uid)?[index]:[]))
}
