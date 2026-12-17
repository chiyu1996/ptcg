import catalog from '../data/trainer-sprites.json'
import { COUNTER_TRAINER_IDS } from '../data/counter-trainers'
import type { CounterCustomer, GameState, QueuedCustomer } from './types'

export const TRAINER_SPRITES=catalog.sprites
const byId=new Map(TRAINER_SPRITES.map(sprite=>[sprite.id,sprite]))
export const COUNTER_TRAINERS=COUNTER_TRAINER_IDS.map(id=>byId.get(id)!)
const eligible=new Set<string>(COUNTER_TRAINER_IDS)
function hash(value:string) {
  let n=2166136261
  for(let i=0;i<value.length;i++)n=Math.imul(n^value.charCodeAt(i),16777619)
  return n>>>0
}
// Fixed shuffled order plus a saved cursor: no collisions inside a complete rotation.
const rotation=[...COUNTER_TRAINERS].sort((a,b)=>hash(`trainer-pool-v2:${a.id}`)-hash(`trainer-pool-v2:${b.id}`)||a.id.localeCompare(b.id))
export const isTrainerSpriteId=(value:unknown):value is string=>typeof value==='string'&&byId.has(value)
export function trainerSpriteFor(visitorId:string,spriteId?:string) {
  const sprite=(spriteId&&eligible.has(spriteId)?byId.get(spriteId):undefined)??rotation[hash(spriteId&&byId.has(spriteId)?spriteId:visitorId)%rotation.length]
  return {...sprite,src:`/trainers/${sprite.id}.png`,label:'训练家来客',pose:'counter-portrait' as const}
}

/** Used at day creation and once when an older save has no assigned portrait. */
export function assignTrainerRoster(state:GameState):GameState {
  const r=state.reception
  if(!r)return state
  const guests=[...(r.active?[r.active]:[]),...(r.retail?[r.retail]:[]),...r.queue,...(r.retailQueue??[]),...r.completed,...(r.retailCompleted??[])]
  const used=new Set(guests.flatMap(g=>isTrainerSpriteId(g.trainerSprite)?[g.trainerSprite]:[]))
  let cursor=(state.trainerCursor??0)%rotation.length,changed=false
  const assign=<T extends QueuedCustomer>(guest:T):T=>{
    if(isTrainerSpriteId(guest.trainerSprite))return guest
    while(used.has(rotation[cursor].id))cursor=(cursor+1)%rotation.length
    const trainerSprite=rotation[cursor].id
    cursor=(cursor+1)%rotation.length;used.add(trainerSprite);changed=true
    return {...guest,trainerSprite}
  }
  const active=r.active?assign<CounterCustomer>(r.active):undefined,retail=r.retail?assign<CounterCustomer>(r.retail):undefined
  const queue=r.queue.map(assign),retailQueue=r.retailQueue?.map(assign),completed=r.completed.map(assign),retailCompleted=r.retailCompleted?.map(assign)
  return changed?{...state,trainerCursor:cursor,reception:{...r,active,retail,queue,retailQueue,completed,retailCompleted}}:state
}
