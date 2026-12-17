import type {GameState,OwnedCard,QueuedCustomer} from './types'
import { assessCondition,conditionOf } from './condition'
import { gradeMultiplier } from './valuation'
import { gameRandom } from './random'

export function judgeCard(s:GameState,g:QueuedCustomer,c:OwnedCard){
  const actual=c.grade??assessCondition(conditionOf(c)).grade
  if(c.grade||!s.randomSeed||!g.taste)return {score:actual,factor:1}
  const rng=gameRandom(s,'taste:'+g.id+':'+c.uid)
  const mistake=rng()<(5-g.taste)*.16
  const swing=5-g.taste
  const score=mistake?Math.max(1,Math.min(10,actual+(rng()<.5?1:-1)*Math.ceil(rng()*swing))):actual
  return {score,factor:gradeMultiplier(score)}
}
