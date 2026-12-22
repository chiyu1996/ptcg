import { BIDDER_NAMES } from '../data/auction-bidders'
import { gameRandom } from './random'
import type { GameState } from './types'

/** Separate from the price and budget streams, so opening the preview never changes bids. */
export function drawBidders(state:GameState, venue:'warehouse'|'weekly', count:number) {
  const random=gameRandom(state,`bidders:${venue}:${state.day}`)
  const candidates=[...BIDDER_NAMES]
  return Array.from({length:count},()=>candidates.splice(Math.floor(random()*candidates.length),1)[0])
}
