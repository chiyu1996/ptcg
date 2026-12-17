import { describe, expect, it } from 'vitest'
import { createGame, gameReducer } from './engine'
import { assetBreakdown, syncFinance } from './finance'
import { parseSave, validateSave } from './storage'
import { gameStatistics } from './statistics'
import { dailyBriefing } from './daily-briefing'
import { ownPackCard } from './valuation'
import { closeWeeklyDay, heldWeeklyCards, matchesWeeklyTheme, validWeeklyAuction, weeklyCardEligible, weeklySchedule } from './weekly-auction'
import type { Card, GameState, OwnedCard } from './types'

const raw:Card={id:'weekly-card',name:'イーブイ',localId:'201',image:'/images/eevee.webp',language:'ja',rarity:'SAR',setId:'SV8a',setName:'太晶庆典 ex',source:'TCGdex'}
const card=(uid='lot-a'):OwnedCard=>({...ownPackCard(raw,uid,1),costBasis:200})
const ready=(day=7):GameState=>syncFinance({...createGame(),day,businessClosedDay:day,businessOpenedDay:day,xp:1000,cards:[card()],reception:{day,queue:[],completed:[],retailQueue:[],retailCompleted:[]}})
const submit=(s:GameState,reserve=100,uid='lot-a')=>gameReducer(s,{type:'SUBMIT_WEEKLY_CARD',week:weeklySchedule(s.day).week,uid,reserve,id:`submit-${weeklySchedule(s.day).week}-${uid}`})
const start=(s:GameState)=>gameReducer(s,{type:'START_WEEKLY_AUCTION',week:weeklySchedule(s.day).week,id:'start'})
const step=(s:GameState)=>gameReducer(s,{type:'ADVANCE_WEEKLY_AUCTION',week:s.weeklyAuction!.week,step:s.weeklyAuction!.step,id:`weekly-${s.weeklyAuction!.week}-step-${s.weeklyAuction!.step}`})
const end=(s:GameState)=>{for(let i=0;i<400&&s.weeklyAuction?.phase==='running';i++){s=step(s);expect(validateSave(s)).toBe(true)}return s}

describe('weekly themed consignment auction',()=>{
  it('schedules exactly every seventh day, rotates four conditions, and hides previews before level two',()=>{
    expect(weeklySchedule(1)).toMatchObject({week:1,day:7,theme:{id:'art'}})
    expect(weeklySchedule(7).day).toBe(7);expect(weeklySchedule(8)).toMatchObject({week:2,day:14,theme:{id:'popular'}})
    expect(weeklySchedule(21).theme.id).toBe('power');expect(weeklySchedule(28).theme.id).toBe('graded');expect(weeklySchedule(29).theme.id).toBe('art')
    expect(dailyBriefing(createGame()).weekly).toBeUndefined()
    expect(dailyBriefing(ready()).weekly?.day).toBe(7)
  })
  it('matches actual rarity, popularity, power and grades, and accepts only verified genuine or certified stock',()=>{
    const c=card(),common={...c,name:'コラッタ',rarity:'C'}
    expect(matchesWeeklyTheme(c,1)).toBe(true);expect(matchesWeeklyTheme(common,1)).toBe(false)
    expect(matchesWeeklyTheme({...common,name:'ピカチュウ'},2)).toBe(true);expect(matchesWeeklyTheme(common,2)).toBe(false)
    expect(matchesWeeklyTheme({...common,name:'ゲンガーex'},3)).toBe(true)
    expect(matchesWeeklyTheme({...common,rarity:'RR'},3)).toBe(true)
    expect(matchesWeeklyTheme({...c,grade:9},4)).toBe(true);expect(matchesWeeklyTheme({...c,grade:8.5},4)).toBe(false)
    expect(weeklyCardEligible({...c,authenticity:{counterfeit:true,quality:1,assessment:'genuine'}},1)).toBe(false)
    expect(weeklyCardEligible({...c,authenticity:{counterfeit:false,quality:1,assessment:'unverified'}},1)).toBe(false)
    expect(weeklyCardEligible({...c,authenticity:{counterfeit:true,quality:1,assessment:'genuine',certified:true}},1)).toBe(true)
  })
  it('reserves advance submissions without changing cash or assets, blocks selling or grading them, and withdraws once',()=>{
    const s=ready(2),a=submit(s)
    expect(a.cash).toBe(s.cash);expect(a.cards).toHaveLength(0);expect(heldWeeklyCards(a)).toHaveLength(1)
    expect(assetBreakdown(a).total).toBe(assetBreakdown(s).total)
    expect(start(a)).toBe(a)
    expect(gameReducer(a,{type:'LIST_CARD',uid:'lot-a',price:500,id:'sell-reserved'})).toBe(a)
    expect(gameReducer(a,{type:'GRADE',assessment:{method:'manual',inspectedFaces:['front','back']},uid:'lot-a',id:'grade-reserved'})).toBe(a)
    const withdrawn=gameReducer(a,{type:'WITHDRAW_WEEKLY_CARD',week:1,uid:'lot-a',id:'withdraw'})
    expect(withdrawn.cards.map(c=>c.uid)).toEqual(['lot-a']);expect(withdrawn.cards[0].costBasis).toBe(200)
    expect(gameReducer(withdrawn,{type:'WITHDRAW_WEEKLY_CARD',week:1,uid:'lot-a',id:'again'})).toBe(withdrawn)
    expect(validateSave(withdrawn)).toBe(true)
  })
  it('limits submission to three self-owned unlisted cards and rejects invalid prices and stale weeks',()=>{
    let s=ready();s.cards=['lot-a','lot-b','lot-c','lot-d'].map(id=>card(id))
    for(const reserve of [0,-1,1.5,NaN,1_000_001])expect(submit(s,reserve)).toBe(s)
    expect(gameReducer(s,{type:'SUBMIT_WEEKLY_CARD',week:2,uid:'lot-a',reserve:10,id:'stale'})).toBe(s)
    expect(submit({...s,xp:0}).weeklyAuction).toBeUndefined()
    for(const uid of ['lot-a','lot-b','lot-c'])s=submit(s,100,uid)
    expect(submit(s,100,'lot-d')).toBe(s);expect(submit(s)).toBe(s)
    expect(submit({...ready(),cards:[]}).weeklyAuction).toBeUndefined()
    expect(validateSave(s)).toBe(true)
  })
  it('requires the event date and both customer lanes to finish before opening and prevents withdrawal after opening',()=>{
    const s=submit(ready()),pending={...s,reception:{...s.reception!,queue:[{id:'waiting',kind:'buy' as const,customer:0,insight:1,scrutiny:.5}]}}
    expect(start(pending)).toBe(pending)
    const r=start(s);expect(r.weeklyAuction!.phase).toBe('running');expect(r.weeklyAuction!.lots[0].ceilings).toHaveLength(24)
    expect(start(r)).toBe(r)
    expect(gameReducer(r,{type:'WITHDRAW_WEEKLY_CARD',week:1,uid:'lot-a',id:'late'})).toBe(r)
    const closed={...s,businessOpenedDay:6};expect(start(closed)).toBe(closed)
  })
  it('saves each bid with an expected step, cannot repeat it, and never changes the previous state',()=>{
    const s=start(submit(ready())),snapshot=JSON.stringify(s),n=step(s)
    expect(n.weeklyAuction!.step).toBe(1);expect(JSON.stringify(s)).toBe(snapshot)
    expect(n.cash).toBe(s.cash)
    const stale=gameReducer(n,{type:'ADVANCE_WEEKLY_AUCTION',week:1,step:0,id:'replay'})
    expect(stale).toBe(n)
    const parsed=parseSave(JSON.stringify(n)).state
    expect(parsed.weeklyAuction).toEqual(n.weeklyAuction)
    expect(step(parsed).weeklyAuction).toEqual(step(n).weeklyAuction)
  })
  it('lets NPCs outbid each other within fixed budgets, then pays gross less commission exactly once',()=>{
    const s=start(submit(ready())),closed=end(s),a=closed.weeklyAuction!,lot=a.lots[0]
    expect(a.phase).toBe('finished');expect(lot.status).toBe('sold');expect(lot.bids).toBeGreaterThan(1)
    expect(closed.achievements?.turnover).toBe(lot.gross)
    expect(lot.gross).toBeLessThanOrEqual(lot.ceilings[lot.bidder!]);expect(lot.fee).toBe(Math.ceil(lot.gross!*.08))
    expect(closed.cash-s.cash).toBe(lot.net);expect(closed.revenue-s.revenue).toBe(lot.net);expect(closed.xp-s.xp).toBe(lot.net)
    expect(closed.cards).toHaveLength(0);expect(heldWeeklyCards(closed)).toHaveLength(0);expect(step(closed)).toBe(closed)
    expect(start(closed)).toBe(closed);expect(submit({...closed,cards:[card('extra')]},1,'extra')).toMatchObject({weeklyAuction:a})
    const stats=gameStatistics(closed,'day',7,7)
    expect(stats.income).toBe(lot.gross);expect(stats.expenses).toBe(lot.fee);expect(stats.net).toBe(lot.net)
    expect(stats.categories.map(g=>g.id)).toEqual(['auction-sales','auction-fees'])
  })
  it('returns unsold cards with their original cost and does not charge a fee',()=>{
    const s=start(submit(ready(),1_000_000)),closed=end(s),lot=closed.weeklyAuction!.lots[0]
    expect(lot.status).toBe('unsold');expect(lot.net).toBe(0);expect(closed.cash).toBe(s.cash)
    expect(closed.cards).toHaveLength(1);expect(closed.cards[0].uid).toBe('lot-a');expect(closed.cards[0].costBasis).toBe(200)
    expect(closeWeeklyDay(closed)).toBe(closed)
  })
  it('does not count an unsold certified counterfeit as a sale',()=>{
    const s=ready()
    s.cards[0].grade=9
    s.cards[0].gradingAgency='PSA'
    s.cards[0].authenticity={assessment:'genuine',counterfeit:true,certified:true,quality:1}
    const result=end(start(submit(s,1_000_000)))
    expect(result.weeklyAuction!.lots[0].status).toBe('unsold')
    expect(result.owner?.reputation).toBe(s.owner?.reputation)
    expect(result.cards[0].uid).toBe(s.cards[0].uid)
  })
  it('settles three lots individually without mutating queued lots or duplicating returned cards',()=>{
    let s=ready();s.cards=['lot-a','lot-b','lot-c'].map(id=>card(id))
    s=submit(s,100);s=submit(s,1_000_000,'lot-b');s=submit(s,100,'lot-c');s=start(s)
    const before=JSON.stringify(s),closed=end(s)
    expect(JSON.stringify(s)).toBe(before)
    expect(closed.weeklyAuction!.lots.map(l=>l.status)).toEqual(['sold','unsold','sold'])
    expect(closed.cards.map(c=>c.uid)).toEqual(['lot-b'])
    expect(closed.cash-s.cash).toBe(closed.weeklyAuction!.lots.reduce((n,l)=>n+l.net!,0))
    expect(validateSave(parseSave(JSON.stringify(closed)).state)).toBe(true)
  })
  it('keeps the same auction result regardless of viewing speed or reloading between rounds',()=>{
    const s=start(submit(ready())),one=end(s)
    let reloaded=s
    for(let i=0;i<400&&reloaded.weeklyAuction!.phase==='running';i++)reloaded=step(parseSave(JSON.stringify(reloaded)).state)
    expect(reloaded.weeklyAuction).toEqual(one.weeklyAuction);expect(reloaded.cash).toBe(one.cash)
    expect(closeWeeklyDay(s).weeklyAuction).toEqual(one.weeklyAuction)
  })
  it('finishes opened auctions on closing, includes receipts in that day, and does not charge again next day',()=>{
    const s=start(submit(ready())),closed=gameReducer(s,{type:'NEXT_DAY',rolls:[.5],id:'close-7'}),a=closed.weeklyAuction!
    expect(closed.day).toBe(8);expect(closed.pendingDayReport).toBe(7);expect(a.phase).toBe('finished')
    expect(closed.history.at(-1)).toMatchObject({day:7,revenue:a.lots[0].net,units:1})
    expect(gameStatistics(closed,'day',7,7).net).toBe(a.lots[0].net)
    expect(gameStatistics(closed,'day',8,8).net).toBe(0)
    expect(validateSave(closed)).toBe(true);expect(closeWeeklyDay(closed)).toBe(closed)
  })
  it('returns unstarted lots at the deadline, retains them across earlier days and permits the following weekly event',()=>{
    const s=submit(ready(2));expect(closeWeeklyDay(s)).toBe(s)
    const expired=gameReducer({...s,day:7,businessOpenedDay:7,reception:{...s.reception!,day:7}},{type:'NEXT_DAY',rolls:[.5],id:'missed'})
    expect(expired.weeklyAuction!.phase).toBe('finished');expect(expired.cards.map(c=>c.uid)).toEqual(['lot-a'])
    expect(expired.cash).toBe(s.cash);expect(validateSave(expired)).toBe(true)
    const next={...expired,businessOpenedDay:8,pendingDayReport:undefined}
    const registered=submit(next);expect(registered.weeklyAuction).toMatchObject({week:2,day:14,phase:'registering'})
    expect(registered.cards).toHaveLength(0)
  })
  it('does not reset active rival budgets when market prices change or after a save migration',()=>{
    const s=start(submit(ready())),changed={...s,business:undefined}
    expect(step(changed).weeklyAuction).toEqual(step(s).weeklyAuction)
    expect(parseSave(JSON.stringify(s)).state.weeklyAuction!.lots[0].ceilings).toEqual(s.weeklyAuction!.lots[0].ceilings)
  })
  it('deducts reputation when selling a certified counterfeit, including when closing completes the sale',()=>{
    const s=ready();s.cards[0].authenticity={counterfeit:true,quality:1,assessment:'genuine',certified:true}
    const initial=start(submit(s)),closed=gameReducer(initial,{type:'NEXT_DAY',rolls:[.5],id:'fake-close'})
    expect(closed.owner!.reputation).toBe(s.owner!.reputation-5)
  })
  it('rejects malformed sessions, duplicate held ownership and impossible financial results, and accepts older saves',()=>{
    expect(validateSave(createGame())).toBe(true)
    const s=start(submit(ready())),a=s.weeklyAuction!,check=(patch:object)=>validWeeklyAuction({...a,...patch},7,()=>true)
    for(const patch of [{week:0},{day:8},{step:-1},{phase:'bad'},{lots:[...a.lots,...a.lots]},{phase:'registering'},{log:[null]}])expect(check(patch)).toBe(false)
    expect(validateSave({...s,cards:[a.lots[0].card]})).toBe(false)
    for(const patch of [{bidder:24},{reserve:0},{ceilings:[]},{calls:4},{net:100}])expect(check({lots:[{...a.lots[0],...patch}]})).toBe(false)
    const closed=end(s),c=closed.weeklyAuction!
    expect(validWeeklyAuction({...c,lots:[{...c.lots[0],fee:0}]},7,()=>true)).toBe(false)
  })
})
