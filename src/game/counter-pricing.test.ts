import { describe, expect, it } from 'vitest'
import { createGame, ownPackCard } from './engine'
import { adjustCounterQuote, MAX_COUNTER_QUOTE, recommendedSaleQuote } from './counter-pricing'
import { gradedCardValue } from './valuation'
import type { AgencyId, Listing } from './types'

const raw={id:'SV8a-223',localId:'223',name:'イーブイex',image:'/images/eevee.webp',setId:'SV8a',setName:'太晶庆典',language:'ja' as const,source:'TCGdex',rarity:'SAR'}
const listing=():Listing=>{const card=ownPackCard(raw,'quote-eevee',1);return{id:'quote-listing',kind:'card',card,name:card.name,quantity:1,price:777,basePrice:card.value}}

describe('counter sale quote helpers',()=>{
  it('adjusts the current quote by ten percent, with whole-yuan boundaries and safe empty inputs',()=>{
    expect(adjustCounterQuote(100,10)).toBe(110)
    expect(adjustCounterQuote(110,-10)).toBe(99)
    expect(adjustCounterQuote(625,10)).toBe(688)
    expect(adjustCounterQuote(625,-10)).toBe(563)
    expect(adjustCounterQuote(1,-10)).toBe(1)
    expect(adjustCounterQuote(MAX_COUNTER_QUOTE,10)).toBe(MAX_COUNTER_QUOTE)
    for(const value of [0,-5,NaN,Infinity])expect(adjustCounterQuote(value,10)).toBe(1)
  })
  it('uses circulation prices for ungraded cards and applies current market events once',()=>{
    const s=createGame(),a=listing(),b=listing()
    a.card!.condition={version:1,defects:[]};b.card!.condition={version:1,defects:[{id:'dent',kind:'dent',face:'front',severity:3,x:50,y:50,size:3,angle:0}]}
    a.card!.value=1
    expect(recommendedSaleQuote(a,s)).toEqual({price:625,basis:'未评级流通价 · 当前行情'})
    expect(recommendedSaleQuote(b,s).price).toBe(625)
    const prepared={...s,business:{day:1,events:[{id:'quote-event',title:'热潮',description:'',target:{kind:'set' as const,key:'SV8a',label:'太晶庆典'},multiplier:1.2,startDay:1,endDay:2}],offers:[],auction:{id:'a',title:'',clue:'',cards:[],bidders:[],currentBid:1,increment:1,leader:'',round:0,status:'lost' as const,log:[]}}}
    expect(recommendedSaleQuote(a,prepared).price).toBe(750)
    expect(recommendedSaleQuote(a,{...prepared,day:3}).price).toBe(625)
  })
  it('calculates graded recommendations from the actual grade and agency rather than a stale stored value',()=>{
    const s=createGame()
    for(const agency of ['CCIC','PCG','CGC','BGS','PSA'] as AgencyId[])for(const grade of [6,8,9,9.5,10]){
      const l=listing();l.card={...l.card!,grade,gradingAgency:agency,value:1}
      expect(recommendedSaleQuote(l,s)).toEqual({price:gradedCardValue(l.card,grade,agency),basis:`${agency} ${grade} 分 · 当前行情`})
    }
    const l=listing();l.card={...l.card!,grade:10,gradingAgency:'PSA'}
    expect(recommendedSaleQuote(l,s).price).toBe(1875)
  })
  it('quotes counterfeits as genuine without changing or revealing their saved authenticity',()=>{
    const s=createGame(),l=listing();l.card!.authenticity={counterfeit:true,quality:1,assessment:'counterfeit'}
    const before=structuredClone(l)
    expect(recommendedSaleQuote(l,s).price).toBe(625)
    expect(l).toEqual(before)
    l.card!.authenticity={counterfeit:true,quality:3,assessment:'genuine',certified:true};l.card!.grade=10;l.card!.gradingAgency='PSA'
    expect(recommendedSaleQuote(l,s).price).toBe(1875)
  })
  it('recommends market value above the consignment floor',()=>{
    const s=createGame(),before=structuredClone(s)
    const l={...listing(),price:777,consignment:{owner:'小林',commission:.2,expiresDay:3,agreedPrice:500}}
    expect(recommendedSaleQuote(l,s)).toEqual({price:625,basis:'未评级流通价 · 当前行情 · 不低于寄售基准'})
    expect(recommendedSaleQuote({...l,consignment:{...l.consignment,agreedPrice:900}},s).price).toBe(900)
    expect(recommendedSaleQuote({...l,consignment:{owner:'小林',commission:.2,expiresDay:3}},s).price).toBe(777)
    expect(s).toEqual(before)
  })
})
