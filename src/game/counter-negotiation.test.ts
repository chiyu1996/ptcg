import { describe, expect, it } from 'vitest'
import { createGame, gameReducer, ownPackCard } from './engine'
import { counterAcceptanceProblem, counterCeiling } from './reception'
import { ownerOf } from './owner'
import { parseSave, validateSave } from './storage'
import { syncFinance } from './finance'
import type { CounterCustomer, GameState } from './types'

const raw={id:'SV8a-001',localId:'001',name:'イーブイex',rarity:'SAR',image:'/images/eevee.webp',setId:'SV8a',setName:'太晶庆典',language:'ja' as const,source:'TCGdex'}
let seq=0
const bid=(s:GameState,price=250)=>gameReducer(s,{type:'COUNTER_OFFER',price,id:`bargain-${seq++}`})
const act=(s:GameState,type:'COUNTER_ACCEPT'|'CHAT_CUSTOMER'|'DECLINE_CARD'|'NEXT_CARD'|'NEXT_CUSTOMER'|'STAFF_CHECKOUT')=>gameReducer(s,{type,id:`bargain-${seq++}`})
function fixture(kind:'buy'|'sell'|'consign'='buy',impatient=false){
 const s=gameReducer(createGame(),{type:'PREPARE_BUSINESS',pool:[raw],rolls:[.5],id:'bargain-business'}),card={...ownPackCard(raw,'bargain-card',1),value:100,priceHistory:[{day:1,value:100}]}
 s.listings=kind==='buy'?[{id:'bargain-shelf',kind:'card',card,name:card.name,quantity:1,price:80,basePrice:100}]:[]
 s.business={...s.business!,events:[],offers:kind==='buy'?[]:[{id:'bargain-offer',seller:'夏野',kind,card,asking:120,minimum:80,status:'open',attempts:0,expiresDay:1}]}
 const guest:CounterCustomer={id:'bargain-guest',kind,customer:1,insight:3,scrutiny:.999,wallet:500,basketReady:true,listingId:kind==='buy'?'bargain-shelf':undefined,offerId:kind==='buy'?undefined:'bargain-offer',stage:'negotiating',attempts:0,rapport:0,chatted:false,offer:kind==='buy'?80:120,message:'谈谈价格吧。',psychology:{version:1,greed:3,impatient},itemIndex:0,items:[{id:'bargain-item',card,status:'pending',...(kind==='buy'?{listingId:'bargain-shelf'}:{offerId:'bargain-offer'})}]}
 s.reception={day:1,active:guest,queue:[],completed:[],retailQueue:[],retailCompleted:[]}
 return syncFinance(s)
}
const final=(s:GameState,price=s.reception!.active!.kind==='buy'?120:1)=>{
 for(let i=0;i<3&&!s.reception!.active!.finalOffer;i++)s=bid(s,price)
 return s
}

describe('separate player bids and final customer offers',()=>{
 it.each(['buy','sell','consign'] as const)('accepts %s deals without stamina cost at any remaining energy',kind=>{
  for(const stamina of [0,1,57,100]){
   const s=fixture(kind);s.owner={...ownerOf(s),stamina}
   const n=act(s,'COUNTER_ACCEPT')
   expect(n.reception!.active!.result).toBe(kind==='buy'?'sold':kind==='sell'?'bought':'consigned')
   expect(ownerOf(n).stamina).toBe(stamina)
  }
 })
 it('allows one free chat with zero stamina but cannot bargain without energy',()=>{
  const s=fixture();s.owner={...ownerOf(s),stamina:0}
  const n=act(s,'CHAT_CUSTOMER')
  expect(n.reception!.active!.chatted).toBe(true);expect(ownerOf(n).stamina).toBe(0)
  expect(ownerOf(n).conversationXp).toBe(ownerOf(s).conversationXp+4)
  expect(act(n,'CHAT_CUSTOMER')).toBe(n);expect(bid(n)).toBe(n)
 })
 it.each(['buy','sell','consign'] as const)('can close a %s deal after the final haggle uses the last stamina',kind=>{
  const s=fixture(kind);s.owner={...ownerOf(s),stamina:18}
  const n=final(s);expect(ownerOf(n).stamina).toBe(0)
  expect(n.reception!.active!.finalOffer).toBe(true)
  expect(counterAcceptanceProblem(n)).toBeUndefined()
  const paid=act(n,'COUNTER_ACCEPT')
  expect(paid.reception!.active!.result).toBe(kind==='buy'?'sold':kind==='sell'?'bought':'consigned')
  expect(ownerOf(paid).stamina).toBe(0);expect(validateSave(paid)).toBe(true)
  expect(act(paid,'COUNTER_ACCEPT')).toBe(paid)
 })
 it('explains financial restrictions and allows the same final price after funds are restored',()=>{
  const n=final(fixture('sell'));n.cash=79
  expect(counterAcceptanceProblem(n)).toContain('还差 ¥1')
  expect(act(n,'COUNTER_ACCEPT')).toBe(n)
  n.cash=80;expect(counterAcceptanceProblem(n)).toBeUndefined()
  expect(act(n,'COUNTER_ACCEPT').cash).toBe(0)
  const buyer=final(fixture());buyer.reception!.active!.wallet=1
  expect(counterAcceptanceProblem(buyer)).toContain('顾客预算不足')
  const contract=final(fixture());contract.listings[0].consignment={owner:'委托人',commission:.2,expiresDay:4,agreedPrice:999}
  expect(counterAcceptanceProblem(contract)).toContain('低于寄售基准')
 })
 it('saves the player demand while buyers progressively raise only their own bid',()=>{
  const s=fixture(),first=bid(s),second=bid(first)
  expect(first.reception!.active).toMatchObject({playerOffer:250,attempts:1,stage:'negotiating'})
  expect(second.reception!.active).toMatchObject({playerOffer:250,attempts:2,stage:'negotiating'})
  expect(first.reception!.active!.offer).toBeGreaterThan(80)
  expect(second.reception!.active!.offer).toBeGreaterThan(first.reception!.active!.offer)
  expect(second.reception!.active!.offer).toBeLessThanOrEqual(counterCeiling(s,s.reception!.active!))
  expect(second.cash).toBe(s.cash);expect(second.listings).toEqual(s.listings)
  expect(parseSave(JSON.stringify(second)).state.reception!.active).toMatchObject({playerOffer:250,attempts:2})
 })
 it('keeps the last firm bid waiting, cannot be haggled again, and pays only on explicit acceptance',()=>{
  const s=fixture(),n=final(s),g=n.reception!.active!
  expect(g).toMatchObject({stage:'negotiating',attempts:3,finalOffer:true,playerOffer:120})
  expect(g.offer).toBe(counterCeiling(s,s.reception!.active!));expect(g.result).toBeUndefined()
  expect(n.cash).toBe(s.cash);expect(n.customerVisits).toEqual(s.customerVisits)
  expect(ownerOf(n).stamina).toBe(82)
  expect(bid(n,999)).toBe(n);expect(bid(n,g.offer)).toBe(n);expect(act(n,'CHAT_CUSTOMER')).toBe(n);expect(act(n,'NEXT_CUSTOMER')).toBe(n)
  const loaded=parseSave(JSON.stringify(n)).state,paid=act(loaded,'COUNTER_ACCEPT')
  expect(paid.cash-s.cash).toBe(g.offer);expect(paid.reception!.active!.wallet).toBe(500-g.offer)
  expect(paid.reception!.active!.result).toBe('sold');expect(ownerOf(paid).stamina).toBe(82)
  const replay={...paid,processed:[]};expect(act(replay,'COUNTER_ACCEPT')).toBe(replay)
 })
 it.each(['sell','consign'] as const)('lowers %s quotes independently and lets the player accept the final price',kind=>{
  const s=fixture(kind,true),first=bid(s,1),n=bid(first,1)
  expect(first.reception!.active!.offer).toBeLessThan(120);expect(first.reception!.active!.playerOffer).toBe(1)
  expect(n.reception!.active).toMatchObject({finalOffer:true,attempts:2,offer:80,playerOffer:1})
  expect(n.business!.offers[0].status).toBe('open');expect(n.cards).toHaveLength(0)
  expect(n.listings).toHaveLength(0);expect(n.cash).toBe(s.cash)
  const paid=act(n,'COUNTER_ACCEPT')
  expect(paid.reception!.active!.result).toBe(kind==='sell'?'bought':'consigned')
  if(kind==='sell'){expect(paid.cash).toBe(s.cash-80);expect(paid.cards).toHaveLength(1)}
  else{expect(paid.cash).toBe(s.cash);expect(paid.listings[0].consignment!.agreedPrice).toBe(80)}
  expect(validateSave(paid)).toBe(true)
 })
 it('lets the player decline the final offer and starts the next card with fresh patience and no old draft',()=>{
  const s=fixture('buy',true),card={...s.listings[0].card!,uid:'second-card'}
  s.listings.push({...s.listings[0],id:'second-shelf',card})
  s.reception!.active!.items!.push({id:'second-item',listingId:'second-shelf',card,status:'pending'})
  const n=final(s),declined=act(n,'DECLINE_CARD'),next=act(declined,'NEXT_CARD')
  expect(declined.cash).toBe(s.cash);expect(declined.listings).toEqual(s.listings)
  expect(next.reception!.active).toMatchObject({id:'bargain-guest',itemIndex:1,attempts:0,stage:'negotiating'})
  expect(next.reception!.active!.finalOffer).toBeUndefined();expect(next.reception!.active!.playerOffer).toBeUndefined()
  expect(validateSave(next)).toBe(true)
 })
 it('keeps wallet, store cash, consignment minimum and authenticity checks at final checkout',()=>{
  const n=final(fixture());n.reception!.active!.wallet=n.reception!.active!.offer-1
  expect(act(n,'COUNTER_ACCEPT')).toBe(n)
  const poor=final(fixture('sell'));poor.cash=79;expect(act(poor,'COUNTER_ACCEPT')).toBe(poor)
  const contract=fixture();contract.listings[0].consignment={owner:'委托人',commission:.2,expiresDay:4,agreedPrice:150}
  const firm=final(contract);expect(firm.reception!.active!.offer).toBeLessThan(150);expect(act(firm,'COUNTER_ACCEPT')).toBe(firm)
  const fake=final(fixture());fake.listings[0].card!.authenticity={counterfeit:true,quality:1,assessment:'unverified'};fake.reception!.active!.scrutiny=0
  const exposed=act(fake,'COUNTER_ACCEPT');expect(exposed.reception!.active!.result).toBe('exposed');expect(exposed.cash).toBe(fake.cash);expect(exposed.listings).toHaveLength(1)
 })
 it('honors a firm customer commitment when another transaction changes store reputation',()=>{
  const n=final(fixture()),price=n.reception!.active!.offer
  n.owner={...ownerOf(n),reputation:0}
  expect(counterCeiling(n,n.reception!.active!)).toBeLessThan(price)
  expect(act(n,'COUNTER_ACCEPT').cash-n.cash).toBe(price)
 })
 it('honors any valid customer counteroffer even when the current hidden ceiling is lower',()=>{
  const s=fixture(),n=bid(s,120),price=n.reception!.active!.offer
  expect(n.reception!.active!.finalOffer).toBeUndefined()
  n.owner={...ownerOf(n),reputation:0,stamina:0}
  expect(counterCeiling(n,n.reception!.active!)).toBeLessThan(price)
  const loaded=parseSave(JSON.stringify(n)).state
  expect(counterAcceptanceProblem(loaded)).toBeUndefined()
  const paid=act(loaded,'COUNTER_ACCEPT')
  expect(paid.cash-loaded.cash).toBe(price)
  expect(paid.reception!.active!.result).toBe('sold')
  expect(ownerOf(paid).stamina).toBe(0)
 })
 it('responds to demands above a buyer wallet and still settles the final quote exactly once',()=>{
  const s=fixture('buy',true);s.reception!.active!.wallet=90
  s.owner={...ownerOf(s),stamina:12}
  const first=bid(s,1_000_000),firm=bid(first,1_000_000)
  expect(first.reception!.active!.attempts).toBe(1)
  expect(first.reception!.active!.playerOffer).toBe(1_000_000)
  expect(firm.reception!.active).toMatchObject({finalOffer:true,offer:84})
  expect(bid(bid(s,110),110).reception!.active).toMatchObject({finalOffer:true,offer:90})
  expect(firm.cash).toBe(s.cash);expect(firm.listings).toEqual(s.listings)
  expect(ownerOf(firm).stamina).toBe(0)
  expect(counterAcceptanceProblem(firm)).toBeUndefined()
  const paid=act(firm,'COUNTER_ACCEPT')
  expect(paid.cash-s.cash).toBe(84);expect(paid.reception!.active!.wallet).toBe(6)
  expect(paid.listings).toHaveLength(0)
  expect(act(paid,'COUNTER_ACCEPT')).toBe(paid)
 })
 it('keeps a one-yuan card deal actionable when integer rounding cannot improve the offer',()=>{
  const s=fixture('buy',true)
  Object.assign(s.listings[0],{price:1,basePrice:1,card:{...s.listings[0].card!,value:1}})
  s.reception!.active!.offer=1;s.reception!.active!.wallet=1
  const firm=bid(bid(s,10),10)
  expect(firm.reception!.active).toMatchObject({finalOffer:true,offer:1})
  expect(counterAcceptanceProblem(firm)).toBeUndefined()
  expect(act(firm,'COUNTER_ACCEPT').cash-s.cash).toBe(1)
 })
 it('lets cashiers accept eligible firm prices without further bargaining or player stamina cost',()=>{
  const n=final(fixture());n.staff={day:1,highPriceThreshold:100,uses:{},members:[{role:'cashier',name:'小林',hiredDay:1,paidDay:1}]}
  expect(act(n,'STAFF_CHECKOUT')).toBe(n)
  n.staff.highPriceThreshold=300;const paid=act(n,'STAFF_CHECKOUT')
  expect(paid.cash-n.cash).toBe(n.reception!.active!.offer);expect(ownerOf(paid).stamina).toBe(ownerOf(n).stamina)
 })
 it('rejects invalid saved price fields while retaining compatibility with old customers',()=>{
  const s=fixture();expect(validateSave(s)).toBe(true)
  for(const fields of [{playerOffer:0},{playerOffer:NaN},{playerOffer:'250'},{finalOffer:'true'},{finalOffer:true,attempts:0},{finalOffer:true,attempts:2,stage:'arriving'}]){
   const bad=structuredClone(s);Object.assign(bad.reception!.active!,fields);expect(validateSave(bad)).toBe(false)
  }
  expect(validateSave(final(s))).toBe(true)
 })
})
