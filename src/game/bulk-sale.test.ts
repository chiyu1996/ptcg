import {describe, expect, it} from 'vitest'
import {bulkQuote} from './bulk-sale'
import {gameReducer, ownPackCard} from './engine'
import {withSingles} from './shelf-fixture'
import {gameStatistics} from './statistics'
import {parseSave,validateSave} from './storage'
import {transactionReceipts} from './transaction-feedback'
import type {GameState, OwnedCard} from './types'

const card=(uid:string,value=4):OwnedCard=>({
  ...ownPackCard({id:'test',setId:'SV8a',setName:'测试',localId:'01',language:'ja',name:'测试卡',rarity:'C',image:'/card.jpg',source:'test'},uid,1),
  value,costBasis:1.8,
})
function order(s:GameState,includeUnchecked=false,limit=10){
  const {rows,total}=bulkQuote(s,limit,s.cards,includeUnchecked)
  return {type:'SELL_LOW_CARDS' as const,limit,includeUnchecked,total,uids:rows.map(r=>r.card.uid),id:'sell'}
}

describe('one-click sale',()=>{
  it('uses a strict market limit and excludes slabs, shelf cards and known counterfeits',()=>{
    const s=withSingles()
    s.cards=[card('cheap',9),card('equal',10),{...card('slab'),grade:8},
      {...card('fake'),authenticity:{assessment:'counterfeit',counterfeit:true,quality:1}},
      {...card('pending'),authenticity:undefined},
      {...card('doubt'),authenticity:{assessment:'uncertain',counterfeit:true,quality:3}}]
    expect(order(s).uids).toEqual(['cheap'])
    expect(order(s,true).uids).toEqual(['pending','doubt','cheap'])
    expect(bulkQuote(s,100,[s.listings[0].card!],true).rows).toEqual([])
    for(const limit of [NaN,Infinity,-1,0,1.5,1000001])expect(order(s,true,limit).uids).toEqual([])
    const action=order(s)
    for(const uids of [['cheap','cheap'],['equal'],['pending'],['fake'],[],[s.listings[0].card!.uid]])
      expect(gameReducer(s,{...action,uids})).toBe(s)
    expect(gameReducer(s,{...action,total:9})).toBe(s)
    const next=gameReducer(s,action)
    expect(next.listings).toEqual(s.listings)
    expect(next.cards.map(c=>c.uid)).toEqual(['equal','slab','fake','pending','doubt'])
  })
  it('settles multiple batches once across a save boundary, keeping single-card records separate',()=>{
    const s=withSingles()
    s.cards=Array.from({length:27},(_,i)=>card(String(i),8))
    const a={...order(s),uids:['0','1'],total:8}
    const first=gameReducer(s,a)
    expect(gameReducer(first,a)).toBe(first)
    expect(transactionReceipts(s,first,a)).toMatchObject([{price:8,cost:3.6,gain:4.4,bulk:true}])
    const sold=gameReducer(first,{...order(first),id:'again'})
    expect(sold).toMatchObject({cash:s.cash+108,xp:21,revenue:108,dailyBulkSales:{units:27,revenue:108}})
    expect(sold.achievements).toMatchObject({bestSale:4,turnover:108,unlocked:{'turnover-100':1}})
    expect(gameStatistics(sold,'day',1,1)).toMatchObject({income:108,units:27,customers:0})
    const loaded=parseSave(JSON.stringify(sold)).state
    expect(validateSave({...loaded,dailyBulkSales:{units:0,revenue:108}})).toBe(false)
    const closed=gameReducer(loaded,{type:'NEXT_DAY',id:'close',rolls:[]})
    expect(closed.dailyBulkSales).toBeUndefined()
    expect(closed.history[0]).toMatchObject({units:27,revenue:108,customers:0})
    const after=parseSave(JSON.stringify(closed)).state
    expect(gameStatistics(after,'all',2,2)).toMatchObject({income:108,units:27,customers:0})
    expect(gameStatistics(after,'day',2,2).income).toBe(0)
  })
  it('returns exposed copies and counts only completed sales in costs and achievements',()=>{
    const s=withSingles()
    s.randomSeed='risk'
    s.cards=Array.from({length:24},(_,i)=>({...card('risk-'+i),authenticity:{counterfeit:true,quality:2,assessment:'unverified'}}))
    const action=order(s,true)
    const after=gameReducer(s,action)
    const caught=after.cards.length,sold=s.cards.length-caught
    expect(caught).toBeGreaterThan(0)
    expect(sold).toBeGreaterThan(0)
    expect(after.cards.every(c=>c.authenticity?.assessment==='counterfeit')).toBe(true)
    expect(after.achievements).toMatchObject({passed:sold,caught,turnover:2*sold})
    expect(after.xp).toBe(Math.floor(2*sold/5))
    expect(order(after,true).uids).toEqual([])
    expect(transactionReceipts(s,after,action)).toMatchObject([{price:sold*2,cost:expect.closeTo(sold*1.8),gain:expect.closeTo(sold*.2)}])
    expect(validateSave(after)).toBe(true)
    const allCaught={...action,uids:after.cards.map(c=>c.uid),total:2*caught}
    const none=gameReducer(s,allCaught)
    expect(transactionReceipts(s,none,allCaught)).toMatchObject([{price:0,cost:0,gain:0}])
    expect(none.cash).toBe(s.cash)
  })
  it('keeps missing legacy costs unknown',()=>{
    const s=withSingles()
    s.cards=[card('new'),{...card('old'),costBasis:undefined}]
    const action=order(s)
    expect(transactionReceipts(s,gameReducer(s,action),action)[0]).toMatchObject({price:4,cost:undefined,gain:undefined})
  })
  it('offers half the market quote, gives priority to cheap cards and enforces the daily budget across reloads',()=>{
    const s=withSingles()
    s.cards=[card('rare',1040),card('high',998),card('lowest',1),card('valuable',201)]
    const quote=bulkQuote(s,2000,s.cards,false)
    expect(quote).toMatchObject({budget:600,available:600,total:600,experience:120,marketTotal:1200,deferred:1})
    expect(quote.rows.map(r=>r.price)).toEqual([1,100,499])
    const action=order(s,false,2000)
    expect(gameReducer(s,{...action,uids:s.cards.map(c=>c.uid),total:1120})).toBe(s)
    const sold=gameReducer(s,action)
    expect(sold.cards.map(c=>c.uid)).toEqual(['rare'])
    expect(sold.xp).toBe(120)
    const loaded=parseSave(JSON.stringify(sold)).state
    expect(bulkQuote(loaded,2000,loaded.cards,false)).toMatchObject({available:0,total:0,deferred:1})
    const tomorrow=gameReducer(loaded,{type:'NEXT_DAY',id:'close',rolls:[]})
    expect(bulkQuote(tomorrow,2000,tomorrow.cards,false)).toMatchObject({available:600,total:520,deferred:0})
    expect(bulkQuote({...tomorrow,premises:{tier:2,movedDay:2}},2000,tomorrow.cards,false).budget).toBe(900)
  })
  it('can keep one copy of each eligible print, preferring a genuine copy and respecting filters',()=>{
    const s=withSingles()
    s.cards=[{...card('unchecked'),authenticity:undefined},card('real'),card('extra'),
      {...card('other'),setId:'S12a'},{...card('another'),id:'002'}]
    const quote=bulkQuote(s,10,s.cards,true,true)
    expect(quote.kept).toBe(3)
    expect(quote.rows.map(r=>r.card.uid)).toEqual(['unchecked','extra'])
    expect(bulkQuote(s,10,s.cards.slice(2),true,true).rows).toEqual([])
    expect(bulkQuote(s,10,s.cards,false,true).rows.map(r=>r.card.uid)).toEqual(['extra'])
    expect(order(s,true).uids).toHaveLength(5)
  })
  it('does not round away experience from small separate batches',()=>{
    const s=withSingles()
    s.cards=[card('first',4),card('second',6)]
    const first=gameReducer(s,order(s,false,5))
    expect(first.xp).toBe(0)
    expect(bulkQuote(first,10,first.cards,false).experience).toBe(1)
    const second=gameReducer(first,{...order(first),id:'again'})
    expect(second.xp).toBe(1)
  })
})
