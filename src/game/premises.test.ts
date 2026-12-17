import { describe, expect, it } from 'vitest'
import { createGame, gameReducer } from './engine'
import { parseSave, validateSave } from './storage'
import { premisesOf, SHOP_TIERS, weeklyRent } from './shop-tiers'
import { relocationRequirements } from './premises'
import { shelfCapacity } from './progression'
import { prepareReception } from './reception'
import { ledgerGroup } from './statistics-ledger'
import { assetBreakdown, getFinanceDays } from './finance'
import type { GameState } from './types'

const ready=():GameState=>({...createGame(),day:2,businessOpenedDay:1,cash:5_000_000,xp:60_000,revenue:600_000,owner:{...createGame().owner!,reputation:100}})
const move=(s:GameState,id=`move-${premisesOf(s).tier}`)=>gameReducer(s,{type:'UPGRADE_PREMISES',fromTier:premisesOf(s).tier,id})
const raw={id:'SV8a-223',localId:'223',name:'イーブイex',image:'/images/eevee.webp',setId:'SV8a',setName:'SV8a',language:'ja' as const,source:'TCGdex',rarity:'SAR'}

describe('the shop route to the top of the tower',()=>{
  it('keeps legacy XP shops at the starting location and rent without touching money',()=>{
    const old=ready();delete old.premises
    const loaded=parseSave(JSON.stringify(old)).state
    expect(premisesOf(loaded).tier).toBe(1);expect(weeklyRent(loaded)).toBe(300)
    expect(loaded.cash).toBe(old.cash);expect(loaded.xp).toBe(old.xp);expect(loaded.resident?.debt).toBe(0)
  })
  it('deducts the move once, records its cost and leaves all merchandise intact',()=>{
    const s=ready(),capacity=shelfCapacity(s),n=move(s)
    expect(n.cash).toBe(s.cash-SHOP_TIERS[1].fee);expect(premisesOf(n)).toEqual({tier:2,movedDay:2})
    expect(n.cards).toEqual(s.cards);expect(n.listings).toEqual(s.listings);expect(n.stock).toEqual(s.stock)
    expect(n.revenue).toBe(s.revenue);expect(n.xp).toBe(s.xp);expect(n.owner).toBe(s.owner)
    expect(shelfCapacity(n)).toBe(SHOP_TIERS[1].cabinet.columns*SHOP_TIERS[1].cabinet.rows);expect(shelfCapacity(n)).toBeGreaterThan(capacity)
    expect(getFinanceDays(n).find(d=>d.day===2)?.expenses).toBe(6000)
    expect(ledgerGroup(n.ledger[0])).toBe('relocation')
    expect(assetBreakdown(n).total).toBe(assetBreakdown(s).total-6000)
    expect(validateSave(JSON.parse(JSON.stringify(n)))).toBe(true)
    expect(gameReducer(n,{type:'UPGRADE_PREMISES',fromTier:1,id:'move-1'})).toBe(n)
    expect(gameReducer(n,{type:'UPGRADE_PREMISES',fromTier:1,id:'stale-click'})).toBe(n)
  })
  it.each([
    ['level',{xp:0}],['cash',{cash:5999}],['reputation',{owner:{...ready().owner!,reputation:34}}],
    ['revenue',{revenue:1199}],['open business',{businessOpenedDay:2}],['unread report',{pendingDayReport:1}],
    ['old debt',{resident:{...ready().resident!,debt:300,visits:[{id:'rent-7',kind:'rent' as const,day:7}]}}],
  ])('blocks a move when %s is missing',(_label,patch)=>{
    const s={...ready(),...patch}
    expect(relocationRequirements(s).some(c=>!c.met)).toBe(true)
    expect(move(s)).toBe(s)
  })
  it('requires a morning even for legacy saves and cannot skip a station',()=>{
    const s=ready();delete s.businessOpenedDay
    expect(move(s)).toBe(s)
    const fresh=ready()
    expect(gameReducer(fresh,{type:'UPGRADE_PREMISES',fromTier:4,id:'jump'})).toBe(fresh)
  })
  it('cannot relocate with an occupied counter or after serving anyone',()=>{
    let s=gameReducer(ready(),{type:'PREPARE_BUSINESS',pool:[raw],rolls:[.5],id:'prepare'})
    s=gameReducer(s,{type:'NEXT_CUSTOMER',id:'arrive'})
    expect(s.reception?.active).toBeDefined();expect(move(s)).toBe(s)
    const reception=s.reception!
    const served={...s,reception:{...reception,active:undefined,completed:[{...reception.active!,stage:'resolved' as const,result:'declined' as const}]}}
    expect(move(served)).toBe(served)
    const retail={...s,reception:{...reception,active:undefined,retail:reception.active}}
    expect(move(retail)).toBe(retail)
  })
  it('keeps already prepared customers fixed and adds location visitors on the next roster',()=>{
    const prepared=gameReducer({...ready(),xp:1000},{type:'PREPARE_BUSINESS',pool:[raw],rolls:[.1,.3,.6,.8],id:'prep'})
    const n=move(prepared)
    expect(n.reception).toEqual(prepared.reception);expect(n.business).toEqual(prepared.business)
    const before=prepareReception({...prepared,reception:undefined}),after=prepareReception({...n,reception:undefined})
    expect(after.reception!.queue.filter(g=>g.kind==='buy').length).toBe(before.reception!.queue.filter(g=>g.kind==='buy').length+1)
    expect(validateSave(JSON.parse(JSON.stringify(after)))).toBe(true)
  })
  it('caps the top-floor roster with a guide so it remains a valid saved queue',()=>{
    const s=ready();s.premises={tier:7,movedDay:1,completedDay:1}
    s.staff={day:2,highPriceThreshold:300,uses:{},members:[{role:'guide',name:'小葵',hiredDay:1,paidDay:2}]}
    const n=gameReducer(s,{type:'PREPARE_BUSINESS',pool:[raw],rolls:[.5],id:'top-roster'})
    expect(n.reception!.queue.filter(g=>g.kind==='buy')).toHaveLength(24)
    expect(n.reception!.queue).toHaveLength(27)
    expect(validateSave(JSON.parse(JSON.stringify(n)))).toBe(true)
  })
  it('charges the new rent at the next seven-day boundary without rewriting previous bills',()=>{
    let s=move({...ready(),day:6,businessOpenedDay:5})
    s=gameReducer(s,{type:'NEXT_DAY',rolls:[.8],id:'day-7'})
    expect(s.resident!.debt).toBe(500)
    const paid=gameReducer(s,{type:'PAY_RENT',id:'pay-new-rent'})
    expect(paid.cash).toBe(s.cash-500);expect(paid.resident!.debt).toBe(0)
    expect(validateSave(JSON.parse(JSON.stringify(paid)))).toBe(true)
    const n=gameReducer(paid,{type:'DISMISS_DAY_REPORT',day:6,id:'read'})
    const moved=move(n)
    expect(weeklyRent(moved)).toBe(900);expect(moved.ledger.find(e=>e.kind==='rent')?.amount).toBe(-500)
  })
  it('persists a single main-story completion and allows normal play afterwards',()=>{
    let s=ready();const start=s.cash
    for(let tier=2;tier<=7;tier++){
      s=move(s);expect(premisesOf(s).tier).toBe(tier)
      s=parseSave(JSON.stringify(s)).state
    }
    expect(premisesOf(s)).toEqual({tier:7,movedDay:2,completedDay:2})
    expect(s.cash).toBe(start-SHOP_TIERS.reduce((n,t)=>n+t.fee,0))
    expect(weeklyRent(s)).toBe(36000);expect(move(s,'again')).toBe(s)
    const next=gameReducer(s,{type:'NEXT_DAY',rolls:[.9],id:'free-play'})
    expect(next.day).toBe(3);expect(premisesOf(next).completedDay).toBe(2)
    expect(validateSave(JSON.parse(JSON.stringify(next)))).toBe(true)
  })
  it.each([{tier:8,movedDay:1},{tier:0,movedDay:1},{tier:2,movedDay:3},{tier:7,movedDay:2},{tier:2,movedDay:2,completedDay:2},{tier:7,movedDay:2,completedDay:1}])('rejects corrupted route data: %j',premises=>{
    expect(validateSave({...ready(),premises})).toBe(false)
  })
})
