import { counterFootprint, packCounterGrid } from '../lib/counter-grid'
import { shopTier } from './shop-tiers'
import type { GameState, Listing } from './types'

// Old saves do not carry consent. Never use the hidden authenticity result to pause an unexamined card.
export const isSalePaused = (listing:Listing) => (listing.card?.slabExposed||listing.card?.authenticity?.assessment==='counterfeit')
  && (!!listing.consignment || listing.counterfeitRiskAccepted!==true)

export const cabinetItems = (listings:Listing[]) => listings.filter(l=>l.quantity>0).map(l=>({id:l.id,graded:!!(l.card?.fakeSlab||l.card?.grade)}))

export function usedCabinetCells(listings:Listing[]) {
  return cabinetItems(listings).reduce((total,item)=>{
    const {width,height}=counterFootprint(item.graded)
    return total+width*height
  },0)
}

/** Sealed packs share one rectangle per listing regardless of stack quantity. */
export function canPlaceInCabinet(state:GameState,graded=false,listings=state.listings) {
  const {columns,rows}=shopTier(state).cabinet
  const items=cabinetItems(listings)
  items.push({id:'new',graded})
  return packCounterGrid(items,columns,rows).placements.length===items.length
}
