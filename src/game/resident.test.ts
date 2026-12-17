import { withSingles } from './shelf-fixture'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createGame, gameReducer, levelOf } from './engine'
import { getFinanceDays } from './finance'
import { closingVisit, RESIDENT, residentOf, residentVisit, syncResidentVisits } from './resident'
import { createPeerOffer, peerReducer } from './peer-supply'
import { readSave, SAVE_KEY, validateSave } from './storage'
import { guidesForLevels } from './unlocks'
import type { GameState } from './types'

describe('opening and last visits at the shop counter',()=>{
  function openFirstDay(legacy=false){
    const state:GameState={...createGame(),randomSeed:'new-shop',supply:legacy?undefined:{introduced:false,ordered:0,orders:[]}}
    const ready=gameReducer(state,{type:'PREPARE_BUSINESS',id:'prepare',rolls:[],pool:[withSingles(1).listings[0].card!]})
    return gameReducer(ready,{type:'START_BUSINESS',id:'open'})
  }
  function afterWelcome(){
    const open=openFirstDay()
    return gameReducer(open,{type:'ACK_GUIDANCE',visitId:residentVisit(open)!.id,id:'ack-open'})
  }
  it('introduces the landlord before buyers and never replays the opening in an existing shop',()=>{
    const open=openFirstDay()
    expect(residentVisit(open)?.kind).toBe('opening')
    expect(open.reception?.queue[0].kind).toBe('buy')
    expect(validateSave(JSON.parse(JSON.stringify(open)))).toBe(true)
    expect(closingVisit(open,true)).toBeUndefined()
    expect(gameReducer(open,{type:'MEET_SUPPLIER',id:'early'})).toBe(open)
    const greeted=afterWelcome()
    expect(residentVisit(greeted)).toBeUndefined()
    expect(greeted.reception).toEqual(open.reception)
    expect(syncResidentVisits(greeted,greeted)).toBe(greeted)
    const old=openFirstDay(true)
    expect(residentVisit(old)).toBeUndefined()
    expect(closingVisit(old,true)).toBeUndefined()
    expect(gameReducer(old,{type:'MEET_SUPPLIER',id:'old'})).toBe(old)
  })
  it('lets the supplier introduce phone orders only once, without charging or disturbing a paused customer',()=>{
    const state=gameReducer(afterWelcome(),{type:'NEXT_CUSTOMER',id:'arrive'})
    expect(state.reception?.active).toBeDefined()
    expect(closingVisit(state)).toBeUndefined()
    expect(closingVisit(state,true)?.kind).toBe('supplier')
    const met=gameReducer(state,{type:'MEET_SUPPLIER',id:'accept-card'})
    expect(met.supply?.introduced).toBe(true)
    expect(met.reception).toEqual(state.reception)
    expect(met.cash).toBe(state.cash)
    expect(closingVisit(met,true)).toBeUndefined()
    expect(gameReducer(met,{type:'MEET_SUPPLIER',id:'twice'})).toBe(met)
    expect(validateSave(met)).toBe(true)
  })
  it('waits for the main and cashier queues to finish, including pending cards of a resolved batch',()=>{
    const state=afterWelcome(),r=state.reception!
    const empty={...r,active:undefined,queue:[],retailQueue:[]}
    expect(closingVisit({...state,reception:empty})?.kind).toBe('supplier')
    expect(closingVisit({...state,reception:{...empty,retailQueue:[r.queue[0]]}})).toBeUndefined()
    const retail=batch().reception!.active!
    expect(closingVisit({...state,reception:{...empty,retail}})).toBeUndefined()
    expect(closingVisit({...state,reception:{...empty,retail:{...retail,stage:'resolved'}}})).toBeUndefined()
    expect(closingVisit({...state,reception:empty,businessClosedDay:1},true)).toBeUndefined()
  })
  it('shows a single closing visit for a peer and ends it after a purchase or refusal',()=>{
    const day={...createGame(),day:2,businessOpenedDay:2,randomSeed:'peer-visit'}
    const peer=Array.from({length:40},(_,i)=>createPeerOffer({...day,randomSeed:'peer-'+i})).find(Boolean)!
    const state:GameState={...day,cash:500000,supply:{introduced:true,orders:[],ordered:0,peer},reception:{day:2,queue:[],completed:[]}}
    const visit=closingVisit(state)!
    expect(visit.kind).toBe('peer')
    expect(closingVisit(state,true)?.sprite).toBe(visit.sprite)
    expect(closingVisit(peerReducer(state,{type:'DECLINE_PEER',id:'no',offerId:peer.id})!,true)).toBeUndefined()
    const part=peerReducer(state,{type:'BUY_PEER',id:'one',offerId:peer.id,setId:peer.lots[0].setId,boxes:1})!
    expect(closingVisit(part)?.id).toBe(peer.id)
    expect(closingVisit(peerReducer(state,{type:'BUY_PEER',id:'all',offerId:peer.id,all:true})!)).toBeUndefined()
  })
})

const advance=(s:GameState)=>gameReducer(s,{type:'NEXT_DAY',rolls:[.5],id:`close-${s.day}`})
function saveAndRead(s:GameState) {
  const storage=new Map([[SAVE_KEY,JSON.stringify(s)]])
  vi.stubGlobal('localStorage',{getItem:(key:string)=>storage.get(key)??null,setItem:(key:string,value:string)=>storage.set(key,value)})
  return readSave().state
}
function batch():GameState {
  let s=withSingles(2);s.xp=990;s.revenue=990
  s.reception={day:1,queue:[{id:'regular-buyer',kind:'buy',customer:1,insight:1,scrutiny:.999,wallet:1000,items:[0,1].map(i=>({id:`item-${i}`,listingId:'single-'+i,status:'pending' as const}))}],completed:[]}
  s=gameReducer(s,{type:'NEXT_CUSTOMER',id:'arrive'})
  return gameReducer(s,{type:'SEAT_CUSTOMER',id:'seat'})
}

describe('fixed landlord and upgrade mentor',()=>{
  afterEach(()=>vi.unstubAllGlobals())
  it('schedules the first rent on day seven and each following seven-day boundary once',()=>{
    let s=createGame()
    for(let day=1;day<7;day++){expect(residentVisit(s)).toBeUndefined();s=advance(s)}
    expect(s.day).toBe(7);expect(residentOf(s)).toMatchObject({lastRentDay:7,debt:300,visits:[{id:'rent-7',kind:'rent',day:7}]})
    expect(s.cash).toBe(5000)
    s=gameReducer(s,{type:'PAY_RENT',id:'pay-week-one'})
    for(let day=7;day<14;day++){expect(residentVisit(s)).toBeUndefined();s=advance(s)}
    expect(residentVisit(s)).toEqual({id:'rent-14',kind:'rent',day:14})
    expect(residentOf(s).debt).toBe(300)
  })
  it('charges once, records actual payment-day expenses, and preserves money after reload',()=>{
    const s=advance({...createGame(),day:6}),action={type:'PAY_RENT' as const,id:'rent-paid'}
    const paid=gameReducer(s,action),today=getFinanceDays(paid).find(d=>d.day===7)!
    expect(paid.cash).toBe(s.cash-RESIDENT.rent)
    expect(paid.xp).toBe(s.xp);expect(paid.revenue).toBe(s.revenue);expect(paid.owner).toEqual(s.owner)
    expect(today.expenses).toBe(300);expect(today.entries).toMatchObject([{kind:'rent',amount:-300,day:7}])
    expect(residentOf(paid)).toMatchObject({debt:0,visits:[]})
    expect(validateSave(JSON.parse(JSON.stringify(paid)))).toBe(true)
    expect(gameReducer(paid,action)).toBe(paid)
    expect(gameReducer(paid,{type:'PAY_RENT',id:'another-click'})).toBe(paid)
    const restored=saveAndRead(paid)
    expect(restored.cash).toBe(paid.cash);expect(residentOf(restored)).toEqual(residentOf(paid))
    expect(gameReducer(restored,action)).toBe(restored)
    expect(advance(paid).history.at(-1)?.expenses).toBe(300)
  })
  it('allows deferral, accumulates unpaid periods, and settles all debt from the ledger',()=>{
    let s=advance({...createGame(),day:6,cash:200})
    expect(gameReducer(s,{type:'PAY_RENT',id:'poor'})).toBe(s)
    s=gameReducer(s,{type:'DEFER_RENT',visitId:'rent-7',id:'defer'})
    expect(residentVisit(s)).toBeUndefined();expect(s.cash).toBe(200);expect(residentOf(s).debt).toBe(300)
    s=saveAndRead(s);expect(residentOf(s).debt).toBe(300)
    while(s.day<14)s=advance(s)
    expect(residentOf(s).debt).toBe(600);expect(residentOf(s).visits).toHaveLength(1)
    s=gameReducer(s,{type:'DEFER_RENT',visitId:'rent-14',id:'defer-again'})
    const paid=gameReducer({...s,cash:1000},{type:'PAY_RENT',id:'ledger-payment'})
    expect(paid.cash).toBe(400);expect(residentOf(paid).debt).toBe(0)
    expect(getFinanceDays(paid).find(d=>d.day===7)?.expenses).toBe(0)
    expect(getFinanceDays(paid).find(d=>d.day===14)?.expenses).toBe(600)
    expect(validateSave(paid)).toBe(true)
  })
  it('keeps one bill when an unresolved visit crosses several rent periods',()=>{
    const s=syncResidentVisits(createGame(),{...createGame(),day:28})
    expect(residentOf(s)).toMatchObject({lastRentDay:28,debt:1200,visits:[{kind:'rent',day:28}]})
    expect(syncResidentVisits(s,s)).toBe(s)
    expect(residentOf(syncResidentVisits(s,{...s,day:35}))).toMatchObject({lastRentDay:35,debt:1500,visits:[{kind:'rent',day:28}]})
  })
  it('waits for the whole card batch and preserves ordinary inventory, wallet and settled cards',()=>{
    const s=batch(),first=gameReducer(s,{type:'COUNTER_ACCEPT',id:'sale-one'})
    expect(levelOf(first.xp)).toBe(2);expect(first.resident?.visits[0]).toMatchObject({kind:'upgrade',fromLevel:1,level:2})
    expect(residentVisit(first)).toBeUndefined()
    expect(gameReducer(first,{type:'ACK_GUIDANCE',visitId:'guide-level-2',id:'too-soon'})).toBe(first)
    const next=gameReducer(first,{type:'NEXT_CARD',id:'next-card'}),done=gameReducer(next,{type:'COUNTER_ACCEPT',id:'sale-two'})
    expect(residentVisit(done)).toMatchObject({kind:'upgrade',fromLevel:1,level:2})
    expect(done.reception?.active?.items?.map(i=>i.status)).toEqual(['sold','sold'])
    const finished=gameReducer(done,{type:'ACK_GUIDANCE',visitId:'guide-level-2',id:'learned'})
    expect(finished.cash).toBe(done.cash);expect(finished.listings).toEqual(done.listings)
    expect(finished.reception).toEqual(done.reception);expect(finished.owner).toEqual(done.owner)
    expect(residentVisit(finished)).toBeUndefined();expect(finished.resident?.introducedLevel).toBe(2)
    expect(saveAndRead(finished).resident).toEqual(finished.resident)
    expect(gameReducer(finished,{type:'ACK_GUIDANCE',visitId:'guide-level-2',id:'replay'})).toBe(finished)
  })
  it('holds a rent visit while an ordinary visitor is negotiating',()=>{
    const s=batch(),rent={...s,resident:{...s.resident!,debt:300,lastRentDay:0,visits:[{id:'rent',kind:'rent' as const,day:1}]}}
    expect(residentVisit(rent)).toBeUndefined()
    const declined=gameReducer(rent,{type:'DISMISS_CUSTOMER',id:'dismiss'})
    expect(residentVisit(declined)?.kind).toBe('rent')
    expect(declined.listings).toEqual(s.listings)
  })
  it('keeps rent and level-up visits together, and introduces multi-level jumps once',()=>{
    const before={...createGame(),day:6},next=syncResidentVisits(before,{...before,day:7,xp:7000,revenue:7000})
    expect(next.resident?.visits.map(v=>v.kind)).toEqual(['rent','upgrade'])
    const paid=gameReducer(next,{type:'PAY_RENT',id:'both-rent'})
    const visit=residentVisit(paid)!
    expect(visit).toMatchObject({kind:'upgrade',fromLevel:1,level:4})
    expect(guidesForLevels(1,4).map(g=>g.level)).toEqual([2,2,3,3,4,4])
    const learned=gameReducer(paid,{type:'ACK_GUIDANCE',visitId:visit.id,id:'both-guide'})
    expect(learned.resident).toMatchObject({debt:0,introducedLevel:4,visits:[]})
    expect(validateSave(learned)).toBe(true)
  })
  it('migrates old saves without back-rent or old tutorials, including a current due day',()=>{
    for(const [day,lastRentDay,debt]of [[1,0,0],[20,14,0],[21,21,300],[50,49,0]]){
      const legacy={...createGame(),day,xp:15000,revenue:15000};delete legacy.resident
      const restored=saveAndRead(legacy)
      expect(restored.resident).toMatchObject({lastRentDay,debt,introducedLevel:5})
      expect(restored.resident?.visits.some(v=>v.kind==='upgrade')).toBe(false)
      expect(restored.cash).toBe(legacy.cash)
      expect(saveAndRead(restored).resident).toEqual(restored.resident)
    }
  })
  it('rejects malformed resident data at the save boundary without throwing',()=>{
    const s=createGame(),good={lastRentDay:7,introducedLevel:2,debt:300,visits:[{id:'rent-7',kind:'rent',day:7}]}
    expect(validateSave({...s,day:7,resident:good})).toBe(true)
    for(const resident of [null,{...good,debt:-1},{...good,debt:NaN},{...good,lastRentDay:8},{...good,lastRentDay:14},{...good,introducedLevel:8},{...good,visits:[null]},{...good,visits:[...good.visits,...good.visits]},{...good,visits:[{id:'x',kind:'rent',day:6}]},{...good,visits:[{id:'x',kind:'upgrade',day:7,fromLevel:3,level:3}]},{...good,debt:0}])expect(validateSave({...s,day:7,resident})).toBe(false)
  })
})
