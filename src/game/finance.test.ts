import { awaitMail } from './advance-mail-fixture'
import { withSingles } from './shelf-fixture'
import { describe, expect, it } from 'vitest'
import { createGame, gameReducer, ownCard } from './engine'
import { packProduct, STARTER_SET } from './catalog'
import { assetBreakdown, cardPriceSeries, getFinanceDays, syncFinance } from './finance'
import { validateSave } from './storage'
import type { Card, GameState } from './types'

const testPack = packProduct(STARTER_SET)
const raw: Card = { id:'SV8a-223', localId:'223', name:'イーブイex', setId:'SV8a', setName:'SV8a', language:'ja', image:'/images/eevee.webp', source:'TCGdex' }
const bare = (): GameState => ({ ...createGame(), stock:{}, listings:[], cash:10000, cards:[], finance:undefined })
const advance = (s:GameState,id='close') => gameReducer(s,{type:'NEXT_DAY',rolls:[0],id})

describe('financial snapshots and complete daily cashflow',()=>{
 it('values all owned stock, shelf cards and pending cards once, excluding consigned property',()=>{
  const c=ownCard(raw,'own',1), consigned=ownCard(raw,'npc',1),pending=ownCard(raw,'pending',1)
  const s={...bare(),stock:{[testPack.id]:{...testPack,quantity:2}},cards:[c],
   listings:[{id:'stock',kind:'product' as const,productId:testPack.id,name:'卡包',quantity:3,basePrice:testPack.basePrice,price:999},
    {id:'consign',kind:'card' as const,name:'寄售',card:consigned,quantity:1,basePrice:1,price:999,consignment:{owner:'顾客',commission:.2,expiresDay:4}}],
   gradingJobs:[{id:'job',card:pending,dueDay:2,grade:8}]}
  const assets=assetBreakdown(s)
  expect(assets.products).toBe(2*testPack.basePrice+3*testPack.basePrice)
  expect(assets.cards).toBe(c.value+pending.value)
  expect(assets.total).toBe(s.cash+assets.products+assets.cards)
 })
 it('keeps every expense after the activity feed rolls past 100 and closes the right day',()=>{
  let s:GameState={...bare(),cash:500000,supply:undefined}
  for(let i=0;i<120;i++)s=gameReducer(s,{type:'BUY',product:testPack,quantity:1,id:`buy-${i}`})
  const today=getFinanceDays(s).find(d=>d.day===1)!
  expect(s.ledger).toHaveLength(100);expect(today.entries).toHaveLength(120)
  expect(today.expenses).toBe(120*testPack.cost)
  const next=advance(s),closed=getFinanceDays(next).find(d=>d.day===1)!
  expect(closed.expenses).toBe(today.expenses);expect(next.history.at(-1)?.expenses).toBe(today.expenses)
  expect(closed.assets).toBe(assetBreakdown(s).total);expect(getFinanceDays(next).at(-1)?.expenses).toBe(0)
  expect(validateSave(JSON.parse(JSON.stringify(next)))).toBe(true)
 })
 it('counts a live sale once when closing and never repeats an action in the archive',()=>{
  const s=withSingles(),l=s.listings[0],visit={type:'CUSTOMER_VISIT' as const,listingId:l.id,customer:0,roll:0,id:'sale'}
  const sold=gameReducer(s,visit),replayed=gameReducer(sold,visit)
  expect(replayed).toBe(sold)
  const next=advance(sold),day=getFinanceDays(next).find(d=>d.day===1)!
  expect(day.income).toBe(next.history.at(-1)?.revenue)
  expect(day.entries.filter(e=>e.id==='sale-0')).toHaveLength(1)
  expect(day.entries.reduce((v,e)=>v+e.amount,0)).toBe(day.income-day.expenses)
 })
 it('records consignment commission as income and excludes its gross proceeds',()=>{
  const c=ownCard(raw,'npc',1),s={...bare(),listings:[{id:'npc-sale',kind:'card' as const,name:'寄售',card:c,quantity:1,basePrice:c.value,price:1000,consignment:{owner:'卖家',commission:.2,expiresDay:4}}]}
  const n=gameReducer(s,{type:'CUSTOMER_VISIT',listingId:'npc-sale',customer:0,roll:0,id:'commission'})
  expect(getFinanceDays(n).at(-1)?.income).toBe(200);expect(n.cash-s.cash).toBe(200)
 })
 it('migrates old reports as partial summaries without inventing historical assets',()=>{
  const s={...bare(),day:4,history:[{day:2,revenue:900,expenses:200,units:3,customers:4,graded:0}],ledger:[{id:'old',day:2,text:'旧进货',amount:-50,kind:'purchase' as const}]}
  const migrated=syncFinance(s),days=getFinanceDays(migrated),old=days.find(d=>d.day===2)!
  expect(old).toMatchObject({income:900,expenses:200,partial:true});expect(old.assets).toBeUndefined()
  expect(days.find(d=>d.day===3)).toBeUndefined();expect(days.at(-1)?.assets).toBe(10000)
  expect(syncFinance(migrated)).toEqual(migrated)
 })
})

describe('saved per-instance card prices',()=>{
 it('records observed prices, follows market expiry and preserves acquired-day gaps',()=>{
  const c=ownCard(raw,'price-card',1)
  let s=syncFinance({...bare(),day:3,cards:[c]})
  expect(cardPriceSeries(s.cards[0],s).map(p=>p.day)).toEqual([3])
  const n=gameReducer(s,{type:'PREPARE_BUSINESS',pool:[raw],rolls:[.1],id:'market'})
  s=syncFinance({...n, business:{...n.business!,events:[{id:'up',title:'上涨',description:'测试',target:{kind:'language',key:'ja',label:'日版'},multiplier:1.5,startDay:3,endDay:3}]}})
  expect(cardPriceSeries(s.cards[0],s)).toEqual([{day:3,value:Math.round(c.value*1.5)}])
  const next=advance(s);expect(next.cards[0].priceHistory).toEqual([{day:3,value:Math.round(c.value*1.5)},{day:4,value:c.value}])
  expect(validateSave(JSON.parse(JSON.stringify(next)))).toBe(true)
 })
 it('preserves price history when moving between collection, shelf and pending grading',()=>{
  let s=syncFinance({...bare(),xp:3000,revenue:3000,cards:[ownCard(raw,'transfer',1)]})
  s=gameReducer(s,{type:'LIST_CARD',uid:'transfer',price:2000,id:'list'})
  const history=s.listings[0].card!.priceHistory
  s=gameReducer(s,{type:'UNLIST',listingId:'list',id:'unlist'});expect(s.cards[0].priceHistory).toEqual(history)
  s=gameReducer(s,{type:'GRADE',assessment:{method:'manual',inspectedFaces:['front','back']},uid:'transfer',agency:'CCIC',roll:.99,id:'grade'})
  expect(s.gradingJobs[0].card.priceHistory).toEqual(history)
  const next=awaitMail(s);expect(next.cards[0].priceHistory).toHaveLength(8)
  expect(next.cards[0].priceHistory?.at(-1)?.value).toBe(next.cards[0].value)
 })
 it('rejects corrupt financial archives and unordered or nonfinite price samples',()=>{
  const s=syncFinance({...bare(),cards:[ownCard(raw,'validate',1)]})
  for(const finance of [null,{days:[null]},{days:[{day:1,income:-1,expenses:0,entries:[],partial:false}]}])expect(validateSave({...s,finance})).toBe(false)
  for(const priceHistory of [[{day:1,value:NaN}],[{day:2,value:10},{day:1,value:20}]])expect(validateSave({...s,cards:[{...s.cards[0],priceHistory}]})).toBe(false)
 })
})
