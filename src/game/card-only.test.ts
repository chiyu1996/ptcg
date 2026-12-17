import { afterEach, describe, expect, it, vi } from 'vitest'
import { createGame, gameReducer, ownCard } from './engine'
import { retireMerchandise } from './retire-merchandise'
import { readSave, SAVE_KEY, validateSave } from './storage'
import type { GameState, Product } from './types'

const sleeves:Product={id:'sleeves',name:'旧卡套',kind:'sleeves',cost:45,basePrice:79}
const legacy=():GameState=>{
 const s=createGame()
 return {...s,stock:{...s.stock,sleeves:{...sleeves,quantity:3}},listings:[...s.listings,{id:'old-shelf',kind:'product',productId:'sleeves',name:sleeves.name,quantity:2,price:999,basePrice:79}]}
}

describe('card-focused stock and legacy migration',()=>{
 afterEach(()=>vi.unstubAllGlobals())
 it('starts with only sealed packs in stock and on shelves',()=>{
  const s=createGame()
  expect(Object.values(s.stock).every(p=>p.kind==='pack')).toBe(true)
  expect(s.listings.every(l=>l.kind==='card'||s.stock[l.productId!]?.kind==='pack')).toBe(true)
 })
 it('blocks buying, listing or selling retired products at the economic boundary',()=>{
  const s=legacy()
  expect(gameReducer(s,{type:'BUY',product:sleeves,quantity:1,id:'buy'})).toBe(s)
  expect(gameReducer(s,{type:'LIST_PRODUCT',productId:'sleeves',quantity:1,price:79,id:'list'})).toBe(s)
  expect(gameReducer(s,{type:'CUSTOMER_VISIT',listingId:'old-shelf',customer:0,roll:0,id:'sale'})).toBe(s)
 })
 it('returns unlisted and reserved quantities at cost exactly once without progression',()=>{
  const s=legacy(),card=ownCard({id:'SV8a-1',localId:'1',name:'伊布',image:'/images/eevee.webp',setId:'SV8a',setName:'SV8a',language:'ja',source:'TCGdex'},'kept',1)
  s.cards=[card]
  const n=retireMerchandise(s)
  expect(n.cash).toBe(s.cash+225);expect(n.revenue).toBe(s.revenue);expect(n.xp).toBe(s.xp)
  expect(n.stock.sleeves).toBeUndefined();expect(n.listings.some(l=>l.id==='old-shelf')).toBe(false)
  expect(n.cards).toBe(s.cards);expect(n.cards[0]).toBe(card);expect(n.history).toBe(s.history)
  expect(n.ledger[0]).toMatchObject({amount:225,kind:'refund'})
  expect(n.finance?.days.at(-1)?.income).toBe(225);expect(retireMerchandise(n)).toBe(n)
  expect(validateSave(n)).toBe(true)
 })
 it('loads old stock without resetting, and a persisted migrated save never refunds twice',()=>{
  const s=legacy(),storage=new Map([[SAVE_KEY,JSON.stringify(s)]])
  vi.stubGlobal('localStorage',{getItem:(k:string)=>storage.get(k),setItem:(k:string,v:string)=>storage.set(k,v)})
  const result=readSave();expect(result.state.cash).toBe(s.cash+225);expect(result.warning).toContain('进货价')
  storage.set(SAVE_KEY,JSON.stringify(result.state))
  const again=readSave();expect(again.state.cash).toBe(result.state.cash);expect(again.state.ledger.filter(l=>l.kind==='refund')).toHaveLength(1)
  expect(again.state.stock.sleeves).toBeUndefined()
 })
})
