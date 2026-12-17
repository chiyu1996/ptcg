import { describe, expect, it } from 'vitest'
import { createGame, gameReducer } from './engine'
import { ownerOf } from './owner'
import { counterfeitSurrenderPrice, exposedSellerOffer, hasMoreCards, REPORT_REPUTATION_GAIN } from './reception'
import { readSave, SAVE_KEY, validateSave } from './storage'
import type { GameAction, GameState } from './types'

const raw={id:'SV8a-200',localId:'200',name:'测试宝可梦',image:'/images/eevee.webp',setId:'SV8a',setName:'太晶庆典',language:'ja' as const,source:'TCGdex',rarity:'SAR'}
let sequence=0
const act=(s:GameState,type:'APPRAISE_CARD'|'CONFRONT_SELLER'|'REPORT_SELLER'|'COUNTER_ACCEPT'|'STAFF_CHECKOUT'|'NEXT_CARD'|'NEXT_CUSTOMER'|'RETAIL_TICK')=>gameReducer(s,{type,id:`fake-seller-${sequence++}`,...(type==='APPRAISE_CARD'?{uid:s.business!.offers.find(o=>o.id===s.reception!.active!.offerId)!.card.uid}:{})} as GameAction)
function seller(){
  let s=gameReducer(createGame(),{type:'PREPARE_BUSINESS',pool:[raw],rolls:[.5,.6,.7],id:`fake-prepare-${sequence++}`})
  s.owner={...ownerOf(s),appraisalXp:120}
  s.business!.events=[]
  const first=s.business!.offers.find(o=>o.kind==='sell')!,batch=s.business!.offers.filter(o=>o.visitId===first.visitId)
  first.card={...first.card,authenticity:{counterfeit:true,quality:1,assessment:'unverified'}}
  s.reception={day:1,completed:[],queue:[{id:'fake-seller',kind:'sell',customer:0,insight:2,scrutiny:.9,wallet:500,offerId:first.id,items:batch.map(o=>({id:o.id,offerId:o.id,card:o.card,status:'pending'}))}],retailQueue:[],retailCompleted:[]}
  s=act(s,'NEXT_CUSTOMER');return gameReducer(s,{type:'SEAT_CUSTOMER',id:`fake-seat-${sequence++}`})
}
const identified=()=>act(seller(),'APPRAISE_CARD')
const admitted=()=>act(identified(),'CONFRONT_SELLER')
const roundtrip=(s:GameState)=>{
  const before=globalThis.localStorage
  try{Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(key:string)=>key===SAVE_KEY?JSON.stringify(s):null,setItem:()=>undefined}});return readSave().state}
  finally{if(before===undefined)Reflect.deleteProperty(globalThis,'localStorage');else Object.defineProperty(globalThis,'localStorage',{configurable:true,value:before})}
}

describe('confronting and reporting a counterfeit seller',()=>{
  it('requires a confirmed fake from the current seller, with no premature arrest or hidden provenance leak',()=>{
    const s=seller();expect(exposedSellerOffer(s)).toBeUndefined()
    expect(act(s,'CONFRONT_SELLER')).toBe(s);expect(act(s,'REPORT_SELLER')).toBe(s)
    const known=act(s,'APPRAISE_CARD');expect(exposedSellerOffer(known)).toBeDefined();expect(act(known,'REPORT_SELLER')).toBe(known)
    const offer=known.business!.offers.find(o=>o.id===known.reception!.active!.offerId)!
    for(const authenticity of [{counterfeit:false,quality:1 as const,assessment:'genuine' as const},{counterfeit:true,quality:3 as const,assessment:'uncertain' as const},{counterfeit:true,quality:1 as const,assessment:'genuine' as const,certified:true}]){
      const other={...known,business:{...known.business!,offers:known.business!.offers.map(o=>o.id===offer.id?{...o,card:{...o.card,authenticity}}:o)}}
      expect(act(other,'CONFRONT_SELLER')).toBe(other);expect(act(other,'REPORT_SELLER')).toBe(other)
    }
    const consign={...known,reception:{...known.reception!,active:{...known.reception!.active!,kind:'consign' as const}}}
    expect(act(consign,'CONFRONT_SELLER')).toBe(consign)
    const buyer={...known,reception:{...known.reception!,active:{...known.reception!.active!,kind:'buy' as const}}}
    expect(act(buyer,'CONFRONT_SELLER')).toBe(buyer);expect(act(buyer,'REPORT_SELLER')).toBe(buyer)
    const expired={...known,business:{...known.business!,offers:known.business!.offers.map(o=>o.id===offer.id?{...o,expiresDay:0}:o)}}
    expect(act(expired,'CONFRONT_SELLER')).toBe(expired);expect(act(expired,'REPORT_SELLER')).toBe(expired)
  })
  it('makes one fixed concession at no more than 10 percent of the genuine value and preserves it on reload',()=>{
    const s=identified(),n=act(s,'CONFRONT_SELLER'),offer=exposedSellerOffer(n)!
    expect(offer.counterfeitPrice).toBe(25);expect(offer.counterfeitPrice).toBeLessThanOrEqual(offer.asking)
    expect(n.reception!.active!.offer).toBe(25);expect(n.reception!.active!.message).toContain('别报警')
    expect([n.cash,ownerOf(n).stamina,ownerOf(n).reputation]).toEqual([s.cash,ownerOf(s).stamina,ownerOf(s).reputation])
    expect(act(n,'CONFRONT_SELLER')).toBe(n);expect(validateSave(n)).toBe(true)
    const loaded=roundtrip(n);expect(exposedSellerOffer(loaded)!.counterfeitPrice).toBe(25)
    expect(loaded.reception!.active).toMatchObject({id:n.reception!.active!.id,stage:'negotiating',offer:25,message:n.reception!.active!.message,wallet:n.reception!.active!.wallet,items:n.reception!.active!.items});expect(loaded.cash).toBe(n.cash)
  })
  it('purchases just the current known fake once, with correct money, ownership, wallet and stamina',()=>{
    const s=admitted(),offer=exposedSellerOffer(s)!,n=act(s,'COUNTER_ACCEPT')
    expect(n.cash).toBe(s.cash-25);expect(n.cards.at(-1)?.uid).toBe(offer.card.uid)
    expect(n.cards.at(-1)?.authenticity).toMatchObject({counterfeit:true,assessment:'counterfeit'})
    expect(n.reception!.active).toMatchObject({result:'bought',amount:-25,wallet:525})
    expect(ownerOf(n).stamina).toBe(ownerOf(s).stamina);expect(ownerOf(n).reputation).toBe(ownerOf(s).reputation)
    expect([n.xp,n.revenue]).toEqual([s.xp,s.revenue]);expect(n.ledger[0]).toMatchObject({kind:'purchase',amount:-25})
    expect(n.business!.offers.find(o=>o.id===offer.id)!.status).toBe('accepted');expect(hasMoreCards(n.reception!.active)).toBe(true)
    expect(act(n,'COUNTER_ACCEPT')).toBe(n);expect(act(n,'REPORT_SELLER')).toBe(n);expect(validateSave(n)).toBe(true)
  })
  it('blocks unaffordable purchases but lets exhausted owners settle or call the police',()=>{
    const s=admitted(),poor={...s,cash:24},tired={...s,owner:{...ownerOf(s),stamina:1}}
    expect(act(poor,'COUNTER_ACCEPT')).toBe(poor)
    const paid=act(tired,'COUNTER_ACCEPT');expect(paid.reception!.active!.result).toBe('bought');expect(ownerOf(paid).stamina).toBe(1);expect(paid.cash).toBe(tired.cash-25)
    expect(act(tired,'REPORT_SELLER').reception!.active!.result).toBe('reported')
    expect(gameReducer(s,{type:'COUNTER_OFFER',price:26,id:'try-price-change'})).toBe(s)
  })
  it('rounds low-value concessions down to zero so the promised price cap is never exceeded',()=>{
    const s=identified(),offer=exposedSellerOffer(s)!
    offer.card.value=8;expect(counterfeitSurrenderPrice(s,offer.card,offer.asking)).toBe(0)
    const n=act(s,'CONFRONT_SELLER'),taken=act(n,'COUNTER_ACCEPT')
    expect(exposedSellerOffer(n)!.counterfeitPrice).toBe(0);expect(taken.cash).toBe(s.cash)
    expect(taken.cards.at(-1)?.uid).toBe(offer.card.uid);expect(taken.reception!.active!.result).toBe('bought')
    expect(validateSave(taken)).toBe(true)
  })
  it('arrests the seller, closes all remaining cards, awards reputation once and never buys or confiscates owned stock',()=>{
    const s=admitted(),n=act(s,'REPORT_SELLER')
    expect(n.reception!.active).toMatchObject({stage:'resolved',result:'reported',amount:0,autoHandled:false})
    expect(n.reception!.active!.items!.every(i=>i.status==='reported')).toBe(true);expect(hasMoreCards(n.reception!.active)).toBe(false)
    const ids=s.reception!.active!.items!.map(i=>i.offerId)
    expect(n.business!.offers.filter(o=>ids.includes(o.id)).every(o=>o.status==='declined')).toBe(true)
    expect([n.cash,n.cards,n.listings,n.xp,n.revenue]).toEqual([s.cash,s.cards,s.listings,s.xp,s.revenue])
    expect(ownerOf(n).reputation).toBe(ownerOf(s).reputation+REPORT_REPUTATION_GAIN);expect(ownerOf(n).stamina).toBe(ownerOf(s).stamina)
    expect(n.ledger[0]).toMatchObject({kind:'incident',amount:0});expect(n.ledger[0].text).toContain('报警')
    expect(act(n,'REPORT_SELLER')).toBe(n);expect(act(n,'COUNTER_ACCEPT')).toBe(n);expect(validateSave(n)).toBe(true)
    const loaded=roundtrip(n);expect(loaded.reception!.active!.result).toBe('reported');expect(ownerOf(loaded).reputation).toBe(ownerOf(n).reputation)
    expect(act(loaded,'REPORT_SELLER')).toBe(loaded);expect(act(n,'NEXT_CUSTOMER').reception!.active).toBeUndefined()
  })
  it('retains a previous purchase from the batch and caps reputation at 100',()=>{
    let s=identified();s=act(act(s,'CONFRONT_SELLER'),'COUNTER_ACCEPT');const owned=s.cards.at(-1)!
    s=act(s,'NEXT_CARD');const next=s.business!.offers.find(o=>o.id===s.reception!.active!.offerId)!
    next.card={...next.card,authenticity:{counterfeit:true,quality:1,assessment:'counterfeit',checkedLevel:1}}
    s={...s,owner:{...ownerOf(s),reputation:98}};s=act(s,'CONFRONT_SELLER');const cash=s.cash,n=act(s,'REPORT_SELLER')
    expect(ownerOf(n).reputation).toBe(100);expect(n.cash).toBe(cash);expect(n.cards).toContainEqual(owned)
    expect(n.reception!.active!.items![0]).toMatchObject({status:'bought',amount:-25})
    expect(n.reception!.active!.items!.slice(1).every(i=>i.status==='reported')).toBe(true)
    expect(validateSave(n)).toBe(true)
  })
  it('stops automatic purchase of an identified fake and transfers a cashier-lane seller to the owner',()=>{
    const s=identified();s.staff={day:1,highPriceThreshold:1000,uses:{},members:[{role:'cashier',name:'收银员',hiredDay:1,paidDay:1}]}
    expect(act(s,'STAFF_CHECKOUT')).toBe(s)
    const deal=act(s,'CONFRONT_SELLER');expect(act(deal,'STAFF_CHECKOUT')).toBe(deal)
    const lane={...deal,reception:{...deal.reception!,active:undefined,retail:deal.reception!.active}}
    const transfer=act(lane,'RETAIL_TICK');expect(transfer.reception!.retail).toBeUndefined()
    expect(transfer.reception!.queue[0].id).toBe('fake-seller')
    const owner=act(transfer,'NEXT_CUSTOMER');expect(owner.reception!.active!.offer).toBe(25);expect(exposedSellerOffer(owner)!.counterfeitPrice).toBe(25)
  })
  it('rejects malformed saved concession fields',()=>{
    const s=admitted(),offer=exposedSellerOffer(s)!
    for(const price of [-1,.5,NaN,offer.asking+1]){
      const bad={...s,business:{...s.business!,offers:s.business!.offers.map(o=>o.id===offer.id?{...o,counterfeitPrice:price}:o)}}
      expect(validateSave(bad)).toBe(false)
    }
  })
})
