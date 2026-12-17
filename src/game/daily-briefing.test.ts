import { describe, expect, it } from 'vitest'
import { createGame, gameReducer } from './engine'
import { dailyBriefing, needsDailyBriefing } from './daily-briefing'
import { parseSave, validateSave } from './storage'
import type { Card } from './types'

const card:Card={id:'daily-card',localId:'1',name:'イーブイ',image:'/eevee.webp',language:'ja',setId:'SV8a',setName:'太晶庆典',source:'TCGdex'}
const prepare=()=>gameReducer(createGame(),{type:'PREPARE_BUSINESS',pool:[card],rolls:[.5],id:'prepare'})

describe('morning business opening',()=>{
  it('starts a new store closed, prepares the real list, and opens only once without a fee',()=>{
    const initial=createGame()
    expect(needsDailyBriefing(initial)).toBe(true)
    expect(dailyBriefing(initial).ready).toBe(false)
    expect(gameReducer(initial,{type:'START_BUSINESS',id:'too-early'})).toBe(initial)
    const ready=prepare(),summary=dailyBriefing(ready),r=ready.reception!
    expect(summary.ready).toBe(true)
    expect(summary.guests).toBe(r.queue.length+(r.retailQueue?.length??0))
    const open=gameReducer(ready,{type:'START_BUSINESS',id:'open'})
    expect(needsDailyBriefing(open)).toBe(false)
    expect(open.cash).toBe(ready.cash)
    expect(open.reception).toEqual(ready.reception)
    expect(open.ledger).toEqual(ready.ledger)
    expect(gameReducer(open,{type:'START_BUSINESS',id:'open-again'})).toBe(open)
    expect(gameReducer(open,{type:'START_BUSINESS',id:'open'})).toBe(open)
  })
  it('keeps the opened state after loading and requires another briefing on the next day',()=>{
    const open=gameReducer(prepare(),{type:'START_BUSINESS',id:'open'})
    expect(needsDailyBriefing(parseSave(JSON.stringify(open)).state)).toBe(false)
    const next=gameReducer(open,{type:'NEXT_DAY',rolls:[.5],id:'next'})
    expect(next.businessOpenedDay).toBe(1)
    expect(needsDailyBriefing(next)).toBe(true)
    expect(needsDailyBriefing(parseSave(JSON.stringify(next)).state)).toBe(true)
    expect(dailyBriefing(next).ready).toBe(false)
  })
  it('lets existing saves continue their current day, and introduces the paper the following day',()=>{
    const legacy=prepare();delete legacy.businessOpenedDay
    expect(validateSave(legacy)).toBe(true)
    expect(needsDailyBriefing(parseSave(JSON.stringify(legacy)).state)).toBe(false)
    const next=gameReducer(legacy,{type:'NEXT_DAY',rolls:[.5],id:'legacy-next'})
    expect(needsDailyBriefing(next)).toBe(true)
  })
  it('rejects corrupt opening markers without discarding valid older saves',()=>{
    const s=prepare()
    for(const value of [-1,1.5,2,NaN,'1',null])expect(validateSave({...s,businessOpenedDay:value})).toBe(false)
    expect(validateSave(s)).toBe(true)
  })
  it('does not advertise locked activities or stale and future events',()=>{
    const s=prepare(),event=s.business!.events[0]
    s.business!.events=[{...event,startDay:0,endDay:0},{...event,startDay:2,endDay:3},{...event,id:'today',target:{kind:'rare',key:'rare',label:'高稀有度卡牌'},startDay:1,endDay:2}]
    const summary=dailyBriefing(s)
    expect(summary.events.map(e=>e.id)).toEqual(['today'])
    expect(summary.auction).toBeUndefined()
    expect(summary.grading).toBe(0)
    s.business!.events=[{...event,target:{kind:'graded',key:'graded',label:'已评级卡牌'}}]
    expect(dailyBriefing(s).events).toEqual([])
  })
})
