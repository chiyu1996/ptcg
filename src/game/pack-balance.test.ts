import { afterEach, describe, expect, it, vi } from 'vitest'
import { createGame, gameReducer } from './engine'
import { packProduct, STARTER_SET } from './catalog'
import { cardValue } from './valuation'
import { getFinanceDays } from './finance'
import { readSave, SAVE_KEY, validateSave } from './storage'
import type { Card, GameState } from './types'
import { drawPackOpening } from './pull-rates'
import { openingSupport, starterSupportRemaining } from './pack-support'
import japanese from '../../public/data/ja-SV8a.json'

const pack=packProduct(STARTER_SET)
const ordinary:Card={id:'SV8a-001',localId:'001',name:'スボミー',setId:'SV8a',setName:'太晶庆典 ex',language:'ja',image:'/images/eevee.webp',source:'TCGdex'}
const open=(s:GameState,packs=1,id='balanced-open',cards=Array(packs*10).fill(ordinary))=>gameReducer(s,{type:'OPEN',productId:pack.id,packs,cards,id})

describe('new-shop pack affordability and finite opening support',()=>{
  afterEach(()=>vi.unstubAllGlobals())
  it('prices starter packs in the ordinary retail range without changing the real card price',()=>{
    expect(pack.cost).toBe(18)
    expect(pack.basePrice).toBe(24)
    expect(cardValue(ordinary)).toBe(1)
    const bought=gameReducer({...createGame(),supply:undefined},{type:'BUY',product:pack,quantity:5,id:'supplies'})
    expect(bought.cash).toBe(4910)
  })
  it('pays the shortfall to an 80% base-value floor, once per eligible pack',()=>{
    const before=createGame(),after=open(before)
    // ceil(¥18 × 80%) - ten actual ¥1 cards = ¥5, including free starter stock.
    expect(after.cash).toBe(before.cash+5)
    expect(after.cards.reduce((n,c)=>n+c.value,0)).toBe(10)
    expect(after.packsOpened).toBe(1)
    expect(after.stock[pack.id].quantity).toBe(before.stock[pack.id].quantity-1)
    expect(after.revenue).toBe(0)
    expect(after.xp).toBe(0)
    expect(getFinanceDays(after).at(-1)?.income).toBe(5)
    expect(after.ledger.some(l=>l.amount===5&&l.text.includes('开包补贴'))).toBe(true)
    expect(open(after)).toBe(after)
    expect(validateSave(JSON.parse(JSON.stringify(after)))).toBe(true)
  })
  it('settles each pack separately in a five-pack opening, including the last eligible pack',()=>{
    const source=createGame(),before={...source,packsOpened:29}
    const after=open(before,5)
    expect(after.cash-before.cash).toBe(5)
    expect(after.cards).toHaveLength(50)
    expect(after.packsOpened).toBe(34)
    const all=open(source,5)
    expect(all.cash-source.cash).toBe(25)
    const valuable={...ordinary,id:'SV8a-217',localId:'217',name:'ブラッキーex'}
    const mixed=open(source,2,'mixed',[valuable,...Array(19).fill(ordinary)])
    expect(mixed.cash-source.cash).toBe(5)
  })
  it('does not subsidize valuable pulls, later openings, other sets, invalid inputs or missing stock',()=>{
    const s=createGame(),valuable={...ordinary,id:'SV8a-217',localId:'217'}
    expect(open(s,1,'valuable',Array(10).fill(valuable)).cash).toBe(s.cash)
    expect(open({...s,packsOpened:30}).cash).toBe(s.cash)
    expect(open({...s,stock:{...s.stock,[pack.id]:{...s.stock[pack.id],quantity:0}}})).toMatchObject({cash:s.cash,packsOpened:0})
    expect(open(s,1,'invalid',[ordinary])).toBe(s)
    const other=packProduct({...STARTER_SET,id:'S12a'})
    const otherState={...s,packProgression:{unlocked:2},stock:{...s.stock,[other.id]:{...other,quantity:1}}}
    expect(gameReducer(otherState,{type:'OPEN',productId:other.id,packs:1,cards:Array(10).fill({...ordinary,setId:'S12a'}),id:'other'}).cash).toBe(s.cash)
  })
  it('cannot reset support by reloading or moving to another day',()=>{
    const state=open({...createGame(),packsOpened:29}),store=new Map([[SAVE_KEY,JSON.stringify(state)]])
    vi.stubGlobal('localStorage',{getItem:(k:string)=>store.get(k),setItem:(k:string,v:string)=>store.set(k,v)})
    const restored=readSave().state
    expect(restored.cash).toBe(state.cash)
    expect(open(restored,1,'after-reload').cash).toBe(state.cash)
    const next=gameReducer(restored,{type:'NEXT_DAY',rolls:[0],id:'next'})
    expect(open(next,1,'after-day').cash).toBe(next.cash)
  })
  it('keeps 30 paid starter packs affordable with the real Japanese pool, then stops granting cash',()=>{
    for (const data of [japanese]) {
      const pool=data.cards as Card[],product=packProduct(data.set as typeof STARTER_SET)
      let state=createGame(),seed=42
      delete state.supply // Legacy single-pack purchases
      // Start with no free stock, so every opening must actually be paid for.
      state={...state,stock:{...state.stock,[product.id]:{...product,quantity:0}}}
      const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
      let paid=0,grants=0
      for(let i=0;i<30;i++){
        const bought=gameReducer(state,{type:'BUY',product,quantity:1,id:`buy-${i}`})
        expect(bought.cash).toBe(state.cash-18)
        paid+=18
        const cards=drawPackOpening(pool,10,random).cards,support=openingSupport(bought,product,cards,1)
        expect(cards.reduce((n,c)=>n+cardValue(c),0)+support.amount).toBeGreaterThanOrEqual(15)
        const after=gameReducer(bought,{type:'OPEN',productId:product.id,packs:1,cards,id:`open-${i}`})
        expect(after.cash-bought.cash).toBe(support.amount)
        expect(after.cash).toBeGreaterThanOrEqual(5000-paid)
        grants+=support.amount
        state=after
      }
      expect(state.packsOpened).toBe(30)
      expect(state.cards).toHaveLength(300)
      expect(state.cash).toBe(5000-540+grants)
      expect(state.xp).toBe(0)
      expect(state.revenue).toBe(0)
      expect(starterSupportRemaining(state)).toBe(0)
      const bought=gameReducer(state,{type:'BUY',product,quantity:1,id:'last-buy'})
      const after=gameReducer(bought,{type:'OPEN',productId:product.id,packs:1,cards:drawPackOpening(pool,10,()=>0).cards,id:'last-open'})
      expect(after.cash).toBe(bought.cash)
      expect(validateSave(JSON.parse(JSON.stringify(after)))).toBe(true)
    }
  })
})
