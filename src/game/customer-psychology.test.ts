import { describe, expect, it } from 'vitest'
import { createGame, gameReducer, ownPackCard } from './engine'
import { counterCeiling, prepareReception } from './reception'
import { collectorMultiplier, customerDetectionChance, migrateCustomerPsychology, negotiationLimit, newCustomerPsychology, psychologyOf, validCustomerPsychology } from './customer-psychology'
import { prepareShoppingBasket } from './shopping'
import { parseSave, validateSave } from './storage'
import { syncFinance } from './finance'
import type { CounterCustomer, CustomerPsychology, GameState } from './types'

const traits = (extra: Partial<CustomerPsychology> = {}): CustomerPsychology => ({ version:1, greed:3, impatient:false, ...extra })
const raw = {id:'SV8a-001',localId:'001',name:'ピカチュウex',rarity:'SAR',image:'/images/eevee.webp',setId:'SV8a',setName:'太晶庆典',language:'ja' as const,source:'TCGdex'}
let sequence=0
const act=(s:GameState,type:'COUNTER_ACCEPT'|'CHAT_CUSTOMER'|'NEXT_CARD'|'STAFF_CHECKOUT'|'PREPARE_RECEPTION')=>gameReducer(s,{type,id:`psych-${sequence++}`})
const bid=(s:GameState,price:number)=>gameReducer(s,{type:'COUNTER_OFFER',price,id:`psych-${sequence++}`})
function buyer(extra: Partial<CustomerPsychology> = {}) {
 const s=createGame(),card={...ownPackCard(raw,'psych-card',1),value:100,priceHistory:[{day:1,value:100}]}
 s.listings=[{id:'psych-listing',kind:'card',card,name:card.name,quantity:1,price:80,basePrice:100}]
 const guest:CounterCustomer={id:'psych-guest',kind:'buy',customer:1,insight:3,scrutiny:.999,wallet:500,listingId:'psych-listing',stage:'negotiating',attempts:0,rapport:0,chatted:false,offer:80,message:'看看这张卡。',psychology:traits(extra),basketReady:true,itemIndex:0,items:[{id:'psych-item',listingId:'psych-listing',card,status:'pending'}]}
 s.reception={day:1,active:guest,queue:[],completed:[],retailQueue:[],retailCompleted:[]}
 return syncFinance(s)
}
function seller(greed:number,kind:'sell'|'consign'='sell') {
 const s=buyer({greed}),card=s.listings[0].card!
 s.business={day:1,events:[],offers:[{id:'psych-offer',seller:'卖家',kind,card,asking:120,minimum:80,status:'open',attempts:0,expiresDay:1}],auction:{id:'psych-auction',title:'拍卖',clue:'',cards:[],bidders:[],currentBid:10,increment:10,leader:'',round:0,status:'lost',log:[]}}
 s.listings=[];Object.assign(s.reception!.active!,{kind,offerId:'psych-offer',listingId:undefined,offer:120})
 return s
}

describe('saved customer psychology and real bargaining behavior',()=>{
 it('generates stable, independent traits once for every new manual and cashier visitor',()=>{
  const s=gameReducer(createGame(),{type:'PREPARE_BUSINESS',pool:[raw],rolls:[.5],id:'psych-business'});s.reception=undefined
  const first=prepareReception(s),r=first.reception!,guests=[...r.queue,...(r.retailQueue??[])]
  expect(guests.every(g=>validCustomerPsychology(g.psychology)&&!!g.psychology)).toBe(true)
  expect(prepareReception(first)).toBe(first);expect(validateSave(first)).toBe(true)
  expect(parseSave(JSON.stringify(first)).state.reception).toEqual(first.reception)
  const draws=Array.from({length:100},(_,i)=>newCustomerPsychology({...buyer().reception!.active!,id:`person-${i}`},[raw]))
  expect(new Set(draws.map(p=>p.greed)).size).toBe(5);expect(draws.some(p=>p.impatient)&&draws.some(p=>!p.impatient)).toBe(true)
  expect(draws.some(p=>p.favorite==='皮卡丘')&&draws.some(p=>!p.favorite)).toBe(true)
  const g=buyer().reception!.active!;expect(newCustomerPsychology(g,[raw])).toEqual(newCustomerPsychology(structuredClone(g),[raw]))
 })
 it('migrates waiting old visitors while preserving an old active price, patience, wallet and financial history',()=>{
  const s=buyer();delete s.reception!.active!.psychology
  s.reception!.active!.attempts=2;s.reception!.queue=[{id:'old-waiter',kind:'buy',customer:1,insight:4,scrutiny:.6,wallet:456}]
  const n=migrateCustomerPsychology(s)
  expect(n.reception!.active).toEqual({...s.reception!.active,psychology:traits()});expect(n.reception!.queue[0].psychology).toBeDefined()
  expect(n.cash).toBe(s.cash);expect(n.processed).toBe(s.processed);expect(n.listings).toBe(s.listings);expect(migrateCustomerPsychology(n)).toBe(n)
 })
 it('keeps real daily customer IDs diverse, reproducible and independent between save seeds',()=>{
  const daily=(seed:string)=>Array.from({length:60},(_,i)=>{
   const day=i+1,s=buyer()
   s.day=day;s.randomSeed=seed;s.business={...seller(3).business!,day,offers:[]};s.reception=undefined
   return prepareReception(s).reception!.queue.filter(g=>g.kind==='buy')
  }).flat()
  const guests=daily('distribution-save-a'),traits=guests.map(g=>g.psychology!)
  const collectors=traits.filter(p=>p.favorite).length/traits.length
  const greedy=traits.filter(p=>p.greed>=4).length/traits.length
  expect(guests.length).toBeGreaterThan(300)
  expect(collectors).toBeGreaterThan(.32);expect(collectors).toBeLessThan(.48)
  expect(greedy).toBeGreaterThan(.12);expect(greedy).toBeLessThan(.28)
  expect(traits.filter(p=>p.favorite).every(p=>p.favorite==='皮卡丘')).toBe(true)
  expect(daily('distribution-save-a')).toEqual(guests)
  expect(daily('distribution-save-b').map(g=>g.psychology)).not.toEqual(traits)
 })
 it('rejects malformed personality fields without rejecting legacy saves',()=>{
  const s=buyer();expect(validateSave(s)).toBe(true)
  for(const bad of [null,{...traits(),greed:6},{...traits(),greed:1.5},{...traits(),impatient:'yes'},{...traits(),favorite:'made-up'},{...traits(),version:2}]){
   const rawSave=structuredClone(s);rawSave.reception!.active!.psychology=bad as CustomerPsychology
   expect(validateSave(rawSave)).toBe(false);expect(()=>parseSave(JSON.stringify(rawSave))).toThrow('存档格式')
  }
  delete s.reception!.active!.psychology;expect(validateSave(s)).toBe(true)
 })
 it('makes a greedy buyer reject the same price a generous buyer accepts, without exceeding their ceiling',()=>{
  const generous=buyer({greed:1}),greedy=buyer({greed:5})
  expect(counterCeiling(generous,generous.reception!.active!)).toBeGreaterThan(counterCeiling(greedy,greedy.reception!.active!))
  expect(bid(generous,100).reception!.active!.result).toBe('sold')
  const refused=bid(greedy,100);expect(refused.cash).toBe(greedy.cash);expect(refused.reception!.active!.stage).toBe('negotiating')
  expect(refused.reception!.active!.offer).toBeLessThanOrEqual(counterCeiling(refused,refused.reception!.active!))
 })
 it.each(['sell','consign'] as const)('gives a greedy %s visitor a higher floor, and chat still helps',kind=>{
  const generous=seller(1,kind),greedy=seller(5,kind)
  expect(bid(generous,80).reception!.active!.result).toBe(kind==='sell'?'bought':'consigned')
  expect(bid(greedy,80).reception!.active!.stage).toBe('negotiating')
  expect(bid(act(greedy,'CHAT_CUSTOMER'),84).reception!.active!.result).toBe(kind==='sell'?'bought':'consigned')
 })
 it('allows collectors to pay an extra premium only on their actual favorite Pokemon',()=>{
  const normal=buyer(),collector=buyer({favorite:'皮卡丘'})
  expect(bid(normal,150).reception!.active!.result).toBeUndefined()
  const sold=bid(collector,150);expect(sold.reception!.active!.result).toBe('sold');expect(sold.cash-collector.cash).toBe(150);expect(sold.reception!.active!.wallet).toBe(350)
  expect(collectorMultiplier(collector.reception!.active!,{name:'サトシのピカチュウ'})).toBe(1.6)
  expect(collectorMultiplier(collector.reception!.active!,{name:'Pikachu Fan Club'})).toBe(1)
  expect(collectorMultiplier(collector.reception!.active!,{name:'イーブイex'})).toBe(1)
  expect(collectorMultiplier(collector.reception!.active!)).toBe(1)
 })
 it('attracts more collectors in larger venues and prioritizes matching graded cards in the tower',()=>{
  const s=buyer({favorite:'皮卡丘'}),g={...s.reception!.active!,items:undefined,listingId:undefined,basketReady:undefined}
  const count=(tier:number)=>Array.from({length:200},(_,i)=>newCustomerPsychology({...g,id:'collector-'+i},[raw],'location-test',tier)).filter(p=>p.favorite).length
  expect(count(1)).toBeLessThan(count(3))
  expect(count(3)).toBeLessThan(count(7))
  s.reception!.active=undefined
  s.premises={tier:5,movedDay:1}
  s.listings.push({...s.listings[0],id:'graded',card:{...s.listings[0].card!,uid:'graded-card',grade:9,gradingAgency:'CCIC'}})
  for(let i=0;i<10;i++)expect(prepareShoppingBasket(s,{...g,id:'visitor-'+i}).items![0].listingId).toBe('graded')
  expect(prepareShoppingBasket(s,{...g,wallet:0}).items).toEqual([])
 })
 it('does not turn collector enthusiasm into unlimited money or duplicated payments',()=>{
  const s=buyer({favorite:'皮卡丘'});s.reception!.active!.wallet=120
  expect(counterCeiling(s,s.reception!.active!)).toBe(120)
  const rejected=bid(s,121);expect(rejected.cash).toBe(s.cash);expect(rejected.reception!.active!.offer).toBeLessThanOrEqual(120)
  const action={type:'COUNTER_OFFER' as const,price:120,id:'psych-exact-payment'},paid=gameReducer(s,action)
  expect(paid.reception!.active!.wallet).toBe(0);expect(paid.cash-s.cash).toBe(120);expect(gameReducer(paid,action)).toBe(paid);expect(validateSave(paid)).toBe(true)
 })
 it('prefers affordable favorite cards when choosing a new basket, while keeping existing reservations',()=>{
  const s=buyer({favorite:'皮卡丘'}),g={...s.reception!.active!,items:undefined,listingId:undefined,basketReady:undefined};s.reception!.active=undefined
  s.listings.unshift({...s.listings[0],id:'other-card',card:{...s.listings[0].card!,uid:'other-uid',name:'イーブイex'}})
  const basket=prepareShoppingBasket(s,g);expect(basket.items![0].listingId).toBe('psych-listing')
  expect(basket.items!.reduce((n,i)=>n+s.listings.find(l=>l.id===i.listingId)!.price,0)).toBeLessThanOrEqual(g.wallet!)
 })
 it('holds an impatient customer at their final offer after two refusals, without money or stock changing',()=>{
  const s=buyer({impatient:true}),first=bid(s,250),second=bid(first,250)
  expect(first.reception!.active).toMatchObject({stage:'negotiating',attempts:1})
  expect(second.reception!.active).toMatchObject({stage:'negotiating',finalOffer:true,attempts:2})
  expect(second.cash).toBe(s.cash);expect(second.listings).toEqual(s.listings);expect(bid(second,80)).toBe(second)
  expect(bid(bid(buyer(),250),250).reception!.active!.stage).toBe('negotiating')
  expect(negotiationLimit(s.reception!.active!,5)).toBe(2)
 })
 it('keeps the same personality across every card and after refreshing a rejected offer',()=>{
  const s=buyer({impatient:true,favorite:'皮卡丘'}),card=s.listings[0].card!
  s.listings.push({...s.listings[0],id:'next-listing',card:{...card,uid:'next-card'}})
  s.reception!.active!.items=[{id:'first',listingId:'psych-listing',status:'pending'},{id:'second',listingId:'next-listing',status:'pending'}]
  s.reception!.active!.itemIndex=0;s.reception!.active!.basketReady=true
  const paid=act(s,'COUNTER_ACCEPT'),next=act(paid,'NEXT_CARD'),rejected=bid(next,250)
  expect(next.reception!.active!.psychology).toEqual(s.reception!.active!.psychology)
  const loaded=parseSave(JSON.stringify(rejected)).state
  expect(loaded.reception!.active!.attempts).toBe(1);expect(loaded.reception!.active!.psychology).toEqual(s.reception!.active!.psychology)
 })
 it('uses the displayed ability in real fake-card detection and respects certified cards',()=>{
  const s=buyer(),card=s.listings[0].card!;card.authenticity={counterfeit:true,quality:1,assessment:'unverified'}
  s.reception!.active!.scrutiny=.5;s.reception!.active!.insight=1
  expect(customerDetectionChance(s.reception!.active!,1)).toBeLessThan(.5);expect(act(s,'COUNTER_ACCEPT').reception!.active!.result).toBe('sold')
  const expert=structuredClone(s);expert.reception!.active!.insight=5
  expect(act(expert,'COUNTER_ACCEPT').reception!.active!.result).toBe('exposed')
  expert.listings[0].card!.authenticity={counterfeit:true,quality:1,assessment:'genuine',certified:true}
  expect(act(expert,'COUNTER_ACCEPT').reception!.active!.result).toBe('sold')
 })
 it('applies the same buyer ceiling when a cashier handles a greedy customer',()=>{
  const s=buyer({greed:5});s.listings[0].price=100;s.reception!.active!.offer=100
  s.staff={day:1,highPriceThreshold:300,uses:{},members:[{role:'cashier',name:'员工',hiredDay:1,paidDay:1}]}
  const n=act(s,'STAFF_CHECKOUT');expect(n.cash).toBe(s.cash);expect(n.reception!.active!.stage).toBe('negotiating');expect(n.reception!.active!.offer).toBeLessThan(100)
  expect(psychologyOf(n.reception!.active!)).toEqual(traits({greed:5}))
 })
})
