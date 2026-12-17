import { awaitMail } from './advance-mail-fixture'
import { withSingles } from './shelf-fixture'
import { describe, expect, it } from 'vitest'
import { createGame, gameReducer, ownCard } from './engine'
import { validateSave } from './storage'
import { readSave, SAVE_KEY } from './storage'
import { ownerOf, skillLevel } from './owner'
import type { GameAction, GameState } from './types'

const raw={id:'SV8a-223',localId:'223',name:'イーブイex',image:'/images/eevee.webp',setId:'SV8a',setName:'SV8a',language:'ja' as const,source:'TCGdex',rarity:'SAR'}
const act=(s:GameState,a:GameAction)=>gameReducer(s,a)
const ready=()=>act(createGame(),{type:'PREPARE_BUSINESS',pool:[raw],rolls:[.1,.2,.3,.4,.5,.6,.7,.8,.9],id:'prep'})
const next=(s:GameState,id='next')=>act(s,{type:'NEXT_CUSTOMER',id})
const seat=(s:GameState)=>act(next(s),{type:'SEAT_CUSTOMER',id:'seat'})
function seller(s=ready()) {
 const offer=s.business!.offers[0]
 s.reception!.queue=[{...s.reception!.queue[0],id:'seller',kind:'sell',offerId:offer.id,items:undefined,wallet:undefined}]
 return seat(s)
}
function buyer(fake=false,scrutiny=0) {
 const s=ready(),card={...ownCard(raw,'test-card',1),value:1000,...(fake?{authenticity:{counterfeit:true,quality:1 as const,assessment:'unverified' as const}}:{})}
 s.business!.events=[]
 s.listings=[{id:'card-shelf',kind:'card',card,name:card.name,quantity:1,price:750,basePrice:1000}]
 s.reception!.queue=[{...s.reception!.queue[0],id:'buyer',kind:'buy',customer:2,insight:5,scrutiny,items:undefined,wallet:undefined}]
 return seat(s)
}
describe('one customer at the counter',()=>{
 it('counts actual fake outcomes and gross consignment prices once',()=>{
   for(const detected of [true,false]){
     const s=buyer(true,detected?0:.99999)
     const n=act(s,{type:'COUNTER_ACCEPT',id:'deal'})
     expect(n.achievements).toMatchObject({caught:Number(detected),passed:Number(!detected)})
     expect(act(n,{type:'COUNTER_ACCEPT',id:'deal'})).toBe(n)
   }
   const s=buyer()
   s.listings[0].consignment={agreedPrice:1000,owner:'店员',commission:.2,expiresDay:3}
   s.reception!.active!.offer=1100
   const n=act(s,{type:'COUNTER_ACCEPT',id:'deal'})
   expect(n.cash-s.cash).toBe(300)
   expect(n.achievements?.turnover).toBe(1100)
 })
 it('never auto-checks-out stock at close even before the catalog has prepared a reception',()=>{
  const s=createGame(),closed=act(s,{type:'NEXT_DAY',rolls:[0],id:'loading-close'})
  expect(closed.cash).toBe(5000);expect(closed.listings).toHaveLength(0);expect(closed.stock).toEqual(s.stock);expect(closed.history.at(-1)).toMatchObject({revenue:0,units:0,customers:0})
 })
 it('prepares a fixed mixed queue and cannot replace an unresolved guest',()=>{
  const s=ready();expect(s.reception!.queue.some(v=>v.kind==='buy')).toBe(true);expect(s.reception!.queue.filter(v=>v.kind!=='buy')).toHaveLength(3)
  const n=next(s);expect(n.reception!.active?.stage).toBe('arriving');expect(next(n,'jump')).toBe(n)
  expect(act(n,{type:'PREPARE_BUSINESS',pool:[raw],rolls:[.99],id:'reroll'})).toBe(n)
  expect(validateSave(JSON.parse(JSON.stringify(n)))).toBe(true)
 })
 it('blocks off-counter seller purchases and old automatic checkout',()=>{
  const s=ready(),o=s.business!.offers[0];s.listings=withSingles().listings
  expect(act(s,{type:'BUY_VISITOR_CARD',offerId:o.id,price:o.asking,id:'remote'})).toBe(s)
  expect(act(s,{type:'CUSTOMER_VISIT',listingId:s.listings[0].id,customer:0,roll:0,id:'auto'})).toBe(s)
 })
 it('sends the final buyer home without repeating payment or losing the completed visit',()=>{
  const sold=act(buyer(),{type:'COUNTER_ACCEPT',id:'last-sale'}),guest=sold.reception!.active!
  const left=act(sold,{type:'NEXT_CUSTOMER',id:'last-leaves'})
  expect(left.reception!.active).toBeUndefined();expect(left.reception!.queue).toEqual([])
  expect(left.reception!.completed).toEqual([guest])
  for(const key of ['cash','revenue','xp','listings','cards','customerVisits','owner','finance'] as const)expect(left[key]).toEqual(sold[key])
  expect(act(left,{type:'NEXT_CUSTOMER',id:'duplicate-leaving'})).toBe(left)
  expect(act(left,{type:'NEXT_CUSTOMER',id:'last-leaves'})).toBe(left)
  expect(validateSave(JSON.parse(JSON.stringify(left)))).toBe(true)
 })
 it('clears final sellers and declined visits while preserving their transaction results',()=>{
  for(const [state,type] of [[seller(),'COUNTER_ACCEPT'],[buyer(),'DISMISS_CUSTOMER'],[buyer(true,0),'COUNTER_ACCEPT']] as const){
   const done=act(state,{type,id:`complete-${type}`}),left=act(done,{type:'NEXT_CUSTOMER',id:'depart'})
   expect(left.reception!.active).toBeUndefined();expect(left.reception!.completed).toEqual([done.reception!.active])
   expect(left.cash).toBe(done.cash);expect(left.cards).toEqual(done.cards);expect(left.finance).toEqual(done.finance)
   expect(left.owner).toEqual(done.owner)
  }
 })
 it('negotiates a seller once and preserves money and card ownership across replay',()=>{
  const s=seller(),o=s.business!.offers[0],n=act(s,{type:'COUNTER_OFFER',price:o.asking,id:'buy'})
  expect(n.cash).toBe(s.cash-o.asking);expect(n.cards.at(-1)?.uid).toBe(o.card.uid);expect(n.reception!.active?.stage).toBe('resolved')
  expect(act({...n,processed:[]},{type:'COUNTER_OFFER',price:o.asking,id:'replay'}).cash).toBe(n.cash)
  expect(validateSave(JSON.parse(JSON.stringify(n)))).toBe(true)
 })
 it('rejects unaffordable or exhausted actions without charging or changing the offer',()=>{
  const s=seller(),o=s.business!.offers[0],poor={...s,cash:0}
  expect(act(poor,{type:'COUNTER_OFFER',price:o.asking,id:'poor'})).toBe(poor)
  const tired={...s,owner:{...ownerOf(s),stamina:0}}
  expect(act(tired,{type:'COUNTER_OFFER',price:o.asking,id:'tired'})).toBe(tired)
  expect(act(s,{type:'COUNTER_OFFER',price:NaN,id:'nan'})).toBe(s)
 })
 it('uses stamina for failed haggling and talk improves the same customer without rerolling',()=>{
  const s=seller(),n=act(s,{type:'COUNTER_OFFER',price:1,id:'low'})
  expect(n.cash).toBe(s.cash);expect(ownerOf(n).stamina).toBe(ownerOf(s).stamina-6);expect(n.reception!.active?.attempts).toBe(1)
  const talked=act(n,{type:'CHAT_CUSTOMER',id:'chat'});expect(talked.reception!.active!.rapport).toBeGreaterThan(0)
  expect(ownerOf(talked).stamina).toBe(ownerOf(n).stamina)
  expect(act(talked,{type:'CHAT_CUSTOMER',id:'again'})).toBe(talked)
 })
 it('sells a single card at the agreed price without altering shelf pricing',()=>{
  const s=buyer(),n=act(s,{type:'COUNTER_OFFER',price:800,id:'sell'})
  expect(n.cash-s.cash).toBe(800);expect(n.revenue-s.revenue).toBe(800);expect(n.xp-s.xp).toBe(800);expect(n.listings).toHaveLength(0)
  expect(n.reception!.active?.result).toBe('sold');expect(n.finance!.days.at(-1)!.income).toBe(800)
 })
 it('catches a counterfeit before checkout, keeping stock and cash and reducing reputation',()=>{
  const s=buyer(true,0),n=act(s,{type:'COUNTER_OFFER',price:800,id:'caught'})
  expect(n.cash).toBe(s.cash);expect(n.revenue).toBe(s.revenue);expect(n.listings).toHaveLength(1);expect(ownerOf(n).reputation).toBe(ownerOf(s).reputation-18)
  expect(n.listings[0].card?.authenticity?.assessment).toBe('counterfeit');expect(n.reception!.active?.result).toBe('exposed')
 })
 it('sells undetected counterfeits at the agreed price and deducts reputation',()=>{
  const s=buyer(true,.99),n=act(s,{type:'COUNTER_OFFER',price:800,id:'escaped'})
  expect(n.cash-s.cash).toBe(800);expect(n.listings).toHaveLength(0)
  expect(ownerOf(n).reputation).toBe(ownerOf(s).reputation-5)
 })
 it('cannot bypass detection or discount checkout with obsolete disclosure flags',()=>{
  for(const scrutiny of [0,.99])for(const type of ['COUNTER_OFFER','COUNTER_ACCEPT'] as const){
   const s=buyer(true,scrutiny),action={type,price:800,id:`legacy-${scrutiny}-${type}`},normal=act(s,action)
   const legacy=act(s,{...action,discloseFake:true} as GameAction)
   expect(legacy).toEqual(normal)
   if(scrutiny===0){expect(legacy.reception!.active!.result).toBe('exposed');expect(legacy.cash).toBe(s.cash)}
   else{expect(legacy.reception!.active!.result).toBe('sold');expect(legacy.cash-s.cash).toBe(type==='COUNTER_ACCEPT'?s.reception!.active!.offer:800)}
  }
 })
 it('closes without buying or selling unresolved visitors and restores stamina next day',()=>{
  const s=seller(),n=act({...s,owner:{...ownerOf(s),stamina:0}},{type:'NEXT_DAY',rolls:[0],id:'close'})
  expect(n.cash).toBe(s.cash);expect(n.cards).toEqual(s.cards);expect(n.listings).toEqual(s.listings);expect(n.day).toBe(2)
  expect(ownerOf(n).stamina).toBe(100);expect(n.reception).toBeUndefined();expect(n.history.at(-1)?.revenue).toBe(0)
 })
 it('consigns at the counter and respects the agreed minimum sale price',()=>{
  const s=ready(),o=s.business!.offers.find(o=>o.kind==='consign')!;o.card.authenticity=undefined
  s.business!.events=[];o.asking=1000;o.minimum=700;o.card.value=1000
  s.reception!.queue=[{...s.reception!.queue[0],id:'consign',kind:'consign',offerId:o.id,items:undefined,wallet:undefined}]
  const waiting=seat(s),accepted=act(waiting,{type:'COUNTER_ACCEPT',id:'contract'}),l=accepted.listings.find(l=>l.id===o.id)!
  expect(accepted.cash).toBe(s.cash);expect(l.consignment).toMatchObject({owner:o.seller,agreedPrice:1000});expect(accepted.cards).toHaveLength(0)
  accepted.listings=[l];accepted.reception!.queue=[{id:'consign-buyer',kind:'buy',customer:2,insight:1,scrutiny:.99}]
  let shopper=act(next(accepted,'next-buyer'),{type:'SEAT_CUSTOMER',id:'seat-buyer'})
  expect(act(shopper,{type:'COUNTER_OFFER',price:1,id:'cheaper'})).toBe(shopper)
  shopper=act(shopper,{type:'COUNTER_ACCEPT',id:'not-ready'})
  expect(shopper.cash).toBe(s.cash);expect(shopper.reception!.active?.stage).toBe('negotiating');expect(shopper.reception!.active!.offer).toBeLessThan(1000)
  expect(act(shopper,{type:'COUNTER_OFFER',price:1000,id:'before-chat'})).toBe(shopper)
  shopper=act(shopper,{type:'CHAT_CUSTOMER',id:'talk'})
  expect(shopper.reception?.active?.offer).toBe(1000)
  const sold=act(shopper,{type:'COUNTER_OFFER',price:1000,id:'sale'})
  expect(sold.achievements?.turnover).toBe(1000)
  expect(sold.cash-s.cash).toBe(200);expect(sold.revenue).toBe(200);expect(sold.cards).toHaveLength(0)
  expect(sold.finance!.days.at(-1)!.income).toBe(Math.round(l.price*.2));expect(validateSave(sold)).toBe(true)
 })
 it('handles an empty shelf without purchasing and counts completed customers only once at close',()=>{
  const s=ready();s.listings=[];s.reception!.queue=[{...s.reception!.queue[0],kind:'buy'}]
  const n=seat(s);expect(n.reception!.active).toMatchObject({stage:'arriving',items:[]});expect(n.reception!.active?.result).toBeUndefined();expect(n.cash).toBe(s.cash)
  const sale=act(buyer(),{type:'COUNTER_OFFER',price:800,id:'sale'}),closed=act(sale,{type:'NEXT_DAY',rolls:[0],id:'close-sale'})
  expect(closed.cash).toBe(sale.cash);expect(closed.history.at(-1)).toMatchObject({revenue:800,units:1,customers:1});expect(closed.finance!.days.find(d=>d.day===1)?.income).toBe(800)
 })
 it('turns low reputation into fewer future customers and less buyer willingness',()=>{
  const s=ready(),low={...s,owner:{...ownerOf(s),reputation:10},reception:undefined}
  const fewer=act(low,{type:'PREPARE_RECEPTION',id:'poor-trust'})
  expect(fewer.reception!.queue.length).toBeLessThan(s.reception!.queue.length)
  const b=buyer(),trusted=act(b,{type:'COUNTER_OFFER',price:1000,id:'trusted'}),bad={...buyer(),owner:{...ownerOf(b),reputation:0}}
  expect(trusted.reception!.active?.result).toBe('sold');expect(act(bad,{type:'COUNTER_OFFER',price:1000,id:'doubted'}).reception!.active?.stage).toBe('negotiating')
 })
})
describe('owner appraisal and archive boundaries',()=>{
 it('retains an unverified counterfeit when a visiting seller sells it to the shop',()=>{
  const s=seller(),offer=s.business!.offers[0]
  offer.card.authenticity={counterfeit:true,quality:3,assessment:'unverified'}
  const bought=act(s,{type:'COUNTER_ACCEPT',id:'buy-hidden-fake'})
  expect(bought.cards.find(c=>c.uid===offer.card.uid)?.authenticity).toEqual(offer.card.authenticity)
  expect(validateSave(JSON.parse(JSON.stringify(bought)))).toBe(true)
 })
 it('checks the saved fake at current skill, consumes energy once and grows from actual appraisal',()=>{
  const s=seller(),o=s.business!.offers[0];o.card.authenticity={counterfeit:true,quality:3,assessment:'unverified'}
  o.card.rarity='C'
  const n=act(s,{type:'APPRAISE_CARD',uid:o.card.uid,id:'inspect'})
  expect(n.business!.offers[0].card.authenticity?.assessment).toBe('uncertain');expect(ownerOf(n).stamina).toBe(92)
  expect(act(n,{type:'APPRAISE_CARD',uid:o.card.uid,id:'repeat'})).toBe(n)
  const expert={...n,owner:{...ownerOf(n),appraisalXp:120}},found=act(expert,{type:'APPRAISE_CARD',uid:o.card.uid,id:'expert'})
  expect(skillLevel(ownerOf(expert).appraisalXp)).toBeGreaterThanOrEqual(3);expect(found.business!.offers[0].card.authenticity?.assessment).toBe('counterfeit')
  expect(validateSave(JSON.parse(JSON.stringify(found)))).toBe(true)
 })
 it('rejects forged stamina, fake metadata, queue references and card duplication at save boundary',()=>{
  const s=seller();expect(validateSave({...s,owner:{...ownerOf(s),stamina:101}})).toBe(false)
  expect(validateSave({...s,reception:{...s.reception,active:{...s.reception!.active,offerId:'missing'}}})).toBe(false)
  const c=ownCard(raw,'corrupt',1);expect(validateSave({...createGame(),cards:[{...c,authenticity:{counterfeit:true,quality:8,assessment:'genuine'}}]})).toBe(false)
 })
 it('detected fake cards are confiscated along with the grading fee',()=>{
  const s=buyer(true),c=s.listings[0].card!;s.listings=[];s.cards=[c];s.xp=60000;s.revenue=60000
  const sent=act(s,{type:'GRADE',assessment:{method:'manual',inspectedFaces:['front','back']},uid:c.uid,agency:'CCIC',roll:.99,id:'grade'})
  expect(sent.gradingJobs[0].rejected).toBe(true)
  const n=awaitMail(sent);expect(n.cards).toHaveLength(0);expect(n.confiscated?.at(-1)?.uid).toBe(c.uid);expect(n.cash).toBe(s.cash-180)
 })
 it('rejects legacy refills and preserves stamina and payment across reload',()=>{
  const s={...seller(),owner:{...ownerOf(ready()),stamina:10}},rested=act(s,{type:'OWNER_REST',id:'rest'})
  expect(rested).toBe(s);expect(ownerOf(rested).stamina).toBe(10)
  expect(act(rested,{type:'OWNER_REST',id:'more-rest'})).toBe(rested)
  const bought=act(rested,{type:'COUNTER_ACCEPT',id:'buy'}),previous=globalThis.localStorage
  try{
   Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(key:string)=>key===SAVE_KEY?JSON.stringify(bought):null,setItem:()=>undefined}})
   const loaded=readSave().state
   expect(loaded.cash).toBe(bought.cash);expect(loaded.owner).toEqual(bought.owner);expect(loaded.reception).toEqual(bought.reception)
   expect(act(loaded,{type:'COUNTER_ACCEPT',id:'replay'})).toBe(loaded)
  }finally{if(previous===undefined)Reflect.deleteProperty(globalThis,'localStorage');else Object.defineProperty(globalThis,'localStorage',{configurable:true,value:previous})}
 })
})
