import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { BLIND_TIERS, blindPoolOptions, validBlindPool } from './after-hours'
import { createGame, gameReducer } from './engine'
import { CURATED_PACKS } from './pack-catalog'
import { cardRarityLabel } from './pull-rates'
import { tradeRevision } from './reception'
import { buyerNeedsStock } from './shopping'
import { validateSave } from './storage'
import { transactionReceipts } from './transaction-feedback'
import type { Card, GameState, QueuedCustomer, SetResponse } from './types'
import { ownCard } from './valuation'

const sets=CURATED_PACKS.flatMap(({id})=>(JSON.parse(readFileSync(new URL(`../../public/data/ja-${id}.json`,import.meta.url),'utf8')) as SetResponse).cards)
const shop=():GameState=>({...createGame(),xp:1000,cash:1_000_000,randomSeed:'replay-test',businessOpenedDay:1})

it('prepares every tier from the shipped market sets, and draws exactly the previewed instance on replay',()=>{
  const s=shop()
  const closed={...s,businessClosedDay:1,reception:{day:1,completed:[],queue:[]}}
  const ready=gameReducer(closed,{type:'PREPARE_BLIND_POOL',pool:sets,rolls:[],id:'prepare'})
  expect(blindPoolOptions(sets)).toHaveLength(7)
  for(const tier of BLIND_TIERS){
    const night=gameReducer(ready,{type:'SELECT_BLIND_TIER',pool:sets,poolId:ready.blindPool!.id,tier:tier.id,id:'select'})
    const pool=night.blindPool!
    expect(pool.tier).toBe(tier.id)
    expect(validBlindPool(pool,()=>true)).toBe(true)
    expect(pool.cards.every(c=>tier.codes.split(' / ').includes(cardRarityLabel(c).replace(/档$/,'')))).toBe(true)
    expect(new Set(pool.cards.slice(96).map(c=>c.id)).size).toBe(4)
    const draw=(roll:number)=>gameReducer(night,{type:'DRAW_BLIND_BOX',poolId:pool.id,expectedDrawCount:0,roll,id:'wheel-'+roll})
    const a=draw(.01),b=draw(.99)
    const selected=pool.cards.find(c=>c.uid===a.blindPool!.drawn[0])!
    expect(a.cards.at(-1)).toMatchObject({...selected,costBasis:pool.price})
    expect(b.cards).toEqual(a.cards)
    expect(a.cash).toBe(night.cash-pool.price)
    expect(validateSave(a)).toBe(true)
  }
})

it('takes a single from the seller through inspection, purchase, listing, sale and the next customer',()=>{
  const raw:Card={id:'shop-1',localId:'1',setId:'shop',setName:'shop',name:'单卡',image:'/images/eevee.webp',source:'local',language:'ja',rarity:'C'}
  const card=ownCard(raw,'same-instance',1)
  card.value=100
  card.authenticity={counterfeit:false,quality:1,assessment:'unverified'}
  const s=gameReducer(shop(),{type:'PREPARE_BUSINESS',pool:[raw],rolls:[],id:'day'})
  s.business!.offers=[{id:'offer',seller:'来客',kind:'sell',card,asking:40,minimum:35,status:'open',attempts:0,expiresDay:1}]
  s.business!.events=[]
  s.listings=[]
  const buyer=(id:string):QueuedCustomer=>({id,kind:'buy',customer:1,insight:2,scrutiny:.99,wallet:200,items:[{id:id+'-item',listingId:'shelf',status:'pending'}]})
  s.reception={day:1,completed:[],queue:[
    {id:'seller',kind:'sell',customer:0,insight:1,scrutiny:.5,offerId:'offer',items:[{id:'offered',status:'pending',offerId:'offer',card}]},
    buyer('one'),buyer('two'),
  ]}
  const enter=(state:GameState,id:string)=>gameReducer(gameReducer(state,{type:'NEXT_CUSTOMER',id:id+'-enter'}),{type:'SEAT_CUSTOMER',id:id+'-sit'})
  expect(gameReducer(s,{type:'APPRAISE_CARD',uid:card.uid,id:'too-early'})).toBe(s)
  const seen=gameReducer(enter(s,'seller'),{type:'APPRAISE_CARD',uid:card.uid,id:'inspect'})
  expect(seen.owner!.stamina).toBe(s.owner!.stamina-8)
  expect(gameReducer(seen,{type:'APPRAISE_CARD',uid:card.uid,id:'recheck'})).toBe(seen)
  const accept={type:'COUNTER_ACCEPT' as const,id:'acquire',expectedTrade:tradeRevision(seen.reception!.active!)}
  const bought=gameReducer(seen,accept)
  expect(transactionReceipts(seen,bought,accept)).toHaveLength(0)
  expect(bought.cards[0]).toMatchObject({uid:card.uid,costBasis:40,authenticity:{assessment:'genuine'}})
  const listed=gameReducer(bought,{type:'LIST_CARD',uid:card.uid,price:70,id:'shelf'})
  const ready=enter(listed,'one')
  expect(gameReducer(ready,{type:'UNLIST',listingId:'shelf',id:'reserved'})).toBe(ready)
  expect(gameReducer(ready,{...accept,id:'delayed-seller-click'})).toBe(ready)
  const sale={type:'COUNTER_ACCEPT' as const,id:'sale',expectedTrade:tradeRevision(ready.reception!.active!)}
  const sold=gameReducer(ready,sale)
  expect(transactionReceipts(ready,sold,sale)).toMatchObject([{price:70,cost:40,gain:30}])
  expect(sold.cash).toBe(s.cash+30)
  expect(gameReducer(sold,{...sale,id:'repeat'})).toBe(sold)
  const waiting=enter(sold,'two')
  expect(buyerNeedsStock(waiting,waiting.reception!.active)).toBe(true)
  expect(waiting.listings).toHaveLength(0)
  expect(waiting.cards).toHaveLength(0)
  const night=gameReducer(waiting,{type:'CLOSE_BUSINESS',id:'close'})
  const tomorrow=gameReducer(night,{type:'NEXT_DAY',id:'report',rolls:[]})
  expect(tomorrow.day).toBe(2)
  expect(tomorrow.cash).toBe(s.cash+30)
  expect(validateSave(tomorrow)).toBe(true)
})

