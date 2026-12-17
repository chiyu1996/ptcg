import { describe, expect, it } from 'vitest'
import { createGame, gameReducer, ownPackCard } from './engine'
import { prepareReception, refreshShoppingReception, counterCeiling } from './reception'
import { prepareShoppingBasket, reservedShoppingUnits, shoppingMustWait, waitingStockBuyer } from './shopping'
import { validateSave } from './storage'
import type { GameState, QueuedCustomer } from './types'

const raw={id:'SV8a-1',localId:'1',name:'测试卡',image:'/images/eevee.webp',setId:'SV8a',setName:'太晶庆典',language:'ja' as const,source:'TCGdex'}
let sequence=0
const step=(s:GameState,type:'NEXT_CUSTOMER'|'SEAT_CUSTOMER'|'NEXT_CARD'|'COUNTER_ACCEPT'|'STAFF_CHECKOUT'|'RETAIL_TICK')=>gameReducer(s,{type,id:`budget-${sequence++}`})
function shop(prices:number[]):GameState {
  const s=createGame()
  s.listings=prices.map((price,i)=>{const card={...ownPackCard(raw,`budget-card-${i}`,1),value:100};return{id:`shelf-${i}`,kind:'card',card,name:card.name,quantity:1,price,basePrice:100}})
  s.reception={day:1,queue:[],completed:[],retailQueue:[],retailCompleted:[]}
  s.business={day:1,events:[],offers:[],auction:{id:'budget-auction',title:'拍卖',clue:'',cards:[],bidders:[],currentBid:10,increment:10,leader:'',round:0,status:'lost',log:[]}}
  return s
}
const buyer=(wallet:number,wishes:string[],id='budget-buyer'):QueuedCustomer=>({id,kind:'buy',customer:1,insight:2,scrutiny:.999,wallet,items:wishes.map((listingId,i)=>({id:`${id}-${i}`,listingId,status:'pending'}))})
const enter=(s:GameState,g:QueuedCustomer)=>{s.reception!.queue=[g];return step(step(s,'NEXT_CUSTOMER'),'SEAT_CUSTOMER')}
const pending=(g:QueuedCustomer)=>g.items!.filter(i=>i.status==='pending').map(i=>i.listingId)
const cashier=(s:GameState)=>({...s,staff:{day:1,highPriceThreshold:300,uses:{},members:[{role:'cashier' as const,name:'收银员',hiredDay:1,paidDay:1}]}})

describe('hidden customer budgets and affordable baskets',()=>{
  it('matches the first shopper to an actual pull after the empty counter is restocked',()=>{
    const s=shop([]);s.randomSeed='open-collector';s.reception=undefined
    const waiting=step(prepareReception(s),'NEXT_CUSTOMER')
    expect(waiting.reception!.active!.listingId).toBeUndefined()
    const cards=shop([625,80]).listings
    for(const l of cards){l.card!.value=l.basePrice=l.price}
    const stocked=step({...waiting,listings:cards},'SEAT_CUSTOMER')
    const g=stocked.reception!.active!
    expect(g).toMatchObject({stage:'negotiating',listingId:'shelf-1',offer:80,wallet:100})
    expect(g.items).toHaveLength(1)
    expect(g.message).toContain('预算 ¥100')
    expect(counterCeiling(stocked,g)).toBe(100)
    expect(refreshShoppingReception(stocked)).toBe(stocked)
    expect(gameReducer(stocked,{type:'COUNTER_OFFER',price:1,id:'stale-placeholder'})).toBe(stocked)
    const sale=gameReducer(stocked,{type:'COUNTER_OFFER',price:88,id:'collector-premium'})
    expect(sale.cash-stocked.cash).toBe(88)
    expect(sale.reception!.active?.message).toContain('多赚 ¥8')
    expect(sale.reception!.active?.wallet).toBe(12)
    expect(sale.listings.map(l=>l.id)).toEqual(['shelf-0'])
  })
  it('can buy a valuable opening pull but refuses to fund an inflated sticker price',()=>{
    const s=shop([]);s.randomSeed='opening-pull';s.reception=undefined
    const waiting=step(prepareReception(s),'NEXT_CUSTOMER')
    const listings=shop([625]).listings
    listings[0].card!.value=listings[0].basePrice=625
    const seated=step({...waiting,listings},'SEAT_CUSTOMER')
    expect(seated.reception!.active).toMatchObject({stage:'negotiating',offer:625,wallet:781})
    const overpriced=step({...waiting,listings:[{...listings[0],price:1500}]},'SEAT_CUSTOMER')
    expect(overpriced.reception!.active).toMatchObject({stage:'resolved',result:'declined'})
  })
  it('protects an existing offer after a buyer changes their bid without spending stamina',()=>{
    const s=enter(shop([100]),buyer(160,['shelf-0']))
    const counter=gameReducer(s,{type:'COUNTER_OFFER',price:120,id:'ask-high'})
    expect(counter.reception!.active!.offer).toBeGreaterThan(s.reception!.active!.offer)
    expect(gameReducer(counter,{type:'COUNTER_OFFER',price:s.reception!.active!.offer,id:'old-offer'})).toBe(counter)
    expect(step(counter,'COUNTER_ACCEPT').cash-counter.cash).toBe(counter.reception!.active!.offer)
  })
  it('gives newly generated visitors the raised cash floor and preserves their saved budgets',()=>{
    const s=gameReducer(createGame(),{type:'PREPARE_BUSINESS',pool:[raw],rolls:[.5],id:'budget-prepare'});s.reception=undefined
    const next=prepareReception(s)
    expect(next.reception!.queue.filter(g=>g.kind==='buy').every(g=>g.wallet!>=125&&g.wallet!<=1_000_000)).toBe(true)
    expect(prepareReception(next)).toBe(next)
    expect(validateSave(JSON.parse(JSON.stringify(next)))).toBe(true)
  })
  it('skips expensive cards and limits the whole basket to the remaining cash, including an exact balance',()=>{
    const s=shop([100,100,60,1000]),g=prepareShoppingBasket(s,buyer(160,['shelf-0','shelf-1','shelf-2','shelf-3']))
    expect(pending(g)).toEqual(['shelf-0','shelf-2'])
    expect(g.items!.reduce((sum,i)=>sum+s.listings.find(l=>l.id===i.listingId)!.price,0)).toBe(160)
    expect(prepareShoppingBasket(s,g)).toBe(g)
  })
  it('counts the full consignment price rather than the shop commission',()=>{
    const s=shop([200,40]);s.listings[0].consignment={owner:'委托人',commission:.2,expiresDay:4}
    const g=prepareShoppingBasket(s,buyer(100,['shelf-0','shelf-1']))
    expect(pending(g)).toEqual(['shelf-1'])
  })
  it('ends an unaffordable visit without charging, claiming stock or asking for restocking',()=>{
    for(const wallet of [0,99]){
      const s=shop([100]),n=enter(s,buyer(wallet,['shelf-0']))
      expect(n.reception!.active).toMatchObject({stage:'resolved',result:'declined',wallet,items:[]})
      expect(n.reception!.active!.message).toContain('预算')
      expect(n.cash).toBe(s.cash);expect(n.listings.map(l=>({id:l.id,uid:l.card!.uid,quantity:l.quantity,price:l.price}))).toEqual(s.listings.map(l=>({id:l.id,uid:l.card!.uid,quantity:l.quantity,price:l.price})))
      expect(n.customerVisits).toBeUndefined();expect(waitingStockBuyer(n)).toBeUndefined()
      expect(reservedShoppingUnits(n,'shelf-0')).toBe(0)
      expect(step(n,'NEXT_CUSTOMER').reception!.active).toBeUndefined()
    }
  })
  it('ends an empty-shelf wait if newly stocked cards are all beyond that customer budget',()=>{
    const s=shop([]),waiting=enter(s,buyer(10,[]))
    expect(waiting.reception!.active!.stage).toBe('arriving')
    const restocked={...waiting,listings:shop([100]).listings},n=step(restocked,'SEAT_CUSTOMER')
    expect(n.reception!.active).toMatchObject({stage:'resolved',result:'declined',wallet:10})
    expect(n.cash).toBe(s.cash)
  })
  it('waits for reserved affordable stock, and does not reserve cards beyond either counter budget',()=>{
    const s=cashier(shop([24,24,24,24,24])),ids=s.listings.map(l=>l.id)
    s.reception={day:1,queue:[buyer(48,ids,'owner')],completed:[],retailQueue:[buyer(48,ids,'retail')],retailCompleted:[]}
    let n=step(step(s,'NEXT_CUSTOMER'),'SEAT_CUSTOMER');n=step(n,'RETAIL_TICK')
    expect(pending(n.reception!.active!)).toHaveLength(2);expect(pending(n.reception!.retail!)).toHaveLength(2)
    expect(ids.reduce((sum,id)=>sum+reservedShoppingUnits(n,id),0)).toBe(4)
    for(let i=0;i<6;i++)n=step(n,'RETAIL_TICK')
    expect(n.reception!.retail?.wallet??n.reception!.retailCompleted!.at(-1)!.wallet).toBeGreaterThanOrEqual(0)
    const blocked=enter(shop([100]),buyer(100,['shelf-0'],'holding'))
    expect(shoppingMustWait(blocked,buyer(100,[],'waiting'))).toBe(true)
    expect(shoppingMustWait(blocked,buyer(99,[],'poor'))).toBe(false)
  })
  it('revalidates future selections after a higher negotiated payment, preserving the paid history',()=>{
    const s=enter(shop([60,60]),buyer(120,['shelf-0','shelf-1']))
    const sold=gameReducer(s,{type:'COUNTER_OFFER',price:90,id:'pay-extra'})
    expect(sold.reception!.active!.wallet).toBe(30)
    const n=step(sold,'NEXT_CARD')
    expect(n.reception!.active).toMatchObject({stage:'resolved',result:'sold',wallet:30})
    expect(n.reception!.active!.items).toHaveLength(1)
    expect(n.reception!.active!.items![0]).toMatchObject({status:'sold',amount:90})
    expect(n.listings.map(l=>l.id)).toEqual(['shelf-1']);expect(reservedShoppingUnits(n,'shelf-1')).toBe(0)
    expect(n.cash-s.cash).toBe(90);expect(n.customerVisits).toHaveLength(1)
    expect(refreshShoppingReception(n)).toBe(n)
  })
  it('collects the shelf price when affordable and never accepts the same checkout twice',()=>{
    const s=enter(cashier(shop([50])),buyer(75,['shelf-0']))
    s.reception!.active!.offer=38
    const sold=step(s,'STAFF_CHECKOUT')
    expect(sold.reception!.active).toMatchObject({wallet:25,result:'sold',offer:50})
    expect(sold.cash-s.cash).toBe(50)
    expect(sold.listings).toHaveLength(0)
    expect(step(sold,'STAFF_CHECKOUT')).toBe(sold)
  })
  it('keeps a high-price card for the owner even if the buyer makes a low final bid',()=>{
    const s=enter(cashier(shop([400])),buyer(450,['shelf-0']))
    Object.assign(s.reception!.active!,{offer:70,finalOffer:true,attempts:3})
    expect(step(s,'STAFF_CHECKOUT')).toBe(s)
  })
  it('rejects an over-budget price at both checkout paths and permits spending the exact balance',()=>{
    const s=enter(cashier(shop([50])),buyer(75,['shelf-0']))
    const rejected=gameReducer(s,{type:'COUNTER_OFFER',price:76,id:'excess-offer'})
    expect(rejected.cash).toBe(s.cash);expect(rejected.listings).toEqual(s.listings)
    expect(rejected.reception!.active!.offer).toBeLessThanOrEqual(75)
    const old={...s,reception:{...s.reception!,active:{...s.reception!.active!,offer:76}}}
    expect(step(old,'COUNTER_ACCEPT')).toBe(old)
    const skipped=step(old,'STAFF_CHECKOUT')
    expect(skipped.cash).toBe(old.cash);expect(skipped.listings).toEqual(old.listings)
    const sold=gameReducer(s,{type:'COUNTER_OFFER',price:75,id:'exact-payment'})
    expect(sold.reception!.active!.wallet).toBe(0);expect(sold.cash-s.cash).toBe(75)
    expect(step(sold,'COUNTER_ACCEPT')).toBe(sold)
  })
})
