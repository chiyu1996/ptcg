import { awaitMail } from './advance-mail-fixture'
import { legacyWithPacks } from './shelf-fixture'
import { describe, expect, it } from 'vitest'
import { createGame, gameReducer, ownPackCard } from './engine'
import { packProduct, STARTER_SET } from './catalog'
import { addCardCost, allocateCardCosts, blendedCost } from './cost-basis'
import { transactionReceipts } from './transaction-feedback'
import { parseSave, validateSave } from './storage'
import { planShelfWork } from './merchandising'
import type { Card, CounterCustomer, GameAction, GameState } from './types'

const raw:Card={id:'SV8a-223',localId:'223',name:'イーブイex',image:'/images/eevee.webp',setId:'SV8a',setName:'SV8a',language:'ja',source:'TCGdex',rarity:'SAR'}
function buyer(cost:number|undefined=200,price=500) {
  const s=gameReducer(createGame(),{type:'PREPARE_BUSINESS',pool:[raw],rolls:[.5],id:'prep'})
  s.business!.events=[]
  const card={...ownPackCard(raw,'receipt-card',1),value:1000,costBasis:cost}
  s.listings=[{id:'shelf',kind:'card',card,name:card.name,price,basePrice:1000,quantity:1}]
  const guest:CounterCustomer={id:'buyer',kind:'buy',customer:2,insight:5,scrutiny:.999,wallet:5000,basketReady:true,items:[{id:'item',listingId:'shelf',card,status:'pending'}],itemIndex:0,listingId:'shelf',stage:'negotiating',attempts:0,rapport:0,chatted:false,offer:price,message:'成交吗？'}
  s.reception={day:1,active:guest,queue:[],completed:[]}
  return s
}
function seller(kind:'sell'|'consign'='sell') {
  const s=buyer(),card=s.listings[0].card!
  s.listings=[]
  s.business!.offers=[{id:'offer',seller:'卖家',kind,card,asking:500,minimum:400,status:'open',attempts:0,expiresDay:1}]
  s.reception!.active={...s.reception!.active!,kind,offerId:'offer',listingId:undefined,items:[{id:'item',offerId:'offer',card,status:'pending'}]}
  return s
}
const accept:GameAction={type:'COUNTER_ACCEPT',id:'settle'}
const receipt=(s:GameState,a:GameAction=accept)=>transactionReceipts(s,gameReducer(s,a),a)

describe('receipts describe a committed transaction without settling money again',()=>{
  it('shows profit and return on actual cost, not gross revenue',()=>{
    expect(receipt(buyer())[0]).toMatchObject({kind:'sale',price:500,cost:200,gain:300,rate:150,automatic:false})
    const s=buyer(),next=gameReducer(s,accept)
    expect(next.cash-s.cash).toBe(500)
    expect(transactionReceipts(next,gameReducer(next,accept),accept)).toEqual([])
    expect(transactionReceipts(next,gameReducer(next,{type:'NEXT_CUSTOMER',id:'leave'}),{type:'NEXT_CUSTOMER',id:'leave'})).toEqual([])
  })
  it('shows losses, break-even and free starter stock truthfully without infinite rates',()=>{
    expect(receipt(buyer(800))[0]).toMatchObject({gain:-300,rate:-37.5})
    expect(receipt(buyer(500))[0]).toMatchObject({gain:0,rate:0})
    expect(receipt(buyer(0))[0]).toMatchObject({gain:500,cost:0,rate:undefined})
  })
  it('marks intermediate sales for nonblocking feedback and keeps the final receipt',()=>{
    const s=buyer()
    const nextCard={...s.listings[0].card!,uid:'receipt-second'}
    s.listings.push({...s.listings[0],id:'next-listing',card:nextCard})
    s.reception!.active!.items!.push({id:'next-item',listingId:'next-listing',card:nextCard,status:'pending'})
    const first=gameReducer(s,accept)
    expect(transactionReceipts(s,first,accept)[0]).toMatchObject({automatic:false,continuesBasket:true,gain:300})
    const second=gameReducer(first,{type:'NEXT_CARD',id:'next'})
    expect(receipt(second,{...accept,id:'final'})[0]).toMatchObject({automatic:false,continuesBasket:false})
  })
  it('never invents a legacy acquisition cost',()=>{
    const s=buyer();delete s.listings[0].card!.costBasis
    expect(receipt(s)[0]).toMatchObject({price:500,gain:undefined,cost:undefined,rate:undefined})
  })
  it('captures an offer which immediately succeeds, but not a failed negotiation',()=>{
    expect(receipt(buyer(),{type:'COUNTER_OFFER',price:600,id:'accepted-bid'})[0]).toMatchObject({price:600,gain:400})
    expect(receipt(buyer(),{type:'COUNTER_OFFER',price:5000,id:'failed-bid'})).toEqual([])
  })
  it('counts consignment spread and commission, not the whole sale price',()=>{
    const s=buyer(200,1000)
    s.listings[0].consignment={owner:'委托人',commission:.2,expiresDay:4,agreedPrice:800}
    expect(receipt(s)[0]).toMatchObject({kind:'consignment',price:1000,gain:360,spread:200,commission:160})
    expect(receipt(s)[0].rate).toBeUndefined()
    expect(gameReducer(s,accept).cash-s.cash).toBe(360)
  })
  it('allows tiny consignments with zero rounded commission',()=>{
    const s=buyer(0,1);s.listings[0].consignment={owner:'委托人',commission:.2,expiresDay:4,agreedPrice:1}
    expect(receipt(s)[0]).toMatchObject({kind:'consignment',price:1,gain:0})
  })
  it('distinguishes acquisition savings and unsigned future commission from realized profit',()=>{
    expect(receipt(seller())).toEqual([])
    expect(gameReducer(seller(),accept).cards[0].costBasis).toBe(500)
    const s=seller('consign'),next=gameReducer(s,accept)
    expect(transactionReceipts(s,next,accept)).toEqual([])
    expect(next.cash).toBe(s.cash)
  })
  it('captures both employee settlement routes as nonblocking receipts',()=>{
    const s=buyer();s.xp=10000;s.staff={members:[{role:'cashier',name:'收银员',hiredDay:1,paidDay:1}],day:1,uses:{},highPriceThreshold:2000}
    expect(receipt(s,{type:'STAFF_CHECKOUT',id:'employee'})[0]).toMatchObject({automatic:true,gain:300})
    s.reception={...s.reception!,retail:s.reception!.active,active:undefined}
    const a:GameAction={type:'RETAIL_TICK',id:'retail'},next=gameReducer(s,a)
    expect(transactionReceipts(s,next,a)).toHaveLength(1)
    expect(transactionReceipts(s,next,a)[0]).toMatchObject({automatic:true,gain:300})
    expect(next.cash-s.cash).toBe(500)
  })
  it('does not reward declining, chatting, fakes exposed by a buyer or resetting',()=>{
    for(const type of ['DECLINE_CARD','CHAT_CUSTOMER','RESET'] as const)expect(receipt(buyer(),{type,id:'no-sale'} as GameAction)).toEqual([])
    const s=buyer();s.listings[0].card!.authenticity={counterfeit:true,quality:1,assessment:'unverified'};s.reception!.active!.scrutiny=0
    expect(receipt(s)).toEqual([])
    expect(gameReducer(s,accept).cash).toBe(s.cash)
  })
})

describe('inventory costs survive the complete acquisition and sale journey',()=>{
  it('retains exact batch totals when allocating cents across different card values',()=>{
    const cards=allocateCardCosts([1,3,9].map(value=>({value})),20)
    expect(cards.reduce((sum,c)=>sum+(c.costBasis??0),0)).toBeCloseTo(20,8)
    expect(cards[2].costBasis).toBeGreaterThan(cards[0].costBasis!)
    expect(allocateCardCosts(cards,undefined)).toBe(cards)
    expect(addCardCost({costBasis:12.34},180).costBasis).toBe(192.34)
    expect(addCardCost({},180)).toEqual({})
  })
  it('keeps sealed pack costs off the shelf and allocates opened cost',()=>{
    let s=createGame();delete s.supply
    const pack=packProduct(STARTER_SET)
    s.stock[pack.id]={...s.stock[pack.id],quantity:0};s.listings=[]
    s=gameReducer(s,{type:'BUY',product:pack,quantity:2,id:'buy-packs'})
    expect(s.stock[pack.id].unitCost).toBe(pack.cost)
    s=gameReducer(s,{type:'LIST_PRODUCT',productId:pack.id,quantity:1,price:pack.basePrice,id:'list-packs'})
    expect(s.listings).toHaveLength(0)
    s=gameReducer(s,{type:'UNLIST',listingId:'list-packs',id:'return-packs'})
    expect(s.stock[pack.id].unitCost).toBe(pack.cost)
    const before=s
    s=gameReducer(s,{type:'OPEN',productId:pack.id,packs:1,cards:Array(10).fill(raw),id:'open'})
    expect(s.cards.reduce((sum,c)=>sum+(c.costBasis??0),0)).toBeCloseTo(Math.max(0,pack.cost-(s.cash-before.cash)),2)
    const c=s.cards[0]
    s=gameReducer(s,{type:'LIST_CARD',uid:c.uid,price:100,id:'list-card'})
    expect(s.listings[0].card!.costBasis).toBe(c.costBasis)
    s=gameReducer(s,{type:'UNLIST',listingId:'list-card',id:'return-card'})
    expect(s.cards.at(-1)!.costBasis).toBe(c.costBasis)
    expect(validateSave(JSON.parse(JSON.stringify(s)))).toBe(true)
  })
  it('keeps legacy mixed stock unknown and explicitly records free startup stock',()=>{
    expect(createGame().listings).toHaveLength(0)
    expect(Object.values(createGame().stock)[0].unitCost).toBe(0)
    expect(blendedCost(undefined,3,10,2)).toBeUndefined()
    expect(blendedCost(undefined,0,10,2)).toBe(10)
    expect(blendedCost(0,2,10,2)).toBe(5)
  })
  it('returns legacy packs at weighted cost before employee restocking',()=>{
    const s=legacyWithPacks(),p=Object.values(s.stock)[0]
    s.xp=10000;s.stock[p.id]={...p,quantity:2,unitCost:20}
    s.listings[0]={...s.listings[0],quantity:2,unitCost:10}
    s.staff={members:[{role:'cashier',name:'收银员',hiredDay:1,paidDay:1}],day:1,uses:{},highPriceThreshold:300,shelves:{autoRestock:true,autoPrice:false,packTarget:4,cardTarget:1}}
    const migrated=parseSave(JSON.stringify(s)).state
    expect(migrated.stock[p.id]).toMatchObject({quantity:4,unitCost:15})
    expect(planShelfWork(migrated)).toBe(migrated)
    expect(migrated.listings).toHaveLength(0)
  })
  it('includes grading fees once even when the card returns later',()=>{
    const s=buyer(),card=s.listings[0].card!
    s.listings=[];s.reception=undefined;s.cards=[card];s.xp=7000;s.revenue=10000
    const a:GameAction={type:'GRADE',assessment:{method:'manual',inspectedFaces:['front','back']},uid:card.uid,agency:'CCIC',roll:.99,id:'grade'}
    const sent=gameReducer(s,a)
    expect(sent.gradingJobs[0].card.costBasis).toBe(380)
    expect(gameReducer(sent,a)).toBe(sent)
    const returned=awaitMail(sent)
    expect(returned.cards[0].costBasis).toBe(380)
  })
  it('records blind-box payment and allocates only the winning auction price',()=>{
    let s=buyer();s.cash=100000;s.xp=10000;s.businessClosedDay=1;s.reception={day:1,queue:[],completed:[]}
    s=gameReducer(s,{type:'PREPARE_BLIND_POOL',pool:[raw],rolls:[.5],id:'pool'})
    const drawn=gameReducer(s,{type:'DRAW_BLIND_BOX',roll:.5,id:'draw'})
    expect(drawn.cards.at(-1)!.costBasis).toBe(s.blindPool!.price)
    expect(s.cash-drawn.cash).toBe(drawn.cards.at(-1)!.costBasis)
    s.business!.auction.bidders.forEach(b=>b.ceiling=0)
    const won=gameReducer(s,{type:'AUCTION_BID',id:'win'})
    expect(won.business!.auction.status).toBe('won')
    expect(won.cards.reduce((sum,c)=>sum+(c.costBasis??0),0)).toBeCloseTo(s.cash-won.cash,2)
    expect(gameReducer(won,{type:'AUCTION_BID',id:'duplicate-win'})).toBe(won)
  })
  it('includes paid repair and in-game disguise fees on the individual card once',()=>{
    const s=buyer(),card=s.listings[0].card!
    s.listings=[];s.cards=[{...card,condition:{version:1,defects:[{id:'edge',kind:'edge',face:'front',severity:2,x:1,y:20,size:3,angle:0}]}}]
    s.staff={members:[{role:'restorer',name:'修复员',hiredDay:1,paidDay:1}],day:1,uses:{},highPriceThreshold:300}
    const a:GameAction={type:'RESTORE_CARD',uid:card.uid,roll:0,id:'repair'}
    const restored=gameReducer(s,a)
    expect(restored.cards[0].costBasis).toBe(200+s.cash-restored.cash)
    expect(gameReducer(restored,a)).toBe(restored)
    s.xp=60000;s.cards=[{...card,authenticity:{counterfeit:true,quality:1,assessment:'counterfeit'}}]
    s.staff.members=[{role:'forger',name:'制假员',hiredDay:1,paidDay:1}]
    const disguise:GameAction={type:'FORGE_CARD',uid:card.uid,id:'disguise'}
    const forged=gameReducer(s,disguise)
    expect(forged.cards[0].costBasis).toBe(400)
    expect(gameReducer(forged,disguise)).toBe(forged)
  })
  it('validates optional costs while preserving old saves',()=>{
    const s=buyer();expect(validateSave(JSON.parse(JSON.stringify(s)))).toBe(true)
    for(const cost of [-1,NaN,Infinity,1e15]){
      s.listings[0].card!.costBasis=cost;expect(validateSave(s)).toBe(false)
    }
    delete s.listings[0].card!.costBasis
    expect(validateSave(s)).toBe(true)
    Object.values(s.stock)[0].unitCost=-1;expect(validateSave(s)).toBe(false)
  })
})
