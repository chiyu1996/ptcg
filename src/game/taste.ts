import type {GameState,OwnedCard,QueuedCustomer} from './types'
import { conditionOf } from './condition'
import { scoreAtAgency } from './grading-instrument'
import { gradeMultiplier } from './valuation'
import { gameRandom } from './random'
import { RAW_CARD_AGENCY, scoring } from './scoring'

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
