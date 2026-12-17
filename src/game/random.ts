import type { Card, GameAction, GameState } from './types'
import { classifyPullCard, drawPackOpening, drawPack, TREASURE_TIERS, type PackOpeningResult } from './pull-rates'
import { packSize } from './catalog'

export function seedHash(value:string) {
  let n=2166136261
  for(const ch of value)n=Math.imul(n^ch.charCodeAt(0),16777619)
  return n>>>0
}
export function randomStream(seed:string) {
  let value=seedHash(seed)
  return ()=>{value=(value+0x6d2b79f5)|0;let n=Math.imul(value^(value>>>15),1|value);n^=n+Math.imul(n^(n>>>7),61|n);return((n^(n>>>14))>>>0)/0x100000000}
}
export const gameRandom=(state:GameState,domain:string)=>randomStream(`${state.randomSeed??'legacy'}:${domain}`)

export const BOX_PACKS=20, BOX_SIZE=10

/** Reserve the SR slot first. Only lower ranks can be replaced, never a natural hit. */
export function guaranteeBox(packs:PackOpeningResult[],pool:Card[],random:()=>number) {
  const rank=(c:Card)=>TREASURE_TIERS.indexOf(classifyPullCard(c).tier)
  const slots=packs.flatMap(p=>p.treasure?[]:p.cards.map((card,i)=>({p,i,rank:rank(card)})))
  const low=slots.filter(s=>s.rank<0)
  for(const minimum of [1,0,0,0]){
    const found=slots.find(s=>s.rank>=minimum)
    if(found){found.rank=-2;continue}
    const slot=low.splice(Math.floor(random()*low.length),1)[0]
    const card=drawPack(pool.filter(c=>rank(c)>=minimum),1,random)[0]
    if(!slot||!card)return false
    slot.p.cards[slot.i]=card
  }
  return true
}

/** Keep the reveal and inventory on the same deterministic draw, including multi-pack openings. */
export function openingContents(state:GameState,productId:string,pool:Card[],count:number) {
  const product=state.stock[productId]
  if(!product?.setId||!pool.length||!Number.isSafeInteger(count)||count<1||(count>5&&count!==BOX_PACKS))return {cards:[],treasurePacks:[]}
  const packs=Array.from({length:count},(_,i)=>drawPackOpening(
    pool,count===BOX_PACKS?BOX_SIZE:packSize(product.setId!),gameRandom(state,`pack:${product.id}:${state.packsOpened+i}`),
  ))
  if(count===BOX_PACKS&&!guaranteeBox(packs,pool,gameRandom(state,'box:'+product.id+':'+state.packsOpened)))return {cards:[],treasurePacks:[]}
  return {cards:packs.flatMap(p=>p.cards),treasurePacks:packs.flatMap((p,i)=>p.treasure?[i]:[])}
}

/** Domains are independent: browsing a menu cannot consume an opening/event roll. */
export function seededAction(state:GameState,action:GameAction):GameAction {
  if(action.type==='OPEN'&&action.pool)
    return {...action,...openingContents(state,action.productId,action.pool,action.packs)}
  if(!state.randomSeed)return action
  const stream=(domain:string)=>gameRandom(state,domain)
  const rolls=(domain:string,count:number)=>Array.from({length:count},stream(domain))
  switch(action.type){
    case 'PREPARE_BUSINESS':return {...action,rolls:rolls(`business:${state.day}`,64)}
    case 'PREPARE_BLIND_POOL':return {...action,rolls:rolls(`blind-pool:${state.day}`,12)}
    case 'DRAW_BLIND_BOX':return {...action,roll:stream(`blind-draw:${state.blindPool?.id}:${state.blindPool?.drawn.length??0}`)()}
    case 'RESTORE_CARD':{
      const card=state.cards.find(c=>c.uid===action.uid)
      return {...action,roll:stream(`restore:${action.uid}:${card?.restoration?.length??0}`)()}
    }
    case 'GRADE':return {...action,roll:stream(`grade:${action.uid}:${action.agency??'CCIC'}:${state.cards.find(c=>c.uid===action.uid)?.gradingHistory?.length??0}`)()}
    case 'CUSTOMER_VISIT':return {...action,roll:stream(`visit:${state.day}:${action.listingId}:${state.customerVisits?.length??0}`)()}
    case 'NEXT_DAY':return {...action,rolls:rolls(`closing:${state.day}`,80)}
    default:return action
  }
}
