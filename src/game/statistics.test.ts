import { describe, expect, it } from 'vitest'
import { createGame, gameReducer } from './engine'
import { recordFinance } from './accounting'
import { syncFinance } from './finance'
import { gameStatistics, statisticsWindow } from './statistics'
import { ledgerGroup, retainFinanceDays, summarizeFinanceDay } from './statistics-ledger'
import { parseSave, validateSave } from './storage'
import type { Card, FinanceDay, GameState, LedgerEntry } from './types'

const raw:Card={id:'SV8a-223',localId:'223',name:'イーブイex',image:'/images/eevee.webp',setId:'SV8a',setName:'SV8a',language:'ja',source:'TCGdex',rarity:'SAR'}
const entry=(id:string,amount:number,kind:LedgerEntry['kind']='sale',text='交易记录',day=1):LedgerEntry=>({id,day,amount,kind,text})
const day=(n:number,income=100,expenses=30):FinanceDay=>({day:n,income,expenses,partial:false,entries:[entry(`income-${n}`,income,'sale','销售',n),entry(`expense-${n}`,-expenses,'purchase','进货',n)].filter(e=>e.amount!==0)})

describe('closing statistics use the selected cashflow period',()=>{
  it('uses fixed seven-day weeks and twenty-eight-day game months, clipped at the closing day',()=>{
    expect(statisticsWindow('day',8,10)).toEqual({start:8,end:8,size:1})
    expect(statisticsWindow('week',8,10)).toMatchObject({start:8,end:10,size:7})
    expect(statisticsWindow('week',7,10)).toMatchObject({start:1,end:7})
    expect(statisticsWindow('month',29,35)).toMatchObject({start:29,end:35,size:28})
    expect(statisticsWindow('month',28,35)).toMatchObject({start:1,end:28})
    expect(statisticsWindow('all',35,35)).toMatchObject({start:1,end:35})
  })
  it('does not include tomorrow wages or inventory revaluation in the closed-day balance',()=>{
    const s={...createGame(),day:3,finance:{days:[day(1),day(2,900,200),day(3,0,120)]}}
    expect(gameStatistics(s,'day',2,2)).toMatchObject({income:900,expenses:200,net:700,recordedDays:1,partial:false})
    expect(gameStatistics(s,'week',2,2)).toMatchObject({income:1000,expenses:230,net:770,recordedDays:2})
    s.cash=999999;s.stock={};s.cards=[]
    expect(gameStatistics(s,'all',2,2).net).toBe(770)
  })
  it('separates real category flows, with consignment recorded only as shop income',()=>{
    const entries=[entry('sale',500),entry('consign',360,'consignment'),entry('support',20,'support'),entry('refund',10,'refund'),entry('stock',-60,'purchase'),entry('box',-100,'purchase','10分盲盒'),entry('auction',-200,'auction'),entry('grade',-180,'grading'),entry('repair',-30,'restoration'),entry('staff',-120,'rest','收银员 · 第 1 天工资'),entry('hire',-680,'rest','招募导购 · 招募费 + 今日工资'),entry('forge',-200,'rest','制假员 · 游戏内伪装处理'),entry('rest',-40,'rest','店主休息补给'),entry('rent',-300,'rent'),entry('unlock',-200,'unlock'),entry('dismiss',-100,'dismissal')]
    const s=createGame();s.finance={days:[{day:1,income:890,expenses:2210,entries,partial:false}]}
    const report=gameStatistics(s,'day',1,1),groups=Object.fromEntries(report.categories.map(g=>[g.id,g.amount]))
    expect(groups).toMatchObject({sales:500,consignments:360,support:30,purchases:60,market:300,grading:180,restoration:30,staff:800,disguise:200,rest:40,rent:300,unlock:200,dismissal:100})
    expect(report.net).toBe(-1320)
    expect(report.categories.find(g=>g.id==='staff')!.entries).toHaveLength(2)
    expect(report.categories.reduce((n,g)=>n+(g.direction==='income'?g.amount:-g.amount),0)).toBe(report.net)
  })
  it('classifies unexpected income and expenses instead of silently losing money',()=>{
    expect(ledgerGroup(entry('unexpected',100,'incident'))).toBe('other-income')
    expect(ledgerGroup(entry('unexpected',-100,'incident'))).toBe('other-expense')
  })
  it('preserves legacy aggregate totals and labels missing classifications without inventing transactions',()=>{
    const old={...day(2,900,200),entries:[entry('legacy',-50,'purchase','旧进货',2)],partial:true}
    expect(summarizeFinanceDay(old)).toMatchObject({income:900,expenses:200,partial:true,groups:{'other-income':900,'other-expense':150,purchases:50}})
    const s={...createGame(),day:4,finance:{days:[old,day(4,0,0)]}}
    const report=gameStatistics(s,'week',3,3)
    expect(report).toMatchObject({income:900,expenses:200,net:700,partial:true,recordedDays:1})
    expect(report.entries).toHaveLength(1)
    expect(gameStatistics(s,'day',3,3)).toMatchObject({recordedDays:0,partial:true})
  })
  it('keeps inconsistent older detail out of category totals rather than overstating aggregate income',()=>{
    const report=summarizeFinanceDay({...day(1,100,30),entries:[entry('old',500)]})
    expect(report).toMatchObject({income:100,expenses:30,partial:true,groups:{'other-income':100,'other-expense':30}})
  })
})

describe('bounded daily detail and lifetime summaries',()=>{
  it('keeps lifetime totals across both entry recording and snapshot retention, without double archiving',()=>{
    let s:GameState=createGame()
    for(let n=1;n<=370;n++){
      s={...s,day:n}
      s.finance=recordFinance(s,[entry(`i-${n}`,100,'sale','销售',n),entry(`e-${n}`,-30,'purchase','进货',n)])
      s=syncFinance(s)
    }
    expect(s.finance!.days).toHaveLength(365)
    expect(s.finance!.archive).toMatchObject({throughDay:5,days:5,income:500,expenses:150,partial:false,groups:{sales:500,purchases:150}})
    expect(gameStatistics(s,'all',370,370)).toMatchObject({income:37000,expenses:11100,net:25900,recordedDays:370,archivedDays:5,partial:false})
    expect(gameStatistics(s,'all',369,369)).toMatchObject({income:36900,expenses:11070,net:25830,recordedDays:369})
    const snapshot=syncFinance(s)
    expect(snapshot.finance).toEqual(s.finance)
    expect(validateSave(JSON.parse(JSON.stringify(s)))).toBe(true)
    expect(parseSave(JSON.stringify(s)).state.finance!.archive).toEqual(s.finance!.archive)
  })
  it('archives snapshot-only empty days and preserves partial old aggregates',()=>{
    const days=Array.from({length:366},(_,i)=>day(i+1,0,0));days[0]={...days[0],income:90,partial:true}
    const finance=retainFinanceDays({days:[]},days,365)
    expect(finance.archive).toMatchObject({throughDay:1,days:1,income:90,partial:true,groups:{'other-income':90}})
    const s=syncFinance({...createGame(),day:367,finance})
    expect(s.finance!.archive).toMatchObject({throughDay:2,days:2,income:90,partial:true})
  })
  it('rejects corrupt archived categories and totals while accepting saves without archives',()=>{
    const s={...createGame(),day:2,finance:{days:[day(2)],archive:{throughDay:1,days:1,income:100,expenses:30,groups:{sales:100,purchases:30},partial:false}}}
    expect(validateSave(s)).toBe(true)
    for(const patch of [{throughDay:2},{days:0},{income:101},{groups:{sales:NaN}},{groups:{fake:100,purchases:30}},{partial:'no'}])expect(validateSave({...s,finance:{...s.finance,archive:{...s.finance.archive,...patch}}})).toBe(false)
    expect(validateSave({...s,finance:{days:[day(2)]}})).toBe(true)
  })
})

describe('persisted closing-report handoff',()=>{
  it('keeps the report after refresh, blocks opening and acknowledges without touching money or items',()=>{
    const initial=gameReducer(createGame(),{type:'PREPARE_BUSINESS',pool:[raw],rolls:[.5],id:'prep'})
    const next=gameReducer(initial,{type:'NEXT_DAY',rolls:[.5],id:'close-day-1'})
    expect(next.pendingDayReport).toBe(1)
    expect(gameReducer(next,{type:'NEXT_DAY',rolls:[.9],id:'close-day-1'})).toBe(next)
    const loaded=parseSave(JSON.stringify(next)).state
    expect(loaded.pendingDayReport).toBe(1)
    const ready=gameReducer(loaded,{type:'PREPARE_BUSINESS',pool:[raw],rolls:[.5],id:'prep-next'})
    expect(gameReducer(ready,{type:'START_BUSINESS',id:'skip-report'})).toBe(ready)
    expect(gameReducer(ready,{type:'DISMISS_DAY_REPORT',day:2,id:'wrong-report'})).toBe(ready)
    const ack=gameReducer(ready,{type:'DISMISS_DAY_REPORT',day:1,id:'read'})
    expect(ack.pendingDayReport).toBeUndefined()
    expect([ack.cash,ack.revenue,ack.packsOpened]).toEqual([ready.cash,ready.revenue,ready.packsOpened])
    expect(ack.stock).toEqual(ready.stock);expect(ack.cards).toEqual(ready.cards);expect(ack.history).toEqual(ready.history)
    expect(gameReducer(ack,{type:'DISMISS_DAY_REPORT',day:1,id:'read-again'})).toBe(ack)
    expect(gameReducer(ack,{type:'START_BUSINESS',id:'open'}).businessOpenedDay).toBe(2)
  })
  it('rejects orphaned or future closing markers and does not force a report into old saves',()=>{
    const s=createGame()
    expect(parseSave(JSON.stringify(s)).state.pendingDayReport).toBeUndefined()
    for(const pendingDayReport of [-1,0,1,NaN,'1'])expect(validateSave({...s,pendingDayReport})).toBe(false)
    const next=gameReducer(s,{type:'NEXT_DAY',rolls:[0],id:'close'})
    expect(validateSave({...next,history:[]})).toBe(false)
    expect(validateSave(next)).toBe(true)
  })
})
