import { describe, expect, it } from 'vitest'
import { createGame, gameReducer, ownPackCard } from './engine'
import { canStaffShelves, planShelfWork, shelfAutomationOf } from './merchandising'
import { staffOf, validStaff } from './staff'
import { validateSave } from './storage'
import { reservedShoppingUnits } from './shopping'
import type { GameAction, GameState, OwnedCard, ShelfAutomation } from './types'

const source={id:'SV8a-1',localId:'1',name:'测试卡',setId:'SV8a',setName:'太晶庆典',language:'ja' as const,source:'TCGdex',image:'/images/eevee.webp',rarity:'Common'}
const card=(uid:string,value=8):OwnedCard=>({...ownPackCard(source,uid,1),value})
const start=():GameState=>({...createGame(),xp:7000,listings:[],staff:{day:1,members:[{role:'cashier',name:'收银员',hiredDay:1,paidDay:1}],highPriceThreshold:300,uses:{}}})
let sequence=0
const act=(state:GameState,action:Omit<GameAction,'id'>)=>gameReducer(state,{...action,id:`merch-${sequence++}`} as GameAction)
const enable=(state:GameState,settings:Partial<ShelfAutomation>={})=>act(state,{type:'SET_SHELF_AUTOMATION',settings:{autoRestock:true,autoPrice:true,cardTarget:4,packTarget:5,...settings}} as Omit<GameAction,'id'>)
const work=(state:GameState)=>act(state,{type:'STAFF_STOCK_SHELVES'})

describe('employee shelf work',()=>{
  it('keeps old saves disabled and requires level four plus a paid cashier',()=>{
    expect(shelfAutomationOf(createGame())).toEqual({autoRestock:false,autoPrice:false,cardTarget:4})
    for(const state of [{...start(),xp:6999},{...start(),staff:undefined},{...start(),day:2}]){
      expect(canStaffShelves(state)).toBe(false)
      expect(enable(state)).toBe(state)
      expect(work(state)).toBe(state)
    }
    expect(canStaffShelves(start())).toBe(true)
    const idle=start();expect(planShelfWork(idle)).toBe(idle)
  })
  it('moves only low-value genuine singles without spending or duplicating assets',()=>{
    const initial={...start(),cards:[card('a'),card('b'),card('c'),card('d'),card('e')]},configured=enable(initial),next=work(configured)
    expect(next.stock).toEqual(initial.stock)
    expect(next.listings.some(l=>l.kind==='product')).toBe(false)
    expect(next.listings.filter(l=>l.kind==='card').map(l=>l.card!.uid)).toEqual(['a','b','c','d'])
    expect(next.cards.map(c=>c.uid)).toEqual(['e'])
    expect([next.cash,next.revenue,next.xp]).toEqual([initial.cash,initial.revenue,initial.xp])
    expect(new Set([...next.cards,...next.listings.flatMap(l=>l.card?[l.card]:[])].map(c=>c.uid)).size).toBe(5)
    expect(work(next)).toBe(next)
    expect(validateSave(JSON.parse(JSON.stringify(next)))).toBe(true)
  })
  it('leaves graded, high-price, counterfeit and unverified cards for the owner',()=>{
    const initial={...start(),stock:{},cards:[card('safe'),card('high',300),{...card('grade'),grade:10,gradingAgency:'PSA' as const},
      {...card('unknown'),authenticity:{counterfeit:false,quality:1 as const,assessment:'unverified' as const}},
      {...card('fake'),authenticity:{counterfeit:true,quality:1 as const,assessment:'genuine' as const}}]}
    const next=work(enable(initial))
    expect(next.listings.map(l=>l.card?.uid)).toEqual(['safe'])
    expect(next.cards.map(c=>c.uid)).toEqual(['high','grade','unknown','fake'])
  })
  it('ignores obsolete pack targets and respects cabinet limits',()=>{
    const s=enable(start(),{packTarget:5})
    expect(work(s)).toBe(s)
    const full={...start(),cards:[card('spare')],listings:Array.from({length:42},(_,i)=>({id:`full-${i}`,kind:'card' as const,card:card(`card-${i}`),name:'测试卡',quantity:1,price:8,basePrice:8}))}
    const configured=enable(full)
    expect(work(configured)).toBe(configured)
  })
  it('changes eligible prices independently from restocking and protects contracts and reserved quotes',()=>{
    const initial={...start(),stock:{},cards:[card('spare')],listings:[
      {id:'free',kind:'card' as const,card:card('free-card'),name:'测试卡',quantity:1,price:100,basePrice:8},
      {id:'held',kind:'card' as const,card:card('held-card'),name:'测试卡',quantity:1,price:100,basePrice:8},
      {id:'consigned',kind:'card' as const,card:card('contract-card'),name:'测试卡',quantity:1,price:100,basePrice:8,consignment:{owner:'顾客',commission:.2,expiresDay:3}},
    ],reception:{day:1,queue:[],completed:[],active:{id:'buyer',kind:'buy' as const,customer:0,insight:2,scrutiny:.9,wallet:100,items:[{id:'one',listingId:'held',status:'pending' as const}],basketReady:true,stage:'negotiating' as const,listingId:'held',itemIndex:0,attempts:1,rapport:.04,chatted:true,offer:6,message:'已议定'}}}
    const next=work(enable(initial,{autoRestock:false}))
    expect(reservedShoppingUnits(next,'held')).toBe(1)
    expect(next.listings.map(l=>l.price)).toEqual([8,100,100])
    expect(next.reception).toBe(initial.reception)
    expect(next.cards.map(c=>c.uid)).toEqual(['spare'])
  })
  it('retains disabled choices across a wage pause and rejects malformed settings without changes',()=>{
    const configured=enable(start(),{autoPrice:false,cardTarget:2,packTarget:3}),saved=JSON.parse(JSON.stringify(configured)) as GameState
    expect(validateSave(saved)).toBe(true)
    expect(shelfAutomationOf(saved)).toEqual({autoRestock:true,autoPrice:false,cardTarget:2,packTarget:3})
    const paused={...saved,day:2}
    expect(work(paused)).toBe(paused)
    for(const settings of [{...shelfAutomationOf(saved),cardTarget:0},{...shelfAutomationOf(saved),packTarget:31},{...shelfAutomationOf(saved),autoPrice:'yes'}]){
      const invalid=settings as ShelfAutomation
      expect(validStaff({...staffOf(saved),shelves:invalid},1)).toBe(false)
      expect(act(saved,{type:'SET_SHELF_AUTOMATION',settings:invalid} as Omit<GameAction,'id'>)).toBe(saved)
    }
    const action={type:'STAFF_STOCK_SHELVES' as const,id:'once-only'}
    const next=gameReducer(saved,action)
    expect(gameReducer(next,action)).toBe(next)
  })
})
