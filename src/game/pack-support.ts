import { packSize } from './catalog'
import { curatedPack } from './pack-catalog'
import { cardValue } from './valuation'
import type { Card, GameState, Product } from './types'

export const STARTER_SUPPORT_LIMIT=30
export const STARTER_VALUE_FLOOR=.8
export const SUGGESTED_CASH_RESERVE=1000
export const starterSupportRemaining=(state:Pick<GameState,'packsOpened'>)=>Math.max(0,STARTER_SUPPORT_LIMIT-state.packsOpened)

/** A finite cash grant, never a change to card prices or a promise about realized resale. */
export function openingSupport(state:Pick<GameState,'packsOpened'>,product:Pick<Product,'setId'>,cards:readonly Card[],packs:number) {
  const pack=curatedPack(product.setId)
  if (pack?.id!=='SV8a'||!Number.isSafeInteger(packs)||packs<1||packs>5||cards.length!==packSize(pack.id)*packs) return {amount:0,coveredPacks:0}
  const coveredPacks=Math.min(packs,starterSupportRemaining(state)),size=packSize(pack.id)
  let amount=0
  for(let i=0;i<coveredPacks;i++){
    const value=cards.slice(i*size,(i+1)*size).reduce((n,c)=>n+cardValue(c),0)
    amount+=Math.max(0,Math.ceil(pack.cost*STARTER_VALUE_FLOOR)-value)
  }
  return {amount,coveredPacks}
}
