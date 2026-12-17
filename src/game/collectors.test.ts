import { describe, expect, it } from 'vitest'
import { createGame, gameReducer, ownPackCard } from './engine'
import { pickupQuote, printKey, registerPrints, seriesBonus, seriesMilestones } from './collectors'
import { parseSave, validateSave } from './storage'
import { assetBreakdown } from './finance'
import { dailyTradeTotals, gameStatistics } from './statistics'
import { transactionReceipts } from './transaction-feedback'
import type { Card, GameState } from './types'
import starter from '../../public/data/ja-SV8a.json'
import universe from '../../public/data/ja-S12a.json'
import climax from '../../public/data/ja-S8b.json'
import classic from '../../public/data/ja-SV2a.json'
import eevee from '../../public/data/ja-S6a.json'
import dream from '../../public/data/ja-SM11b.json'
import stars from '../../public/data/ja-SM12a.json'

const pool=starter.cards as Card[]
const ready=(state:GameState)=>gameReducer(state,{type:'PREPARE_BUSINESS',pool,rolls:[],id:'prepare'+state.day})
function opened(collectorAccess=true){
  const state=gameReducer(ready({...createGame(),randomSeed:'pickup-test',collectorAccess}),{type:'START_BUSINESS',id:'start'})
  const greeted=gameReducer(state,{type:'ACK_GUIDANCE',visitId:'opening-day-zhou',id:'welcome'})
  return gameReducer(greeted,{type:'OPEN',productId:'pack:ja:SV8a',packs:20,pool,cards:[],id:'box'})
}
function reserve(s:GameState){
  const card=s.cards.find(c=>pickupQuote(s,c))!
  const quote=pickupQuote(s,card)!
  const action={type:'BOOK_PICKUP' as const,uid:card.uid,price:quote.price,id:'reserve'}
  return {card,quote,action,booked:gameReducer(s,action)}
}

describe('collector appointments',()=>{
  it('charges for permanent access exactly once and rejects reservations before payment',()=>{
    const s=opened(false), unlock={type:'UNLOCK_COLLECTORS' as const,id:'access'}
    const poor={...s,cash:2999}
    expect(gameReducer(poor,unlock)).toBe(poor)
    const paid=gameReducer(s,unlock)
    expect(paid).toMatchObject({cash:2000,collectorAccess:true,xp:0,revenue:0})
    expect(paid.finance?.days.at(-1)?.expenses).toBe(3000)
    const restored=parseSave(JSON.stringify(paid)).state
    const rich={...restored,cash:5000}
    expect(gameReducer(rich,{...unlock,id:'again'})).toBe(rich)
    const {action,card,booked}=reserve(restored)
    expect(pickupQuote(s,card)).toBeUndefined()
    expect(gameReducer(s,action)).toBe(s)
    expect(booked.pickup?.card.uid).toBe(card.uid)
    expect(validateSave({...s,collectorAccess:1})).toBe(false)
  })
  it('keeps the reserved copy out of stock, retains its asset value and allows same-day cancellation',()=>{
    const s=opened(),{card,action,booked}=reserve(s)
    expect(booked.pickup?.card.uid).toBe(card.uid)
    expect(booked.cards).toHaveLength(199)
    expect(assetBreakdown(booked)).toEqual(assetBreakdown(s))
    expect(gameReducer(s,{...action,price:1})).toBe(s)
    expect(gameReducer(booked,{...action,id:'again'})).toBe(booked)
    expect(gameReducer(booked,{type:'LIST_CARD',uid:card.uid,price:100,id:'sell'})).toBe(booked)
    expect(validateSave({...booked,cards:s.cards})).toBe(false)
    expect(validateSave({...booked,pickup:{...booked.pickup,price:-1}})).toBe(false)
    const back=gameReducer(booked,{type:'CANCEL_PICKUP',uid:card.uid,id:'cancel'})
    expect(back.pickup).toBeUndefined()
    expect(back.cards.at(-1)?.uid).toBe(card.uid)
    expect(back.discoveries).toEqual(s.discoveries)
  })

  it('honors the price after reload and pays exactly once when the doors open',()=>{
    const {booked,card,quote}=reserve(opened())
    const closed=gameReducer(booked,{type:'CLOSE_BUSINESS',id:'close'})
    expect(gameReducer(closed,{type:'CANCEL_PICKUP',uid:card.uid,id:'late'})).toBe(closed)
    const tomorrow=gameReducer(closed,{type:'NEXT_DAY',id:'night',rolls:[]})
    const restored=parseSave(JSON.stringify({...tomorrow,collectorAccess:undefined})).state
    expect(restored.cash).toBe(booked.cash)
    const morning=ready(gameReducer(restored,{type:'DISMISS_DAY_REPORT',day:1,id:'report'}))
    const start={type:'START_BUSINESS' as const,id:'deliver'}
    const paid=gameReducer(morning,start)
    expect(paid.pickup).toBeUndefined()
    expect(paid.cash-morning.cash).toBe(quote.price)
    expect(paid.revenue).toBe(quote.price)
    expect(paid.xp).toBe(quote.price)
    expect(paid.achievements?.turnover).toBe(quote.price)
    expect(dailyTradeTotals(paid)).toMatchObject({revenue:quote.price,units:1})
    expect(gameStatistics(paid,'day',2,2).categories).toContainEqual(expect.objectContaining({id:'pickups',amount:quote.price}))
    expect(transactionReceipts(morning,paid,start)[0].price).toBe(quote.price)
    expect(gameReducer(paid,{...start,id:'retry'})).toBe(paid)
    expect(validateSave(paid)).toBe(true)
  })
})

describe('print collection and quick stocking',()=>{
  it('counts only distinct known prints, including legacy holdings, and scales rewards to each pool',()=>{
    for(const data of [starter,universe,climax,classic,eevee,dream,stars]){
      const cards=(data.cards as Card[]).map((c,i)=>ownPackCard(c,'owned-'+i,1))
      const goals=seriesMilestones(data.set.id)
      expect(goals.at(-1)).toBe(cards.length)
      const state=registerPrints(createGame(),[...cards,...cards])
      expect(state.discoveries).toHaveLength(cards.length)
      expect(seriesBonus(state,data.set.id)).toBe(15)
    }
    const s=opened(),card=s.cards[0]
    const legacy={...s,discoveries:undefined,cards:[card,{...s.cards[1],authenticity:undefined}]}
    expect(parseSave(JSON.stringify(legacy)).state.discoveries).toEqual([printKey(card)])
  })
  it('stocks only approved ungraded copies and rejects duplicate, oversized or stale selections atomically',()=>{
    const s=opened(),uids=s.cards.slice(0,6).map(c=>c.uid)
    const action={type:'STOCK_CARDS' as const,uids,id:'batch'}
    for(const invalid of [[],[uids[0],uids[0]],[...uids,s.cards[6].uid],[uids[0],'missing']]){
      expect(gameReducer(s,{...action,uids:invalid})).toBe(s)
    }
    const next=gameReducer(s,action)
    expect(next.cards).toHaveLength(194)
    expect(next.listings.map(l=>l.card?.uid)).toEqual(uids)
    expect(gameReducer(next,{...action,id:'again'})).toBe(next)
    expect(validateSave(next)).toBe(true)
  })
})
