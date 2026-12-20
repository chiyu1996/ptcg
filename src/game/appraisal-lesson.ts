import type { BusinessState, GameState } from './types'

/** The first seller teaches observation. The front print is mirrored, even on old mentor copies. */
export function prepareAppraisalLesson(state:GameState,business:BusinessState):GameState {
  const base={...state,business}
  if(state.day!==1||!state.randomSeed||state.businessOpenedDay!==0||state.xp!==0)return base
  const first=business.offers.find(o=>o.kind==='sell'&&o.status==='open')
  if(!first||first.card.grade||first.card.fakeSlab||first.card.uid.startsWith('mentor-'))return base
  return {...base,business:{...business,offers:business.offers.map(o=>o===first?{
    ...o,card:{...o.card,uid:'mentor-'+o.card.uid,authenticity:{counterfeit:true,quality:2,assessment:'unverified'}}
  }:o)}}
}
