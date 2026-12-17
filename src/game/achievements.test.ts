import { receiveBoxes } from './peer-supply'
import {describe,it,expect} from 'vitest'
import {createGame,gameReducer,ownPackCard} from './engine'
import {parseSave,validateSave} from './storage'
import {recordSale} from './achievements'
import {assetBreakdown} from './finance'
import {guaranteeBox,openingContents} from './random'
import {judgeCard} from './taste'
import {recommendationChoices} from './shopping'
import {classifyPullCard} from './pull-rates'
import {withSingles} from './shelf-fixture'
import type {Card,GameState,QueuedCustomer} from './types'

const raw=(rarity:string):Card=>({id:'card-'+rarity,localId:'10',language:'ja',name:'卡牌',setId:'SV8a',setName:'太晶庆典 ex',image:'/card.jpg',rarity,source:'test'})
const pool=['C','R','AR','SR','SAR'].map(raw)
const own=(id:string)=>ownPackCard(pool[2],id,1)
function tomorrow(s:GameState){
  return gameReducer(s,{type:'NEXT_DAY',id:'close-'+s.day,rolls:[]})
}
function deliver(s:GameState,grade:number,rejected=false,fake=false){
  const card=own('job-'+s.day)
  if(fake)card.authenticity={counterfeit:true,quality:1,assessment:'unverified'}
  return tomorrow({...s,gradingJobs:[{id:card.uid,grade,card,agency:'CCIC',fee:180,dueDay:s.day+1,rejected}]})
}

describe('achievement history',()=>{
  it('uses strict single sale thresholds and snapshot progress',()=>{
    const s=recordSale(createGame(),1000)
    expect(s.achievements?.unlocked['bestSale-1001']).toBeUndefined()
    const next=recordSale(s,1001)
    expect(next.achievements?.unlocked['bestSale-1001']).toBe(1)
    expect(s.achievements?.turnover).toBe(1000)
    expect(parseSave(JSON.stringify(next)).state.achievements).toEqual(next.achievements)
    expect(validateSave({...next,achievements:{...next.achievements,graded:-1}})).toBe(false)
  })
  it('counts accepted jobs only and keeps an eight-card streak across saves',()=>{
    let s=deliver(createGame(),10,false,true)
    s=deliver(s,10,true,true)
    expect(s.achievements).toMatchObject({streak:0,graded:1,agencyCaught:1,agencyPassed:1})
    for(let i=0;i<8;i++)s=deliver(parseSave(JSON.stringify(s)).state,10)
    const day=s.day
    expect(s.achievements?.unlocked['bestStreak-8']).toBe(day)
    s=deliver(s,9)
    expect(s.achievements).toMatchObject({graded:10,streak:0,bestStreak:8})
    expect(s.achievements?.unlocked['bestStreak-8']).toBe(day)
  })
  it('records forging only if the job was accepted',()=>{
    let s=createGame()
    const c=own('craft')
    c.authenticity={counterfeit:true,quality:1,assessment:'counterfeit'}
    s.cards=[c]
    const a={type:'FORGE_CARD',id:'forge',uid:c.uid,operator:'owner'} as const
    expect(gameReducer(s,a)).toBe(s)
    const n=gameReducer({...s,xp:15000},a)
    expect(n.achievements?.forged).toBe(1)
    expect(gameReducer(n,a)).toBe(n)
  })
})
describe('opening a box',()=>{
  it('excludes treasure cards and reserves four separate slots without downgrades',()=>{
    const normal={cards:[raw('SR'),raw('AR'),...Array(8).fill(raw('C'))],treasure:false}
    const treasure={cards:Array(10).fill(raw('SAR')),treasure:true}
    expect(guaranteeBox([normal,treasure],pool,()=>.6)).toBe(true)
    expect(normal.cards.filter(c=>c.rarity!=='C')).toHaveLength(4)
    expect(normal.cards[0].rarity).toBe('SR')
    expect(treasure.cards.every(c=>c.rarity==='SAR')).toBe(true)
    const hits=Array(10).fill(raw('SAR'))
    guaranteeBox([{cards:hits,treasure:false}],pool,()=>0)
    expect(hits.every(c=>c.rarity==='SAR')).toBe(true)
  })
  it('separates free and paid stock and reproduces the same 200 cards',()=>{
    const base={...createGame(),randomSeed:'box-demo'},p=Object.values(base.stock)[0]
    expect(p.quantity).toBe(40)
    let s=receiveBoxes(base,'SV8a',1,360)
    const first=openingContents(s,p.id,pool,20)
    expect(first.treasurePacks).not.toContain(0)
    expect(openingContents(s,p.id,pool,20)).toEqual(first)
    for(let i=0;i<3;i++){
      s=gameReducer(s,{type:'OPEN',packs:20,cards:[],pool,productId:p.id,id:'box-'+i})
      expect(s.cards).toHaveLength((i+1)*200)
      expect(s.cards.slice(-200).every(c=>c.costBasis===(i===2?1.8:0))).toBe(true)
    }
    expect(first.cards.filter(c=>['art','super','special','gold'].includes(classifyPullCard(c).tier)).length).toBeGreaterThanOrEqual(4)
    expect(validateSave(s)).toBe(true)
  })
})
describe('store milestones',()=>{
  it('opens a bank after moving, excludes principal from earnings and saves outstanding loans',()=>{
    const s=createGame()
    const borrow={type:'BORROW',amount:3000,id:'borrow'} as const
    expect(gameReducer(s,borrow)).toBe(s)
    const moved=gameReducer({...s,xp:7000,revenue:7000,cash:30000,premises:{tier:2,movedDay:1}},{type:'UPGRADE_PREMISES',id:'move',fromTier:2})
    expect(moved.resident?.visits.some(v=>v.kind==='finance')).toBe(true)
    let n=gameReducer(moved,borrow)
    expect(assetBreakdown(n).total).toBe(assetBreakdown(moved).total-150)
    expect(n.revenue).toBe(s.revenue+7000)
    expect(gameReducer(n,{...borrow,id:'repeat'})).toBe(n)
    n=gameReducer(n,{type:'INVEST',amount:1000,id:'invest'})
    for(let i=0;i<7;i++)n=tomorrow(parseSave(JSON.stringify(n)).state)
    expect(n.bank?.investment).toBeUndefined()
    expect(n.bank?.loan).toBeUndefined()
    expect(n.cash).toBe(moved.cash-150+n.bank!.lastReturn!.profit)
  })
  it('forces matching and affordable recommendations and lets a low skill guest misjudge wear',()=>{
    const s=withSingles(2)
    s.randomSeed='shopper'
    const card=s.listings[0].card!
    const guest:QueuedCustomer={id:'buyer',kind:'buy',insight:2,taste:1,wallet:80,customer:0,scrutiny:.55,requestsAdvice:true}
    s.listings[1].price=100
    s.reception={day:1,active:undefined,queue:[guest],completed:[]}
    const n=gameReducer(s,{type:'NEXT_CUSTOMER',id:'come'})
    expect(n.reception?.active?.wish).toBeDefined()
    expect(recommendationChoices(n,n.reception!.active!)).toHaveLength(1)
    const recommend={type:'RECOMMEND_CARD',guestId:'buyer',listingId:s.listings[0].id,id:'pick'} as const
    expect(gameReducer(n,{...recommend,listingId:s.listings[1].id})).toBe(n)
    const a=gameReducer(n,recommend)
    expect(a.reception!.active!.stage).toBe('negotiating')
    expect(gameReducer(a,recommend)).toBe(a)
    const scores=Array.from({length:40},(_,i)=>judgeCard(s,{...guest,id:String(i)},card).score)
    expect(new Set(scores).size).toBeGreaterThan(1)
    expect(judgeCard(s,guest,{...card,grade:8}).score).toBe(8)
  })
  it('charges a premium for express mail and returns it on the third day',()=>{
    const s={...createGame(),xp:3000,revenue:3000,cards:[own('test')]}
    let n=gameReducer(s,{type:'GRADE',uid:'test',speed:'fast',assessment:{method:'manual',inspectedFaces:['back','front']},id:'express'})
    expect(n.gradingJobs[0]).toMatchObject({fee:270,dueDay:4})
    n=tomorrow(tomorrow(n))
    expect(n.cards).toHaveLength(0)
    expect(tomorrow(n).cards[0].grade).toBeDefined()
  })
})
