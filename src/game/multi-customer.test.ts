import { awaitMail } from './advance-mail-fixture'
import { describe, expect, it } from 'vitest'
import { createGame, gameReducer, ownCard, quickBasket } from './engine'
import { transactionReceipts } from './transaction-feedback'
import { ownerOf } from './owner'
import { prepareReception, tradeRevision } from './reception'
import { validateSave } from './storage'
import type { GameState } from './types'

const raw={id:'SV8a-1',localId:'1',name:'测试卡',image:'/images/eevee.webp',setId:'SV8a',setName:'太晶庆典',language:'ja' as const,source:'TCGdex'}
function twoCards(wallet=1000):GameState {
  const state=createGame(),cards=[ownCard(raw,'batch-a',1),ownCard(raw,'batch-b',1)]
  state.listings=cards.map((card,i)=>({id:`shelf-${i}`,kind:'card',card,name:card.name,quantity:1,price:100,basePrice:100}))
  state.reception={day:1,queue:[{id:'batch-guest',kind:'buy',customer:1,insight:1,scrutiny:.999,wallet,items:cards.map((card,i)=>({id:`item-${i}`,listingId:`shelf-${i}`,card,status:'pending'}))}],completed:[]}
  state.business={day:1,events:[],offers:[],auction:{id:'a',title:'真品',clue:'',cards:[],bidders:[],currentBid:10,increment:10,leader:'',round:0,status:'lost',log:[]}}
  return gameReducer(gameReducer(state,{type:'NEXT_CUSTOMER',id:'arrive'}),{type:'SEAT_CUSTOMER',id:'seat'})
}
describe('multi-card visits and provenance',()=>{
  it('can accept an inexpensive basket atomically without losing individual sales or charging twice',()=>{
    const s=twoCards()
    s.business!.auction=gameReducer(createGame(),{type:'PREPARE_BUSINESS',pool:[raw],rolls:[.5],id:'setup'}).business!.auction
    for(const listing of s.listings){
      listing.price=10
      listing.card!.authenticity={assessment:'genuine',counterfeit:false,quality:1}
    }
    const quote=quickBasket(s)!
    expect(quote.count).toBe(2)
    const action={type:'CHECKOUT_BASKET' as const,expectedTrade:tradeRevision(s.reception!.active!),total:quote.total,id:'checkout'}
    expect(gameReducer(s,{...action,total:quote.total+1})).toBe(s)
    expect(gameReducer(s,{...action,expectedTrade:'stale'})).toBe(s)
    const result=gameReducer(s,action)
    expect(result.listings).toHaveLength(0)
    expect(result.customerVisits).toHaveLength(2)
    expect(result.cash-s.cash).toBe(quote.total)
    expect(result.achievements?.turnover).toBe(quote.total)
    expect(result.reception?.active?.wallet).toBe(1000-quote.total)
    expect(transactionReceipts(s,result,action)).toMatchObject([{price:quote.total}])
    expect(validateSave(result)).toBe(true)
    expect(gameReducer(result,action)).toBe(result)
    s.listings[1].price=31
    expect(quickBasket(s)).toBeUndefined()
    s.listings[1].price=20
    s.listings[1].card!.authenticity=undefined
    expect(gameReducer(s,action)).toBe(s)
  })
  it('adds guide visitors even when the base crowd has reached its limit',()=>{
    const base=gameReducer(createGame(),{type:'PREPARE_BUSINESS',pool:[raw],rolls:[.5],id:'crowd'});base.xp=60000;base.owner={...ownerOf(base),reputation:100};base.reception=undefined
    const plain=prepareReception(base),guided=prepareReception({...base,staff:{day:1,highPriceThreshold:300,uses:{},members:[{role:'guide',name:'导购',hiredDay:1,paidDay:1}]}})
    expect(guided.reception!.queue.length).toBe(plain.reception!.queue.length+2)
    expect(validateSave(JSON.parse(JSON.stringify(guided)))).toBe(true)
  })
  it('settles one card at a time and keeps the same guest and remaining wallet',()=>{
    const s=twoCards(),n=gameReducer(s,{type:'COUNTER_ACCEPT',id:'one'})
    expect(n.listings).toHaveLength(1);expect(n.reception!.active!.wallet).toBeLessThan(1000)
    expect(n.reception!.active!.items![0].status).toBe('sold');expect(n.reception!.active!.items![1].status).toBe('pending')
    expect(gameReducer(n,{type:'NEXT_CUSTOMER',id:'skip'})).toBe(n)
    const next=gameReducer(n,{type:'NEXT_CARD',id:'next-card'})
    expect(next.reception!.active!.id).toBe('batch-guest');expect(next.reception!.active!.listingId).toBe('shelf-1')
    const done=gameReducer(next,{type:'COUNTER_ACCEPT',id:'two'})
    expect(done.listings).toHaveLength(0);expect(done.customerVisits).toHaveLength(2)
  })
  it('does not accept a sale exceeding the saved customer wallet',()=>{
    const s=twoCards(10)
    expect(gameReducer(s,{type:'COUNTER_OFFER',price:80,id:'too-rich'})).toBe(s)
  })
  it('moves past expired seller offers without buying or charging twice',()=>{
    const state=twoCards()
    const card=state.listings[0].card!
    const offer={id:'available',kind:'sell' as const,seller:'小石',card,asking:50,minimum:30,status:'open' as const,attempts:0,expiresDay:1}
    state.business!.offers=[{...offer,id:'expired',expiresDay:0},offer]
    state.reception!.active={...state.reception!.active!,kind:'sell',stage:'resolved',result:'declined',offerId:'first',items:[
      {id:'first',offerId:'first',status:'declined'},
      {id:'expired',offerId:'expired',status:'pending'},
      {id:'available',offerId:'available',status:'pending'},
    ]}
    const next=gameReducer(state,{type:'NEXT_CARD',id:'next-available'})
    expect(next.reception!.active).toMatchObject({stage:'negotiating',kind:'sell',itemIndex:2,offerId:'available',offer:50})
    expect(next.reception!.active!.items!.map(i=>i.status)).toEqual(['declined','empty','pending'])
    expect(next.cash).toBe(state.cash)
    expect(gameReducer(next,{type:'NEXT_CARD',id:'extra-advance'})).toBe(next)
    const paid=gameReducer(next,{type:'COUNTER_ACCEPT',id:'accept-once'})
    expect(paid.cash).toBe(state.cash-50)
    expect(gameReducer(paid,{type:'COUNTER_ACCEPT',id:'accept-again'})).toBe(paid)
  })
  it('declines the current card while preserving the remainder for the same guest',()=>{
    const s=twoCards(),n=gameReducer(s,{type:'DECLINE_CARD',id:'decline-one'})
    expect(n.listings).toHaveLength(2);expect(n.reception!.active!.items![0].status).toBe('declined')
    expect(gameReducer(n,{type:'NEXT_CARD',id:'next'}).reception!.active!.listingId).toBe('shelf-1')
  })
  it('deducts reputation when a known counterfeit escapes buyer detection',()=>{
    const s=twoCards(),card=s.listings[0].card!
    card.authenticity={counterfeit:true,quality:1,assessment:'counterfeit'}
    const n=gameReducer(s,{type:'COUNTER_ACCEPT',id:'imitation'})
    expect(n.cash).toBeGreaterThan(s.cash);expect(ownerOf(n).reputation).toBeLessThan(ownerOf(s).reputation)
  })
  it('confiscates a rejected fake rather than returning it to inventory',()=>{
    const s=twoCards();s.xp=60000;s.revenue=60000;s.cards=[{...ownCard(raw,'confiscate',1),authenticity:{counterfeit:true,quality:3,assessment:'unverified'}}]
    const sent=gameReducer(s,{type:'GRADE',assessment:{method:'manual',inspectedFaces:['front','back']},uid:'confiscate',agency:'CCIC',roll:0,id:'send'})
    const next=awaitMail(sent)
    expect(next.cards.some(c=>c.uid==='confiscate')).toBe(false);expect(next.confiscated?.at(-1)?.uid).toBe('confiscate')
    expect(next.cash).toBe(s.cash-180)
  })
  it('preserves the hidden provenance of a fake that passes certification and still penalizes resale',()=>{
    const s=twoCards();s.xp=60000;s.revenue=60000;s.cards=[{...ownCard(raw,'pass-fake',1),authenticity:{counterfeit:true,quality:3,assessment:'unverified',forged:true}}]
    const sent=gameReducer(s,{type:'GRADE',assessment:{method:'manual',inspectedFaces:['front','back']},uid:'pass-fake',agency:'CCIC',roll:.9999,id:'send'})
    const next=awaitMail(sent)
    const certified=next.cards.find(c=>c.uid==='pass-fake')!
    expect(certified?.authenticity).toMatchObject({counterfeit:true,certified:true,assessment:'genuine'})
    const b=twoCards();b.listings[0].card=certified;b.reception!.active!.scrutiny=0
    const sold=gameReducer(b,{type:'COUNTER_ACCEPT',id:'resell'})
    expect(sold.reception!.active!.result).toBe('sold');expect(ownerOf(sold).reputation).toBeLessThan(ownerOf(b).reputation)
  })
})
