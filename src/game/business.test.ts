import { awaitMail } from './advance-mail-fixture'
import { describe, expect, it } from 'vitest'
import { createGame, gameReducer, ownCard } from './engine'
import { AGENCIES, agencyGrade, marketValue, restorationFee } from './business'
import { assessCondition, conditionOf } from './condition'
import { readSave, SAVE_KEY, validateSave } from './storage'
import type { Card, CounterCustomer, GameState } from './types'

const raw: Card = { id:'SV8a-223', localId:'223', name:'イーブイex', setId:'SV8a', setName:'テラスタルフェスex', language:'ja', image:'/images/eevee.webp', source:'TCGdex', rarity:'SAR' }
// These tests retain the pre-counter transaction adapter; reception.test.ts covers the new guarded queue.
const start = ():GameState => ({...gameReducer({ ...createGame(), xp:60000, revenue:60000, listings:[] }, { type:'PREPARE_BUSINESS', pool:[raw], rolls:[.1,.2,.3,.4,.5,.6,.7,.8,.9], id:'prepare' }),reception:undefined,staff:{day:1,highPriceThreshold:300,uses:{},members:[{role:'restorer',name:'修复员',hiredDay:1,paidDay:1}]}})
const afterHours = (s:GameState):GameState => ({...s,businessClosedDay:s.day,reception:{day:s.day,queue:[],completed:[],retailQueue:[],retailCompleted:[]}})
const worn = () => ({ ...ownCard(raw,'worn',1), condition:{version:1 as const,defects:[{id:'dent',kind:'dent' as const,face:'back' as const,severity:3 as const,x:45,y:50,size:4,angle:0}]} })
const nextDay = (s:GameState,id='next') => gameReducer(s,{type:'NEXT_DAY',rolls:[.99],id})

it('keeps possible counterfeits confined to visiting offers rather than sealed packs',()=>{
 const s=gameReducer(createGame(),{type:'PREPARE_BUSINESS',pool:[raw],rolls:[0],id:'fake-offers'})
 expect(s.business!.offers.every(o=>o.card.authenticity?.counterfeit&&o.card.authenticity.assessment==='unverified')).toBe(true)
})

describe('daily market and customer desk',()=>{
 it('prepares real card offers once per day, persists them and rejects malformed pools',()=>{
  const s=start(),offers=s.business!.offers
  expect(offers.length).toBeGreaterThanOrEqual(6);expect(offers.length).toBeLessThanOrEqual(12)
  const groupIds=new Set(offers.map(o=>o.visitId))
  expect(groupIds.size).toBe(3)
  for(const id of groupIds){
   const group=offers.filter(o=>o.visitId===id)
   expect(group.length).toBeGreaterThanOrEqual(2);expect(group.length).toBeLessThanOrEqual(4)
   expect(new Set(group.map(o=>o.seller)).size).toBe(1)
  }
  expect(new Set(offers.map(o=>o.id)).size).toBe(offers.length)
  expect(new Set(offers.map(o=>o.card.uid)).size).toBe(offers.length)
  expect(offers.every(o=>o.card.id===raw.id&&o.card.image===raw.image)).toBe(true)
  expect(s.business?.auction?.cards.length).toBeGreaterThan(0)
  expect(gameReducer(s,{type:'PREPARE_BUSINESS',pool:[raw],rolls:[.9],id:'reroll'})).toBe(s)
  expect(validateSave(JSON.parse(JSON.stringify(s)))).toBe(true)
  expect(gameReducer(createGame(),{type:'PREPARE_BUSINESS',pool:[],rolls:[.1],id:'empty'}).business).toBeUndefined()
 })
 it('changes only matching valuations, expires events and never compounds base values',()=>{
  const s=start(), c=ownCard(raw,'value',1);s.business!.events=[{id:'e',title:'系列热潮',description:'测试',target:{kind:'set',key:'SV8a',label:'SV8a'},multiplier:1.5,startDay:1,endDay:2}]
  expect(marketValue(c,s)).toBe(Math.round(c.value*1.5));expect(marketValue({...c,setId:'SV8'},s)).toBe(c.value)
  expect(marketValue(c,{...s,day:3})).toBe(c.value);expect(c.value).toBe(ownCard(raw,'value',1).value)
 })
 it('matches language, rarity and graded markets and bounds stacked rises and falls',()=>{
  const s=start(),c=ownCard(raw,'market-rules',1)
  const event={id:'rules',title:'行情',description:'行情条件回归',multiplier:.7,startDay:1,endDay:4}
  s.business!.events=[{...event,target:{kind:'language',key:'ja',label:'日版'}}]
  expect(marketValue(c,s)).toBe(Math.round(c.value*.7));expect(marketValue({...c,language:'zh-tw'},s)).toBe(c.value)
  s.business!.events=[{...event,target:{kind:'graded',key:'graded',label:'评级卡'}}]
  expect(marketValue(c,s)).toBe(c.value);expect(marketValue({...c,grade:9},s)).toBe(Math.round(c.value*.7))
  s.business!.events=[{...event,target:{kind:'rare',key:'rare',label:'高稀有度'}}]
  expect(marketValue(c,s)).toBe(Math.round(c.value*.7));expect(marketValue({...c,rarity:'Common',localId:'001',name:'普通卡'},s)).toBe(c.value)
  s.business!.events=Array.from({length:8},(_,i)=>({...event,id:String(i),target:{kind:'language' as const,key:'ja',label:'日版'},multiplier:1.5}))
  expect(marketValue(c,s)).toBe(c.value*2)
  s.business!.events.forEach(e=>e.multiplier=.65);expect(marketValue(c,s)).toBe(Math.round(c.value*.5))
 })
 it('buys one offered card, charges once and cannot buy again after action history truncates',()=>{
  const s=start(),o=s.business!.offers[0];const n=gameReducer(s,{type:'BUY_VISITOR_CARD',offerId:o.id,price:o.asking,id:'buy'})
  expect(n.cash).toBe(s.cash-o.asking);expect(n.cards.at(-1)?.uid).toBe(o.card.uid)
  expect(gameReducer({...n,processed:[]},{type:'BUY_VISITOR_CARD',offerId:o.id,price:o.asking,id:'again'})).toEqual({...n,processed:[]})
  expect(gameReducer({...s,cash:0},{type:'BUY_VISITOR_CARD',offerId:o.id,price:o.asking,id:'poor'}).cards).toHaveLength(0)
 })
 it('rejects unreasonable seller bids without charging and expires old offers',()=>{
  const s=start(),o=s.business!.offers[0];const n=gameReducer(s,{type:'BUY_VISITOR_CARD',offerId:o.id,price:1,id:'low'})
  expect(n.cash).toBe(s.cash);expect(n.cards).toHaveLength(0)
  const tomorrow=nextDay(s);expect(gameReducer(tomorrow,{type:'BUY_VISITOR_CARD',offerId:o.id,price:o.asking,id:'late'})).toBe(tomorrow)
 })
 it('settles only consignment commission as income and never returns NPC property to player stock',()=>{
  const s=start(),o=s.business!.offers.find(o=>o.kind==='consign')!
  const accepted=gameReducer(s,{type:'ACCEPT_CONSIGNMENT',offerId:o.id,id:'contract'}),l=accepted.listings[0]
  expect(accepted.cash).toBe(s.cash);expect(accepted.cards).toHaveLength(0);expect(l.consignment?.owner).toBe(o.seller)
  const sold=gameReducer(accepted,{type:'CUSTOMER_VISIT',listingId:l.id,customer:0,roll:0,id:'sale'})
  expect(sold.cash-s.cash).toBe(Math.round(l.price*.2));expect(sold.revenue-s.revenue).toBe(Math.round(l.price*.2))
  const cancelled=gameReducer(accepted,{type:'UNLIST',listingId:l.id,id:'return'});expect(cancelled.cards).toHaveLength(0);expect(cancelled.listings).toHaveLength(0)
  expect(gameReducer(accepted,{type:'REPRICE',listingId:l.id,price:1,id:'change'})).toBe(accepted)
 })
 it('returns expired consignments to NPC without a card or cash windfall',()=>{
  let s=start();const o=s.business!.offers.find(o=>o.kind==='consign')!;s=gameReducer(s,{type:'ACCEPT_CONSIGNMENT',offerId:o.id,id:'accept'})
  s={...s,day:5,listings:s.listings.map(l=>({...l,price:1000000}))};const n=nextDay(s)
  expect(n.cards).toHaveLength(0);expect(n.listings).toHaveLength(0);expect(n.cash).toBe(s.cash)
 })
})

describe('public auctions and restoration',()=>{
 it('reserves a daily lot and transfers it exactly once only if player wins an affordable bid',()=>{
  const s=afterHours(start()),a=s.business!.auction!;a.bidders.forEach(b=>b.ceiling=0)
  expect(a.title).toContain('真品卡牌拍卖');expect(a.clue).toContain('公开')
  expect(a.cards.every(c=>c.authenticity?.counterfeit===false&&c.authenticity.assessment==='genuine')).toBe(true)
  const n=gameReducer(s,{type:'AUCTION_BID',id:'bid'});expect(n.business?.auction?.status).toBe('won');expect(n.cash).toBe(s.cash-a.currentBid-a.increment)
  expect(n.cards.reduce((sum,c)=>sum+(c.costBasis??0),0)).toBe(s.cash-n.cash)
  expect(n.cards).toHaveLength(a.cards.length);expect(gameReducer({...n,processed:[]},{type:'AUCTION_BID',id:'again'}).cash).toBe(n.cash)
  expect(validateSave(JSON.parse(JSON.stringify(n)))).toBe(true)
  const poor={...s,cash:0};expect(gameReducer(poor,{type:'AUCTION_BID',id:'poor'})).toBe(poor)
 })
 it('NPC counterbids consume no player cash; folding awards no cards or revenue',()=>{
  const s=afterHours(start());s.business!.auction!.bidders.forEach(b=>b.ceiling=100000)
  const n=gameReducer(s,{type:'AUCTION_BID',id:'counter'});expect(n.cash).toBe(s.cash);expect(n.business?.auction?.status).toBe('active');expect(n.business?.auction?.leader).not.toBe('player')
  expect(gameReducer(n,{type:'AUCTION_BID',auctionId:s.business!.auction.id,round:0,id:'late-second-click'})).toBe(n)
  expect(gameReducer(n,{type:'AUCTION_FOLD',auctionId:'old-auction',round:1,id:'late-fold'})).toBe(n)
  const folded=gameReducer(n,{type:'AUCTION_FOLD',id:'fold'});expect(folded.business?.auction?.status).toBe('lost');expect(folded.cash).toBe(s.cash);expect(folded.cards).toHaveLength(0)
  expect(folded.revenue).toBe(s.revenue);expect(validateSave(JSON.parse(JSON.stringify(folded)))).toBe(true)
 })
 it('blocks auction bids and folds until manual batches and parallel retail customers both finish',()=>{
  const s=afterHours(start());s.business!.auction.bidders.forEach(b=>b.ceiling=0)
  const guest=(id:string):CounterCustomer=>({id,kind:'buy',customer:0,insight:1,scrutiny:.5,stage:'negotiating',attempts:0,rapport:0,chatted:false,offer:100,message:'看看卡牌',items:[{id:`${id}-1`,listingId:'first',status:'declined'},{id:`${id}-2`,listingId:'second',status:'pending'}],itemIndex:1})
  const manual=guest('manual'),retail=guest('retail')
  const done=(g:CounterCustomer):CounterCustomer=>({...g,stage:'resolved',result:'declined',items:g.items!.map(i=>({...i,status:'declined'}))})
  const busy:GameState={...s,reception:{...s.reception!,active:manual,retail}}
  const manualDone:GameState={...busy,reception:{...busy.reception!,active:done(manual)}}
  const lastRetailItem:GameState={...manualDone,reception:{...manualDone.reception!,retail:{...retail,stage:'resolved'}}}
  const waiting:GameState={...s,reception:{...s.reception!,retailQueue:[retail]}}
  for(const pending of [{...s,reception:undefined},busy,manualDone,lastRetailItem,waiting]){
   expect(gameReducer(pending,{type:'AUCTION_BID',id:'too-early'})).toBe(pending)
   expect(gameReducer(pending,{type:'AUCTION_FOLD',id:'too-early-fold'})).toBe(pending)
   expect(validateSave(JSON.parse(JSON.stringify(pending)))).toBe(true)
  }
  const closed:GameState={...manualDone,reception:{...manualDone.reception!,retail:done(retail)}}
  const won=gameReducer(closed,{type:'AUCTION_BID',id:'after-last-card'})
  expect(won.business!.auction.status).toBe('won')
  expect(won.cash).toBe(closed.cash-closed.business!.auction.currentBid-closed.business!.auction.increment)
  expect(won.cards.map(c=>c.uid)).toEqual(closed.business!.auction.cards.map(c=>c.uid))
  expect(validateSave(JSON.parse(JSON.stringify(won)))).toBe(true)
 })
 it('repair changes actual defect geometry and keeps a permanent paid history',()=>{
  const s={...start(),cards:[worn()]},fee=restorationFee(s.cards[0]);const before=assessCondition(conditionOf(s.cards[0])).grade
  const n=gameReducer(s,{type:'RESTORE_CARD',uid:'worn',roll:0,id:'repair'}),c=n.cards[0]
  expect(n.cash).toBe(s.cash-fee);expect(assessCondition(conditionOf(c)).grade).toBeGreaterThan(before);expect(c.condition?.defects[0].severity).toBe(2)
  expect(c.restoration?.[0]).toMatchObject({outcome:'improved',beforeGrade:before,fee});expect(validateSave(JSON.parse(JSON.stringify(n)))).toBe(true)
 })
 it('a failed repair can lower condition and is forbidden for graded or unavailable cards',()=>{
  const c={...worn(),condition:{version:1 as const,defects:[{...worn().condition.defects[0],kind:'scratch' as const,severity:1 as const}]}},s={...start(),cards:[c]}
  const n=gameReducer(s,{type:'RESTORE_CARD',uid:c.uid,roll:.99,id:'damage'});expect(assessCondition(conditionOf(n.cards[0])).grade).toBeLessThan(assessCondition(c.condition).grade)
  const graded={...s,cards:[{...c,grade:9}]};expect(gameReducer(graded,{type:'RESTORE_CARD',uid:c.uid,roll:0,id:'no'})).toBe(graded)
 })
 it('records neutral repairs, blocks a repeated transaction and caps attempts at three',()=>{
  let s:GameState={...start(),cards:[worn()]}
  for(let i=0;i<3;i++){
   const old=s;s=gameReducer(s,{type:'RESTORE_CARD',uid:'worn',roll:.7,id:`neutral-${i}`})
   expect(s.cards[0].condition).toEqual(old.cards[0].condition);expect(s.cash).toBe(old.cash-120-i*80)
   expect(s.cards[0].restoration?.at(-1)?.outcome).toBe('unchanged')
   expect(gameReducer(s,{type:'RESTORE_CARD',uid:'worn',roll:0,id:`neutral-${i}`})).toBe(s)
  }
  expect(s.cards[0].restoration).toHaveLength(3)
  expect(gameReducer(s,{type:'RESTORE_CARD',uid:'worn',roll:0,id:'fourth'})).toBe(s)
 })
 it('shares three daily repairs across cards and restores the quota only after next-day wages are paid',()=>{
  let s:GameState={...start(),cards:[worn(),{...worn(),uid:'second-worn'}]}
  for(const [i,uid] of ['worn','second-worn','worn'].entries())s=gameReducer(s,{type:'RESTORE_CARD',uid,roll:.7,id:`daily-${i}`})
  expect(s.cash).toBe(4560);expect(s.staff!.uses.restorer).toBe(3)
  expect(s.cards.map(c=>c.restoration?.length)).toEqual([2,1])
  expect(gameReducer(s,{type:'RESTORE_CARD',uid:'second-worn',roll:.7,id:'daily-fourth'})).toBe(s)
  const loaded=JSON.parse(JSON.stringify(s)) as GameState
  expect(validateSave(loaded)).toBe(true)
  expect(gameReducer(loaded,{type:'RESTORE_CARD',uid:'second-worn',roll:.7,id:'reload-fourth'})).toBe(loaded)
  const tomorrow=nextDay(loaded,'repair-next-day')
  expect(gameReducer(tomorrow,{type:'RESTORE_CARD',uid:'second-worn',roll:.7,id:'unpaid-repair'})).toBe(tomorrow)
  const prepared=gameReducer(tomorrow,{type:'PREPARE_BUSINESS',pool:[raw],rolls:[.5],id:'prepare-repair-day-2'})
  expect(prepared.cash).toBe(4380);expect(prepared.staff!.uses).toEqual({})
  expect(prepared.staff!.members[0].paidDay).toBe(2)
  expect(prepared.finance!.days.find(d=>d.day===2)!.expenses).toBe(180)
  expect(gameReducer(prepared,{type:'PREPARE_BUSINESS',pool:[raw],rolls:[.1],id:'reprepare-repair-day-2'})).toBe(prepared)
  const repaired=gameReducer(prepared,{type:'RESTORE_CARD',uid:'second-worn',roll:.7,id:'paid-next-day-repair'})
  expect(repaired.cash).toBe(4180);expect(repaired.staff!.uses.restorer).toBe(1)
  expect(repaired.cards[1].restoration).toHaveLength(2)
  expect(repaired.finance!.days.find(d=>d.day===2)!.expenses).toBe(380)
  expect(validateSave(JSON.parse(JSON.stringify(repaired)))).toBe(true)
 })
})

describe('agency grading and repaired-card rejection',()=>{
 it('unlocks agencies in increasing levels and rejects forged institution selections',()=>{
  expect(AGENCIES.map(a=>a.level)).toEqual([3,4,5,6,7]);const s={...start(),xp:3000,cards:[worn()]}
  expect(gameReducer(s,{type:'GRADE',assessment:{method:'manual',inspectedFaces:['front','back']},uid:'worn',agency:'PSA',roll:.99,id:'locked'})).toBe(s)
  expect(gameReducer(s,{type:'GRADE',assessment:{method:'manual',inspectedFaces:['front','back']},uid:'worn',agency:'fake' as 'PSA',roll:.99,id:'fake'})).toBe(s)
 })
 it('detects restored cards, returns the original card ungraded and keeps the grading fee',()=>{
  let s:GameState={...start(),cards:[worn()]};s=gameReducer(s,{type:'RESTORE_CARD',uid:'worn',roll:0,id:'repair'})
  const agency=AGENCIES[0],sent=gameReducer(s,{type:'GRADE',assessment:{method:'manual',inspectedFaces:['front','back']},uid:'worn',agency:agency.id,roll:0,id:'grade'}),n=awaitMail(sent)
  expect(n.cash).toBe(s.cash-agency.fee);expect(n.cards[0].grade).toBeUndefined();expect(n.cards[0].gradingHistory?.at(-1)).toMatchObject({status:'rejected',agency:agency.id,fee:agency.fee})
  expect(n.cards[0].restoration).toEqual(s.cards[0].restoration);expect(n.gradingJobs).toHaveLength(0)
 })
 it('legitimate grades still follow condition; undetected repairs keep history and selected institution',()=>{
  let s:GameState={...start(),cards:[worn()]};s=gameReducer(s,{type:'RESTORE_CARD',uid:'worn',roll:0,id:'repair'})
  const sent=gameReducer(s,{type:'GRADE',assessment:{method:'manual',inspectedFaces:['front','back']},uid:'worn',agency:'CCIC',roll:.99,id:'grade'}),n=awaitMail(sent)
  expect(n.cards[0].grade).toBe(assessCondition(conditionOf(s.cards[0])).grade);expect(n.cards[0].gradingAgency).toBe('CCIC');expect(n.cards[0].restoration).toBeDefined()
  expect(validateSave(JSON.parse(JSON.stringify(n)))).toBe(true)
 })
 it('rejects invalid restored and extended business records at the save boundary',()=>{
  const s=start();expect(validateSave({...s,business:{...s.business,events:[{multiplier:NaN}]}})).toBe(false)
  expect(validateSave({...s,cards:[{...worn(),restoration:[{id:'x',fee:-1}]}]})).toBe(false)
  for(const business of [null,{...s.business,offers:[null]},{...s.business,auction:{...s.business!.auction,bidders:[null,null,null]}}])expect(validateSave({...s,business})).toBe(false)
  expect(validateSave({...s,cards:[s.business!.offers[0].card]})).toBe(false)
 })
 it('keeps a BGS half-grade stable through saved pending work and final return',()=>{
  const card={...worn(),condition:{version:1 as const,defects:[{...worn().condition.defects[0],kind:'scratch' as const,severity:1 as const}]}}
  const s={...start(),cards:[card]};expect(agencyGrade(card,'BGS')).toBe(9.5);expect(agencyGrade(card,'PSA')).toBe(9)
  const sent=gameReducer(s,{type:'GRADE',assessment:{method:'manual',inspectedFaces:['front','back']},uid:'worn',agency:'BGS',roll:.99,id:'half'})
  const previous=globalThis.localStorage
  try{
   Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(key:string)=>key===SAVE_KEY?JSON.stringify(sent):null}})
   const restored=readSave().state;expect(restored.gradingJobs[0].grade).toBe(9.5)
   const finished=awaitMail(restored)
   expect(finished.cards[0]).toMatchObject({grade:9.5,gradingAgency:'BGS'})
   expect(validateSave(JSON.parse(JSON.stringify(finished)))).toBe(true)
  }finally{
   if(previous===undefined)Reflect.deleteProperty(globalThis,'localStorage');else Object.defineProperty(globalThis,'localStorage',{configurable:true,value:previous})
  }
 })
})
