import { describe, expect, it } from 'vitest'
import { createGame, gameReducer } from './engine'
import { assetBreakdown } from './finance'
import { closingVisit, residentVisit } from './resident'
import { withSingles } from './shelf-fixture'
import { parseSave, validateSave } from './storage'
import { boxesLeft, supplyOf } from './supply'
import type { GameState } from './types'

const pool=[withSingles(1).listings[0].card!]
const prepare=(s:GameState)=>gameReducer(s,{type:'PREPARE_BUSINESS',id:'ready-'+s.day,rolls:[],pool})
const order=(s:GameState,boxes=1,setId='SV8a')=>gameReducer(s,{type:'ORDER_BOXES',setId,boxes,id:'order-'+setId})
const upgrade=(s:GameState)=>gameReducer(s,{type:'UNLOCK_PACK',setId:'S12a',id:'upgrade'})
function welcome(){
  const s=gameReducer(prepare({...createGame(),randomSeed:'ui-55'}),{type:'START_BUSINESS',id:'start'})
  return gameReducer(s,{type:'ACK_GUIDANCE',visitId:residentVisit(s)!.id,id:'welcome'})
}
const meet=()=>gameReducer(welcome(),{type:'MEET_SUPPLIER',id:'meet'})
const tomorrow=(s:GameState)=>gameReducer(gameReducer(s,{type:'CLOSE_BUSINESS',id:'close'}),{type:'NEXT_DAY',id:'night',rolls:[]})

describe('phone supply',()=>{
  it('requires the introduction, validates orders and blocks direct purchases',()=>{
    const s=welcome()
    expect(order(s)).toBe(s)
    expect(upgrade(s)).toBe(s)
    const open=meet()
    for(const count of [0,-1,1.5,NaN,2])expect(order(open,count)).toBe(open)
    for(const set of ['unknown','S12a'])expect(order(open,1,set)).toBe(open)
    const poor={...open,cash:359}
    expect(order(poor)).toBe(poor)
    expect(gameReducer(open,{type:'BUY',product:Object.values(open.stock)[0],quantity:1,id:'direct'})).toBe(open)
    expect(supplyOf({...s,supply:undefined}).introduced).toBe(true)
  })
  it('shares the daily quota and delivers prepaid orders once across save/load',()=>{
    const open=meet(),one=order(open)
    expect(one.cash).toBe(4640)
    expect(boxesLeft(one)).toBe(0)
    expect(assetBreakdown(one).total).toBe(assetBreakdown(open).total)
    expect(order(one)).toBe(one)
    const upgraded=upgrade(one)
    expect(boxesLeft(upgraded)).toBe(1)
    const two=order(upgraded,1,'S12a')
    expect(two.stock).toEqual(open.stock)
    expect(two).toMatchObject({cash:3400,xp:0,revenue:0})
    expect(two.finance?.days.at(-1)?.expenses).toBe(1600)
    expect(boxesLeft(two)).toBe(0)
    const saved=parseSave(JSON.stringify(two)).state
    const next=tomorrow(saved)
    expect(next.cash).toBe(3400)
    expect(next.stock['pack:ja:SV8a']).toMatchObject({quantity:60,freePacks:40,unitCost:18})
    expect(next.stock['pack:ja:S12a']).toMatchObject({quantity:20,unitCost:22})
    expect(next.supply).toMatchObject({delivered:2,ordered:0,orders:[]})
    expect(boxesLeft(next)).toBe(2)
    expect(validateSave(next)).toBe(true)
    const ready=prepare(gameReducer(next,{type:'DISMISS_DAY_REPORT',day:1,id:'report'}))
    expect(ready.supply?.peer?.name).toBe('季姐')
    expect(prepare(ready).supply).toEqual(ready.supply)
    expect(ready.stock).toEqual(next.stock)
  })
  it('rejects corrupt prices and counts and lets the supplier return after a missed visit',()=>{
    const s=order(meet())
    expect(validateSave({...s,supply:{...s.supply,ordered:0}})).toBe(false)
    expect(validateSave({...s,supply:{...s.supply,orders:[{setId:'SV8a',boxes:1,total:1}]}})).toBe(false)
    const next=tomorrow(welcome())
    const ready=prepare(gameReducer(next,{type:'DISMISS_DAY_REPORT',day:1,id:'report'}))
    const opened=gameReducer(ready,{type:'START_BUSINESS',id:'start2'})
    expect(closingVisit(opened,true)?.kind).toBe('supplier')
  })
})
