import {expect,it} from 'vitest'
import {createGame,gameReducer} from './engine'
import {parseSave} from './storage'
import {assetBreakdown} from './finance'
import {gameStatistics} from './statistics'
import {withSingles} from './shelf-fixture'
import {recommendationChoices} from './shopping'
import {estimatedAgencyGrade} from './business'
import type {GameState,QueuedCustomer} from './types'

const next=(s:GameState)=>gameReducer(s,{type:'NEXT_DAY',rolls:[],id:'day-'+s.day})
const save=(s:GameState)=>parseSave(JSON.stringify(s)).state
const store=():GameState=>({...createGame(),cash:2000,xp:7000,revenue:7000,premises:{tier:3,movedDay:1}})

it('keeps overdue loan and rent in net assets, without charging interest twice',()=>{
  const loan=gameReducer(store(),{type:'BORROW',amount:1000,id:'loan'})
  expect(gameStatistics(loan,'day',1,1).categories).toMatchObject([{id:'bank-expenses',amount:50}])
  let s:GameState={...loan,cash:300,stock:{}}
  while(s.day<8)s=save(next(s))
  expect(s.bank?.loan).toMatchObject({remaining:750,due:8})
  expect(assetBreakdown(s)).toMatchObject({loan:750,rent:900,total:-1650,cash:0})
  const funded={...s,cash:2000}
  expect(gameReducer(funded,{type:'INVEST',id:'blocked',amount:1000})).toBe(funded)
  const paid=save(next(funded))
  expect(paid.bank?.loan).toBeUndefined()
  expect(paid.cash).toBe(1250)
  expect(assetBreakdown(paid).total).toBe(assetBreakdown(funded).total)
  expect(gameStatistics(paid,'all',9,9)).toMatchObject({expenses:50,income:0})
  expect(gameReducer(loan,{type:'REPAY',id:'early'}).cash).toBe(1950)
})

it('uses a fixed return on day three and never books principal as revenue',()=>{
  const s=gameReducer(store(),{type:'INVEST',amount:1000,id:'invest'})
  expect(assetBreakdown(s).total).toBe(assetBreakdown(store()).total)
  const day3=next(next(s))
  expect(day3.bank?.investment?.due).toBe(4)
  const settled=next(save(day3)),profit=settled.bank!.lastReturn!.profit
  expect(Math.abs(profit)).toBeLessThanOrEqual(200)
  expect(settled.cash).toBe(2000+profit)
  expect(settled.revenue).toBe(s.revenue)
  expect(next(day3).bank).toEqual(settled.bank)
  expect(next(save(settled)).cash).toBe(settled.cash)
  expect(gameStatistics(settled,'day',4,4).net).toBe(profit)
})

it('leaves recommendations with the owner, reserving the chosen card against the cashier',()=>{
  const source=withSingles(1)
  source.randomSeed='two-lanes'
  source.xp=3000
  const staff=gameReducer(source,{type:'HIRE_STAFF',role:'cashier',id:'hire'})
  const s=gameReducer(staff,{type:'PREPARE_BUSINESS',pool:[source.listings[0].card!],rolls:[],id:'prepare'})
  const r=s.reception!
  const advice=r.queue.find(g=>g.requestsAdvice)!
  expect(advice).toBeDefined()
  expect(r.retailQueue?.some(g=>g.requestsAdvice)).toBe(false)
  r.queue=[advice]
  const asking=gameReducer(s,{type:'NEXT_CUSTOMER',id:'advice'})
  const picked=gameReducer(asking,{type:'RECOMMEND_CARD',guestId:advice.id,listingId:s.listings[0].id,id:'pick'})
  expect(picked.reception?.active?.stage).toBe('negotiating')
  expect(gameReducer(picked,{type:'STAFF_CHECKOUT',id:'auto'})).toBe(picked)
  const waiting=gameReducer(picked,{type:'RETAIL_TICK',id:'tick'})
  expect(waiting.reception?.retail?.listingId).toBeUndefined()
  const sold=gameReducer(waiting,{type:'COUNTER_ACCEPT',id:'deal'})
  expect(sold.listings).toHaveLength(0)
  expect(sold.customerVisits).toHaveLength(1)
  expect(gameReducer(sold,{type:'RETAIL_TICK',id:'tick2'}).cash).toBe(sold.cash)
})

it('matches species across variants and recommends only contracts the buyer can afford without negotiation',()=>{
  const s=withSingles(3)
  s.listings[0].card!.name='イーブイex'
  s.listings[1].card!.name='イーブイ'
  s.listings[2].card!.name='イーブイのバッグ'
  const g:QueuedCustomer={id:'wish',kind:'buy',insight:1,customer:0,wallet:500,scrutiny:.5,wish:{kind:'pokemon',key:'伊布',label:'伊布'}}
  expect(recommendationChoices(s,g)).toHaveLength(2)
  s.listings[0].price=100
  s.listings[0].card!.value=100
  s.listings[0].consignment={owner:'小明',agreedPrice:100,commission:.2,expiresDay:4}
  expect(recommendationChoices(s,g).map(l=>l.id)).toEqual(['single-1'])
})

it('uses selected agency for estimates, returns a restored rejection and confiscates a fake once',()=>{
  const s=store()
  s.xp=30000
  const raw=withSingles().listings[0].card!
  raw.costBasis=10
  raw.condition={version:1,defects:[{kind:'dent',face:'back',id:'dent',size:2,angle:0,severity:1,x:40,y:50}]}
  raw.inspectedDefectIds=['dent']
  s.cards=[raw,{...raw,uid:'repair',restoration:[{id:'fix',day:1,fee:120,beforeGrade:7,afterGrade:8,outcome:'improved'}]},
    {...raw,uid:'fake',authenticity:{counterfeit:true,quality:1,assessment:'unverified'}}]
  let sent=s
  for(const card of s.cards)sent=gameReducer(sent,{type:'GRADE',uid:card.uid,id:'mail-'+card.uid,agency:'BGS',speed:'slow',roll:0,assessment:{method:'manual',inspectedFaces:['front','back']}})
  expect(sent.cash).toBe(560)
  expect(sent.gradingJobs[0]).toMatchObject({fee:480,estimate:estimatedAgencyGrade(raw,'BGS'),dueDay:8})
  while(sent.day<8)sent=save(next(sent))
  expect(sent.cards).toHaveLength(2)
  expect(sent.cards[0]).toMatchObject({costBasis:490,gradingAgency:'BGS',grade:estimatedAgencyGrade(raw,'BGS')})
  expect(sent.cards[1].gradingHistory?.[0]).toMatchObject({status:'rejected',reason:'restored',fee:480})
  expect(sent.confiscated?.map(c=>c.uid)).toEqual(['fake'])
  expect(sent.history.at(-1)).toMatchObject({graded:1,rejected:2})
  expect(next(sent).cash).toBe(560)
})
