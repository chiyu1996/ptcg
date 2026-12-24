import catalog from '../data/trainer-sprites.json'
import { BIDDER_PORTRAITS, COUNTER_TRAINER_IDS, NPC_PORTRAITS } from '../data/counter-trainers'
import type { CounterCustomer, GameState, QueuedCustomer } from './types'

// Legacy saves can still contain a cursor from the original 400-sprite roster.
export const TRAINER_SPRITES=catalog.sprites
const guestExtension=import.meta.env.VITE_STATIC_SITE==='true'?'webp':'png'
export const COUNTER_TRAINERS=COUNTER_TRAINER_IDS.map(id=>{
  const file=id.slice('guest-'.length)+'.'+guestExtension
  return {id,src:'/characters/guests/'+file,avatarSrc:'/characters/guests/avatars/'+file}
})
const guestById=new Map(COUNTER_TRAINERS.map(sprite=>[sprite.id,sprite]))
function hash(value:string) {
  let n=2166136261
  for(let i=0;i<value.length;i++)n=Math.imul(n^value.charCodeAt(i),16777619)
  return n>>>0
}
// Fixed shuffled order plus a saved cursor: no collisions inside a complete rotation.
const rotation=[...COUNTER_TRAINERS].sort((a,b)=>hash(a.id+':trainer')-hash(b.id+':trainer')||a.id.localeCompare(b.id))
export const isTrainerSpriteId=(value:unknown):value is string=>typeof value==='string'&&guestById.has(value)
export function trainerSpriteFor(visitorId:string,spriteId?:string) {
  const npc=NPC_PORTRAITS.get(visitorId)
  const portrait=npc
    ? {id:npc,src:`/characters/npcs/${npc}.webp`,avatarSrc:`/characters/npcs/avatars/${npc}.webp`}
    : guestById.get(BIDDER_PORTRAITS.get(visitorId)??spriteId??'')??rotation[hash(visitorId)%rotation.length]
  return {...portrait,label:'训练家来客',pose:'counter-portrait' as const}
}

/** Upgrade only the reception queue. Story visitors still have their own fixed NPC ids. */
export function assignTrainerRoster(state:GameState):GameState {
  const r=state.reception
  if(!r)return state
  const guests=[...(r.active?[r.active]:[]),...(r.retail?[r.retail]:[]),...r.queue,...(r.retailQueue??[]),...r.completed,...(r.retailCompleted??[])]
  const used=new Set(guests.flatMap(g=>isTrainerSpriteId(g.trainerSprite)?[g.trainerSprite]:[]))
  let cursor=(state.trainerCursor??0)%rotation.length,changed=false
  const assign=<T extends QueuedCustomer>(guest:T):T=>{
    if(isTrainerSpriteId(guest.trainerSprite))return guest
    if(used.size===rotation.length)used.clear()
    while(used.has(rotation[cursor].id))cursor=(cursor+1)%rotation.length
    const trainerSprite=rotation[cursor].id
    cursor=(cursor+1)%rotation.length;used.add(trainerSprite);changed=true
    return {...guest,trainerSprite}
  }
  const active=r.active?assign<CounterCustomer>(r.active):undefined,retail=r.retail?assign<CounterCustomer>(r.retail):undefined
  const queue=r.queue.map(assign),retailQueue=r.retailQueue?.map(assign),completed=r.completed.map(assign),retailCompleted=r.retailCompleted?.map(assign)
  return changed?{...state,trainerCursor:cursor,reception:{...r,active,retail,queue,retailQueue,completed,retailCompleted}}:state
}
