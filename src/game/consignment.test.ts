import { withSingles } from './shelf-fixture'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createGame, gameReducer } from './engine'
import { cardValue } from './valuation'
import { consignmentBasePrice, consignmentSettlement } from './consignment'
import { ownerOf } from './owner'
import { assetBreakdown } from './finance'
import { readSave, SAVE_KEY, validateSave } from './storage'
import type { Card, GameAction, GameState, Listing } from './types'

const raw:Card={id:'SV8a-223',localId:'223',name:'イーブイex',image:'/images/eevee.webp',setId:'SV8a',setName:'太晶庆典',language:'ja',source:'TCGdex',rarity:'SAR'}
let seq=0
const step=(s:GameState,a:Omit<GameAction,'id'>)=>gameReducer(s,{...a,id:`consignment-${seq++}`} as GameAction)
const command=(s:GameState,type:'NEXT_CUSTOMER'|'SEAT_CUSTOMER'|'CHAT_CUSTOMER'|'COUNTER_ACCEPT')=>step(s,{type})
const bid=(s:GameState,price:number)=>gameReducer(s,{type:'COUNTER_OFFER',price,id:`consignment-${seq++}`})
function client() {
  let s=gameReducer(createGame(),{type:'PREPARE_BUSINESS',pool:[raw],rolls:[.5],id:'business'})
  const o=s.business!.offers.find(o=>o.kind==='consign')!
  o.asking=1000;o.minimum=800;o.card={...o.card,value:1100,authenticity:{counterfeit:false,quality:1,assessment:'genuine'}}
  s.business!.events=[];s.listings=[]
  s.reception={day:1,queue:[{id:'owner-client',kind:'consign',offerId:o.id,customer:1,insight:2,scrutiny:.99}],completed:[]}
  s=command(command(s,'NEXT_CUSTOMER'),'SEAT_CUSTOMER')
  return s
}
function shop(basePrice=1000,price=1000) {
  const s=client(),offer=s.business!.offers.find(o=>o.kind==='consign')!
  s.business!.offers=[];s.listings=[{id:'consign-shelf',kind:'card',name:raw.name,card:offer.card,quantity:1,price,basePrice:1100,consignment:{owner:'委托人',commission:.2,expiresDay:4,agreedPrice:basePrice}}]
  s.reception={day:1,queue:[],completed:[]}
  return s
}
function buyer(s=shop(),wallet=3000) {
  s.reception={day:1,queue:[{id:'buyer',kind:'buy',customer:1,insight:5,scrutiny:.99,wallet}],completed:[]}
  return command(command(s,'NEXT_CUSTOMER'),'SEAT_CUSTOMER')
}
afterEach(()=>vi.unstubAllGlobals())

describe('valuable consignment offers and negotiated contracts',()=>{
  it('gives ordinary sellers a valuable first card while keeping consignment cards expensive',()=>{
    const common={...raw,id:'common',localId:'1',name:'普通卡',rarity:'C'},gold={...raw,id:'gold',localId:'230',name:'稀有卡',rarity:'UR'}
    for(const roll of [0,.1,.5,.99]){
      const s=gameReducer(createGame(),{type:'PREPARE_BUSINESS',pool:[common,raw,gold],rolls:[roll],id:'valuable'})
      const consigned=s.business!.offers.filter(o=>o.kind==='consign')
      expect(consigned.every(o=>cardValue(o.card)>=250&&[raw.id,gold.id].includes(o.card.id))).toBe(true)
      const sellers=s.business!.offers.filter(o=>o.kind==='sell')
      for(const visitId of new Set(sellers.map(o=>o.visitId)))expect(cardValue(sellers.find(o=>o.visitId===visitId)!.card)).toBeGreaterThanOrEqual(25)
      expect(sellers.every(o=>[common.id,raw.id,gold.id].includes(o.card.id))).toBe(true)
      expect(gameReducer(s,{type:'PREPARE_BUSINESS',pool:[common],rolls:[0],id:'again'})).toBe(s)
      expect(validateSave(JSON.parse(JSON.stringify(s)))).toBe(true)
    }
  })
  it('falls back to the expensive end of a limited source pool without inventing values',()=>{
    const pool=Array.from({length:10},(_,i)=>({...raw,id:`card-${i}`,localId:'1',name:'普通卡',rarity:i===9?'SR':'C'}))
    for(const roll of [0,.5,.99]){
      const s=gameReducer(createGame(),{type:'PREPARE_BUSINESS',pool,rolls:[roll],id:'limited'})
      expect(s.business!.offers.filter(o=>o.kind==='consign').every(o=>o.card.id==='card-9'&&o.card.value===80)).toBe(true)
    }
    const tiny=gameReducer(createGame(),{type:'PREPARE_BUSINESS',pool:[pool[0]],rolls:[0],id:'tiny'})
    expect(tiny.business!.offers.filter(o=>o.kind==='consign').every(o=>o.card.id===pool[0].id&&o.card.value===1)).toBe(true)
  })
  it('negotiates a lower base price after chatting, with no advance payment even at zero cash',()=>{
    const s={...client(),cash:0},rejected=bid(s,750)
    expect(rejected.reception!.active).toMatchObject({stage:'negotiating',attempts:1})
    expect(rejected.cash).toBe(0);expect(rejected.listings).toHaveLength(0)
    const talked=command(rejected,'CHAT_CUSTOMER'),signed=bid(talked,750)
    expect(signed.reception!.active).toMatchObject({result:'consigned',offer:750})
    expect(signed.listings[0]).toMatchObject({price:750,consignment:{agreedPrice:750,commission:.2,expiresDay:4}})
    expect(signed.cash).toBe(0);expect(signed.cards).toHaveLength(0);expect(signed.revenue).toBe(0);expect(signed.xp).toBe(0)
    expect(assetBreakdown(signed).cards).toBe(0);expect(validateSave(signed)).toBe(true)
    expect(bid({...signed,processed:[]},750).listings).toHaveLength(1)
  })
  it('can decline lowball contracts, sign when exhausted, and refuses a full shelf',()=>{
    let s=client();for(let i=0;i<3;i++)s=bid(s,1)
    expect(s.reception!.active!.finalOffer).toBe(true);expect(s.listings).toHaveLength(0)
    s=gameReducer(s,{type:'DECLINE_CARD',id:'decline-final-contract'})
    expect(s.reception!.active!.result).toBe('declined')
    const tired=client();tired.owner={...ownerOf(tired),stamina:1}
    const signed=command(tired,'COUNTER_ACCEPT');expect(signed.reception!.active!.result).toBe('consigned');expect(ownerOf(signed).stamina).toBe(1);expect(signed.cash).toBe(tired.cash)
    const full=client();full.listings=withSingles(42).listings
    expect(bid(full,1000)).toBe(full)
  })
})

describe('consignment spread and fixed-base commission',()=>{
  it('earns 400 from a 1000 base and 1200 sale, with conversation unlocking a buyer premium',()=>{
    const s=buyer(),refused=bid(s,1200)
    expect(refused.reception!.active!.stage).toBe('negotiating');expect(refused.cash).toBe(s.cash)
    const sold=bid(command(refused,'CHAT_CUSTOMER'),1200)
    expect(sold.reception!.active).toMatchObject({result:'sold',offer:1200,amount:400,wallet:1800})
    expect(sold.cash-s.cash).toBe(400);expect(sold.revenue-s.revenue).toBe(400);expect(sold.xp-s.xp).toBe(400)
    expect(sold.customerVisits![0].amount).toBe(400);expect(sold.finance!.days[0].income).toBe(400)
    expect(sold.finance!.days[0].entries.at(-1)).toMatchObject({kind:'consignment',amount:400})
    expect(sold.ledger[0].text).toContain('差价 ¥200 + 佣金 ¥200');expect(sold.ledger[0].text).toContain('委托人 ¥800')
    expect(sold.listings).toHaveLength(0);expect(sold.cards).toHaveLength(0);expect(validateSave(sold)).toBe(true)
    expect(bid({...sold,processed:[]},1200).cash).toBe(sold.cash)
    const closed=gameReducer(sold,{type:'NEXT_DAY',rolls:[0],id:'close'})
    expect(closed.history.at(-1)).toMatchObject({revenue:400,units:1});expect(closed.cash).toBe(sold.cash)
  })
  it('bases rounded commission on the contract and never on the selling price',()=>{
    const l=shop(1003,1200).listings[0]
    expect(consignmentSettlement(l)).toEqual({basePrice:1003,commission:201,spread:197,ownerPayout:802,shopIncome:398})
    expect(consignmentSettlement(l,1003).shopIncome).toBe(201)
    expect(consignmentSettlement(l,1300).ownerPayout).toBe(802)
  })
  it('keeps a valid save when a tiny fallback consignment rounds down to zero commission',()=>{
    const s=buyer(shop(1,1)),n=command(s,'COUNTER_ACCEPT')
    expect(n.reception!.active).toMatchObject({result:'sold',amount:0,wallet:2999})
    expect(n.cash).toBe(s.cash);expect(n.listings).toHaveLength(0);expect(n.customerVisits![0]).toMatchObject({purchased:true,amount:0})
    expect(validateSave(JSON.parse(JSON.stringify(n)))).toBe(true)
  })
  it('rechecks later cards against the wallet after a consignment premium consumes more of the budget',()=>{
    const s=shop(),extra={...s.listings[0],id:'another-card',consignment:undefined,card:{...s.listings[0].card!,uid:'another-card'}}
    s.listings.push(extra)
    s.reception!.queue=[{id:'buyer',kind:'buy',customer:1,insight:5,scrutiny:.99,wallet:2000,items:s.listings.map(l=>({id:l.id,listingId:l.id,status:'pending'}))}]
    let n=command(command(s,'NEXT_CUSTOMER'),'SEAT_CUSTOMER')
    expect(n.reception!.active!.items!.filter(i=>i.status==='pending')).toHaveLength(2)
    n=bid(command(n,'CHAT_CUSTOMER'),1200)
    expect(n.reception!.active).toMatchObject({result:'sold',wallet:800,amount:400})
    n=gameReducer(n,{type:'NEXT_CARD',id:'next-over-budget'})
    expect(n.reception!.active!.items!.filter(i=>i.status==='pending')).toHaveLength(0)
    expect(n.listings.map(l=>l.id)).toEqual(['another-card']);expect(n.reception!.active!.wallet).toBe(800)
    expect(n.customerVisits).toHaveLength(1);expect(validateSave(n)).toBe(true)
  })
  it('keeps the agreed base fixed through multiple shelf price changes and old-save migration',()=>{
    const s=shop();delete s.listings[0].consignment!.agreedPrice
    vi.stubGlobal('localStorage',{getItem:(key:string)=>key===SAVE_KEY?JSON.stringify(s):null,setItem:vi.fn()})
    const loaded=readSave().state
    expect(loaded.listings[0].consignment!.agreedPrice).toBe(1000)
    for(const state of [s,loaded]){
      const changed=gameReducer(state,{type:'REPRICE',listingId:'consign-shelf',price:1400,id:'raise'})
      const lowered=gameReducer(changed,{type:'REPRICE',listingId:'consign-shelf',price:1200,id:'lower'})
      expect(lowered.listings[0]).toMatchObject({price:1200,consignment:{agreedPrice:1000}})
      expect(consignmentBasePrice(lowered.listings[0])).toBe(1000);expect(consignmentSettlement(lowered.listings[0]).shopIncome).toBe(400)
      expect(validateSave(JSON.parse(JSON.stringify(lowered)))).toBe(true)
      expect(gameReducer(lowered,{type:'REPRICE',listingId:'consign-shelf',price:999,id:'under'})).toBe(lowered)
    }
    expect(s.listings[0].consignment!.agreedPrice).toBeUndefined()
  })
  it('blocks prices below the contract, beyond wallet cash and on reserved shelf stock',()=>{
    const s=buyer(shop(),1100)
      for(const price of [999,NaN,Infinity,1_000_001])expect(bid(s,price)).toBe(s)
      const refused=bid(s,1200)
      expect(refused.cash).toBe(s.cash);expect(refused.reception!.active!.offer).toBeLessThanOrEqual(1100)
    expect(gameReducer(s,{type:'REPRICE',listingId:'consign-shelf',price:1100,id:'reserved'})).toBe(s)
    const talked=command(s,'CHAT_CUSTOMER'),sold=bid(talked,1100)
    expect(sold.reception!.active).toMatchObject({result:'sold',wallet:0,amount:300});expect(sold.cash-s.cash).toBe(300)
  })
  it('uses the same net settlement for legacy checkout and staff without changing the contract',()=>{
    const old={...shop(1000,1200),reception:undefined}
    const sold=gameReducer(old,{type:'CUSTOMER_VISIT',listingId:'consign-shelf',customer:0,roll:0,id:'legacy-sale'})
    expect(sold.cash-old.cash).toBe(400);expect(sold.ledger[0].text).toContain('佣金 ¥200')
    const s=buyer(shop(800,1000));s.staff={day:1,highPriceThreshold:2000,uses:{},members:[{role:'cashier',name:'收银员',hiredDay:1,paidDay:1}]}
    const n=gameReducer(s,{type:'STAFF_CHECKOUT',id:'cashier-sale'})
    expect(n.reception!.active).toMatchObject({result:'sold',amount:360,autoHandled:true,wallet:2000})
    expect(n.cash-s.cash).toBe(360);expect(n.owner!.stamina).toBe(s.owner!.stamina)
  })
  it('preserves counterfeit detection and never credits proceeds when a buyer spots the fake',()=>{
    const s=buyer();s.listings[0].card!.authenticity={counterfeit:true,quality:1,assessment:'unverified'};s.reception!.active!.scrutiny=0
    const n=bid(command(s,'CHAT_CUSTOMER'),1200)
    expect(n.reception!.active!.result).toBe('exposed');expect(n.cash).toBe(s.cash);expect(n.revenue).toBe(s.revenue)
    expect(n.listings[0].consignment!.agreedPrice).toBe(1000);expect(n.owner!.reputation).toBe(52)
  })
  it('returns canceled or expired property without crediting money or adding a player-owned card',()=>{
    for(const s of [shop(),{...shop(),day:4}]){
      const n=gameReducer(s,s.day===4?{type:'NEXT_DAY',rolls:[0],id:'expire'}:{type:'UNLIST',listingId:'consign-shelf',id:'return'})
      expect(n.cash).toBe(s.cash);expect(n.cards).toHaveLength(0);expect(n.listings).toHaveLength(0);expect(n.revenue).toBe(0)
    }
  })
  it('rejects malformed agreed prices without rejecting legacy contracts',()=>{
    const s=shop();expect(validateSave(s)).toBe(true)
    for(const agreedPrice of [-1,0,NaN,Infinity,.5,1001,1_000_001]){
      const l:Listing={...s.listings[0],consignment:{...s.listings[0].consignment!,agreedPrice}}
      expect(validateSave({...s,listings:[l]})).toBe(false)
    }
    delete s.listings[0].consignment!.agreedPrice;expect(validateSave(s)).toBe(true)
  })
})
