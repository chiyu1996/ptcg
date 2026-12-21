import type {CollectionClaim,GameState,OwnedCard,QueuedCustomer} from './types'
import { conditionOf } from './condition'
import { scoreAtAgency } from './grading-instrument'
import { gradeMultiplier } from './valuation'
import { gameRandom } from './random'
import { RAW_CARD_AGENCY, scoring } from './scoring'
import { ownerOf, skillLevel } from './owner'

export function acceptsCollectionClaim(state:GameState,guest:QueuedCustomer,card:OwnedCard,claim:CollectionClaim) {
  const ownerTaste=skillLevel(ownerOf(state).appraisalXp??0)
  const taste=guest.taste??guest.insight
  const score=scoreAtAgency(conditionOf(card),RAW_CARD_AGENCY)
  // The shop promises at least this score to a buyer, or at most this score to a seller.
  const exaggeration=Math.max(0,guest.kind==='buy'?claim-score:score-claim)
  const chance=.80+.07*(ownerTaste-taste)-(claim===9?0:.10)-exaggeration*(.09+.015*taste)
  // One roll per physical copy and visitor, independent of action IDs and reloads.
  return gameRandom(state,`pitch:${state.day}:${guest.id}:${card.uid}`)()<Math.max(.04,Math.min(.96,chance))
}

export function judgeCard(s:GameState,g:QueuedCustomer,c:OwnedCard){
  if(c.fakeSlab)return {score:c.fakeSlab.grade,factor:1}
  if(c.grade!==undefined)return {score:c.grade,factor:1}
  const condition=conditionOf(c)
  if(!s.randomSeed||!g.taste)return {score:scoreAtAgency(condition,RAW_CARD_AGENCY),factor:1}
  // A guest can overlook real marks. Their judgement stays consistent across quotes and reloads.
  const missChance=(5-g.taste)*scoring.customer.missChancePerMissingLevel
  const defects=condition.defects.filter(mark=>gameRandom(s,`taste:${g.id}:${c.uid}:${mark.id}`)()>=missChance)
  const score=scoreAtAgency({...condition,defects},RAW_CARD_AGENCY)
  return {score,factor:gradeMultiplier(score)}
}
