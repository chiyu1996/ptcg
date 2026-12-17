import { describe, expect, it } from 'vitest'
import { createGame, gameReducer, ownCard } from './engine'
import { hasMoreCards, prepareReception, refreshShoppingReception } from './reception'
import { reservedShoppingUnits, waitingStockBuyer } from './shopping'
import { readSave, SAVE_KEY, validateSave } from './storage'
import type { CounterCustomer, GameAction, GameState, QueuedCustomer } from './types'

const raw = { id:'SV8a-1', localId:'1', name:'测试卡', image:'/images/eevee.webp', setId:'SV8a', setName:'太晶庆典', language:'ja' as const, source:'TCGdex' }
let sequence = 0
const act = (s: GameState, a: Omit<GameAction, 'id'>) => gameReducer(s, { ...a, id:`shopping-${sequence++}` } as GameAction)
const visitor = (id: string, wishes?: string[]): QueuedCustomer => ({ id, kind:'buy', customer:1, insight:2, scrutiny:.999, wallet:1000, items:wishes?.map((listingId,i) => ({id:`${id}-${i}`,listingId,status:'pending'})) })
function shop(ids=['a','b','c']): GameState {
  const s = createGame()
  s.listings = ids.map(id => { const card=ownCard(raw,`card-${id}`,1); return {id,kind:'card',card,name:card.name,quantity:1,price:100,basePrice:card.value} })
  s.reception = {day:1,queue:[],completed:[],retailQueue:[],retailCompleted:[]}
  return s
}
const staff = (s: GameState): GameState => ({ ...s, staff:{day:s.day,highPriceThreshold:300,uses:{},members:[{role:'cashier',name:'收银员',hiredDay:1,paidDay:s.day}]} })
const enter = (s: GameState) => act(act(s,{type:'NEXT_CUSTOMER'}),{type:'SEAT_CUSTOMER'})
const pending = (g?: QueuedCustomer) => g?.items?.filter(i=>i.status==='pending').map(i=>i.listingId) ?? []
const settled = (s: GameState) => act(s,{type:'COUNTER_ACCEPT'})

describe('stock selection in customer arrival order',()=>{
  it('prepares visitor identities and wallets without assigning the whole day the same inventory',()=>{
    const base=act(createGame(),{type:'PREPARE_BUSINESS',pool:[raw],rolls:[.5]} as Omit<GameAction,'id'>)
    const s=prepareReception({...base,reception:undefined})
    const buyers=[...s.reception!.queue,...s.reception!.retailQueue!].filter(g=>g.kind==='buy')
    expect(buyers.length).toBeGreaterThan(1)
    expect(buyers.every(g=>g.items===undefined&&g.wallet!>=100)).toBe(true)
    expect(reservedShoppingUnits(s,'starter-pack')).toBe(0)
    expect(prepareReception(s)).toBe(s)
  })
  it('replaces an old queued wish with the remaining physical card after the first sale',()=>{
    const s=shop(['a','b']);s.reception!.queue=[visitor('first',['a']),visitor('second',['a'])]
    const first=enter(s),price=first.reception!.active!.offer,sold=settled(first)
    expect(sold.listings.map(l=>l.id)).toEqual(['b'])
    expect(act(sold,{type:'COUNTER_ACCEPT'})).toBe(sold)
    const second=enter(sold)
    expect(second.reception!.active?.listingId).toBe('b')
    expect(pending(second.reception!.active)).toEqual(['b'])
    expect(second.reception!.active!.items![0].card?.uid).toBe('card-b')
    const done=settled(second)
    expect(done.cash).toBe(s.cash+price+second.reception!.active!.offer)
    expect(done.customerVisits).toHaveLength(2)
    expect(done.listings).toHaveLength(0)
    expect(validateSave(JSON.parse(JSON.stringify(done)))).toBe(true)
  })
  it('lets a later buyer choose a newly listed card that was not present at the start of the day',()=>{
    const s=shop(['a']);s.cards=[ownCard(raw,'new-card',1)]
    s.reception!.queue=[visitor('first',['a']),visitor('second',['a'])]
    const sold=settled(enter(s))
    const listed=gameReducer(sold,{type:'LIST_CARD',uid:'new-card',price:100,id:'new-shelf'})
    expect(enter(listed).reception!.active?.listingId).toBe('new-shelf')
    expect(listed.reception!.queue[0].wallet).toBe(1000)
  })
  it('does not admit the next buyer before every card in the current basket is handled',()=>{
    const s=shop();s.reception!.queue=[visitor('first',['a','b']),visitor('second',['a'])]
    const one=settled(enter(s))
    expect(act(one,{type:'NEXT_CUSTOMER'})).toBe(one)
    const two=settled(act(one,{type:'NEXT_CARD'})),next=enter(two)
    expect(next.reception!.active?.id).toBe('second')
    expect(pending(next.reception!.active)).toEqual(['c'])
    expect(two.reception!.active?.wallet).toBe(1000-two.customerVisits!.reduce((n,v)=>n+v.amount,0))
  })
  it('shows an empty shelf without retaining sold card snapshots or invalid card rows',()=>{
    const s=shop(['a']);s.reception!.queue=[visitor('first',['a']),visitor('second',['a'])]
    const next=enter(settled(enter(s)))
    expect(next.reception!.active).toMatchObject({stage:'arriving',items:[]})
    expect(next.reception!.active?.result).toBeUndefined()
    expect(next.reception!.active!.items?.some(i=>i.status==='empty')).toBe(false)
  })
})

describe('shared stock across the owner and cashier',()=>{
  it('lets a completed guest leave while the next buyer waits for cashier reservations',()=>{
    const s=staff(shop(['a','b']));s.reception!.queue=[visitor('first',['a']),visitor('next',['b'])];s.reception!.retailQueue=[visitor('cashier',['b'])]
    const seated=enter(s),both=act(seated,{type:'RETAIL_TICK'}),sold=settled(both)
    expect(pending(sold.reception!.retail)).toEqual(['b'])
    const left=act(sold,{type:'NEXT_CUSTOMER'})
    expect(left.reception!.active).toBeUndefined();expect(left.reception!.completed.map(g=>g.id)).toEqual(['first'])
    expect(left.reception!.queue.map(g=>g.id)).toEqual(['next']);expect(left.reception!.retail).toBe(sold.reception!.retail)
    expect(left.cash).toBe(sold.cash);expect(left.listings).toEqual(sold.listings)
    expect(reservedShoppingUnits(left,'b')).toBe(1)
    expect(act(left,{type:'NEXT_CUSTOMER'})).toBe(left)
    const released={...left,reception:{...left.reception!,retail:undefined,retailQueue:[]}}
    const arrived=enter(released)
    expect(arrived.reception!.active!.id).toBe('next');expect(arrived.reception!.active!.listingId).toBe('b')
    expect(validateSave(JSON.parse(JSON.stringify(left)))).toBe(true)
  })
  it('reserves the full owner basket and gives the cashier different physical cards',()=>{
    const s=staff(shop());s.reception!.queue=[visitor('owner',['a','b'])];s.reception!.retailQueue=[visitor('cashier',['a','c'])]
    const owner=enter(s),original=owner.reception!.active
    let n=act(owner,{type:'RETAIL_TICK'})
    expect(pending(n.reception!.retail)).toEqual(['c'])
    expect(n.reception!.active).toBe(original)
    n=act(act(n,{type:'RETAIL_TICK'}),{type:'RETAIL_TICK'})
    expect(n.reception!.retail?.result).toBe('sold')
    expect(n.listings.map(l=>l.id)).toEqual(['a','b'])
    expect(pending(n.reception!.active)).toEqual(['a','b'])
  })
  it('waits when the other counter holds the last card and resumes after it is declined',()=>{
    const s=staff(shop(['a']));s.reception!.queue=[visitor('owner',['a'])];s.reception!.retailQueue=[visitor('cashier',['a'])]
    const owner=enter(s)
    expect(act(owner,{type:'RETAIL_TICK'})).toBe(owner)
    const declined=act(owner,{type:'DECLINE_CARD'}),next=act(declined,{type:'RETAIL_TICK'})
    expect(next.reception!.retail?.listingId).toBe('a')
    expect(pending(next.reception!.retail)).toEqual(['a'])
  })
  it('splits five physical copies between two buyers without selling any twice',()=>{
    const ids=['a','b','c','d','e'],s=staff(shop(ids))
    s.reception={day:1,queue:[visitor('owner',ids.slice(0,3))],completed:[],retailQueue:[visitor('cashier',ids.slice(0,3))],retailCompleted:[]}
    let n=act(enter(s),{type:'RETAIL_TICK'})
    expect(pending(n.reception!.active)).toHaveLength(3)
    expect(pending(n.reception!.retail)).toHaveLength(2)
    expect(ids.map(id=>reservedShoppingUnits(n,id))).toEqual([1,1,1,1,1])
    for(let i=0;i<8;i++)n=act(n,{type:'RETAIL_TICK'})
    expect(n.customerVisits).toHaveLength(2)
    for(let i=0;i<3;i++){n=act(n,{type:'STAFF_CHECKOUT'});if(i<2)n=act(n,{type:'NEXT_CARD'})}
    expect(n.customerVisits).toHaveLength(5)
    expect(n.listings).toHaveLength(0)
    expect(n.cash-s.cash).toBe(n.customerVisits!.reduce((v,c)=>v+c.amount,0))
    expect(validateSave(JSON.parse(JSON.stringify(n)))).toBe(true)
  })
  it('releases reservations after dismissal and prevents unlisting while a card is on a table',()=>{
    const s=shop();s.reception!.queue=[visitor('first',['a','b'])]
    const buyer=enter(s)
    expect(act(buyer,{type:'UNLIST',listingId:'b'} as Omit<GameAction,'id'>)).toBe(buyer)
    const dismissed=act(buyer,{type:'DISMISS_CUSTOMER'})
    expect(reservedShoppingUnits(dismissed,'b')).toBe(0)
    expect(act(dismissed,{type:'UNLIST',listingId:'b'} as Omit<GameAction,'id'>).cards.some(c=>c.uid==='card-b')).toBe(true)
  })
  it('keeps a transferred customer ahead of unserved shoppers without losing the quote or reservation',()=>{
    const s=staff(shop(['a']));s.reception!.retailQueue=[visitor('transferred',['a'])]
    let n=act(act(s,{type:'RETAIL_TICK'}),{type:'RETAIL_TICK'})
    n.reception!.retail={...n.reception!.retail!,attempts:2,chatted:true,rapport:.08,offer:1}
    n.reception!.queue=[visitor('waiting',['a'])];n.staff!.highPriceThreshold=50
    const quote=n.reception!.retail,transferred=act(n,{type:'RETAIL_TICK'})
    expect(transferred.reception!.queue.map(g=>g.id)).toEqual(['transferred','waiting'])
    expect(reservedShoppingUnits(transferred,'a')).toBe(1)
    expect(act(transferred,{type:'UNLIST',listingId:'a'} as Omit<GameAction,'id'>)).toBe(transferred)
    const next=act(transferred,{type:'NEXT_CUSTOMER'})
    expect(next.reception!.active).toEqual({...quote,basketReady:true})
    expect(settled(next).reception!.active?.result).toBe('sold')
  })
  it('returns a selected customer to the owner when the cashier is fired',()=>{
    const s=staff(shop(['a','b']));s.reception!.retailQueue=[visitor('cashier',['a'])];s.reception!.queue=[visitor('waiting',['a'])]
    let n=act(act(s,{type:'RETAIL_TICK'}),{type:'RETAIL_TICK'})
    const quote=n.reception!.retail!
    n=act(n,{type:'FIRE_STAFF',role:'cashier'} as Omit<GameAction,'id'>);n=act(n,{type:'RETAIL_TICK'})
    expect(n.reception!.queue[0].id).toBe('cashier')
    expect(act(n,{type:'NEXT_CUSTOMER'}).reception!.active).toEqual(quote)
  })
})

describe('customers waiting for restocking',()=>{
  it('holds the same buyer and wallet until newly listed stock can be selected',()=>{
    const initial=shop([]);initial.reception!.queue=[visitor('waiting')];initial.cards=[ownCard(raw,'fresh',1)]
    let state=enter(initial)
    expect(waitingStockBuyer(state)?.id).toBe('waiting')
    expect(state.reception!.active?.stage).toBe('arriving')
    expect(state.reception!.active?.wallet).toBe(1000)
    expect(state.cash).toBe(initial.cash)
    expect(state.customerVisits).toBeUndefined()
    expect(act(state,{type:'SEAT_CUSTOMER'})).toBe(state)
    expect(validateSave(JSON.parse(JSON.stringify(state)))).toBe(true)
    state=act(state,{type:'LIST_CARD',uid:'fresh',price:8} as Omit<GameAction,'id'>)
    state=act(state,{type:'SEAT_CUSTOMER'})
    expect(waitingStockBuyer(state)).toBeUndefined()
    expect(state.reception!.active).toMatchObject({id:'waiting',stage:'negotiating',wallet:1000})
    expect(state.reception!.active?.items?.[0].card?.uid).toBe('fresh')
    const next=settled(state)
    expect(next.customerVisits).toHaveLength(1)
    expect(next.reception!.active?.wallet).toBe(1000-state.reception!.active!.offer)
    expect(next.cash).toBe(initial.cash+state.reception!.active!.offer)
  })
  it('does not call reserved stock missing and lets the owner turn away an empty-shelf buyer',()=>{
    const initial=shop(['a']);initial.reception!.queue=[visitor('first',['a']),visitor('second')]
    const busy=enter(initial)
    expect(waitingStockBuyer(busy)).toBeUndefined()
    const waiting=enter(settled(busy))
    expect(waitingStockBuyer(waiting)?.id).toBe('second')
    const left=act(waiting,{type:'DISMISS_CUSTOMER'})
    expect(left.reception!.active).toMatchObject({id:'second',stage:'resolved',result:'declined'})
    expect(waitingStockBuyer(left)).toBeUndefined()
    expect([left.cash,left.owner?.reputation]).toEqual([waiting.cash,waiting.owner?.reputation])
  })
  it('also pauses the cashier lane, then resumes using the new stock without a duplicate sale',()=>{
    const initial=staff(shop([]));initial.reception!.retailQueue=[visitor('retail')];initial.cards=[ownCard(raw,'fresh',1)]
    let state=act(initial,{type:'RETAIL_TICK'})
    expect(waitingStockBuyer(state)?.id).toBe('retail')
    for(let i=0;i<3;i++)expect(act(state,{type:'RETAIL_TICK'})).toBe(state)
    state=act(state,{type:'LIST_CARD',uid:'fresh',price:8} as Omit<GameAction,'id'>)
    state=act(state,{type:'RETAIL_TICK'});state=act(state,{type:'RETAIL_TICK'})
    expect(state.customerVisits).toHaveLength(1)
    expect(state.listings).toEqual([])
    expect(state.reception!.retail?.result).toBe('sold')
    state=act(state,{type:'RETAIL_TICK'})
    expect(state.customerVisits).toHaveLength(1)
    expect(validateSave(JSON.parse(JSON.stringify(state)))).toBe(true)
  })
})

describe('old shopping lists and saved reservations',()=>{
  const oldGuest=(id:string,wishes:string[]):CounterCustomer=>({...visitor(id,wishes),stage:'negotiating',listingId:wishes[0],itemIndex:0,attempts:1,rapport:.04,chatted:true,offer:1,message:'旧报价'})
  it('repairs two old counters holding the same single card without changing paid amounts or wallets',()=>{
    const s=shop(['a','b']);s.reception!.active=oldGuest('owner',['a']);s.reception!.retail=oldGuest('cashier',['a'])
    const n=refreshShoppingReception(s)
    expect(pending(n.reception!.active)).toEqual(['a'])
    expect(pending(n.reception!.retail)).toEqual(['b'])
    expect(n.reception!.active).toMatchObject({offer:1,attempts:1,chatted:true,wallet:1000})
    expect(n.cash).toBe(s.cash);expect(n.ledger).toEqual(s.ledger)
    expect(refreshShoppingReception(n)).toBe(n)
  })
  it('does not put the same physical card on the table twice, and retains processed history',()=>{
    const s=shop(['a']);s.reception!.active=oldGuest('owner',['a','a'])
    let n=refreshShoppingReception(s)
    expect(pending(n.reception!.active)).toEqual(['a'])
    n=settled(n)
    expect(hasMoreCards(n.reception!.active)).toBe(false)
    expect(refreshShoppingReception(n)).toBe(n)
    expect(n.reception!.active!.items![0]).toMatchObject({status:'sold',amount:1})
  })
  it('loads overlapping old baskets once and preserves the repaired baskets across a second read',()=>{
    const s=shop(['a','b']);s.reception!.active=oldGuest('owner',['a']);s.reception!.retail=oldGuest('cashier',['a'])
    const previous=globalThis.localStorage;let rawSave=JSON.stringify(s)
    try{
      Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(key:string)=>key===SAVE_KEY?rawSave:null,setItem:()=>undefined}})
      const loaded=readSave().state
      expect(pending(loaded.reception!.active)).toEqual(['a']);expect(pending(loaded.reception!.retail)).toEqual(['b'])
      expect(loaded.cash).toBe(s.cash);expect(validateSave(loaded)).toBe(true)
      rawSave=JSON.stringify(loaded)
      const reread=readSave().state
      expect(reread.reception).toEqual(loaded.reception);expect(reread.cash).toBe(s.cash)
    }finally{if(previous===undefined)Reflect.deleteProperty(globalThis,'localStorage');else Object.defineProperty(globalThis,'localStorage',{configurable:true,value:previous})}
  })
})
