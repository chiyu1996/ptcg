import { describe, expect, it } from 'vitest'
import { createGame, gameReducer } from './engine'
import { afterHoursOpen, afterHoursReducer, blindPoolPrice, blindPrizeCell, blindDismissalFee, blindOpenedSlots, blindShopName, normalizeTrueAuction, prepareBlindPool, validBlindPool } from './after-hours'
import { BLIND_TIERS } from './after-hours'
import { cardRarityLabel } from './pull-rates'
import { gradedCardValue } from './valuation'
import { parseSave, validateSave } from './storage'
import type { BlindPool, BusinessState, Card, CounterCustomer, GameState } from './types'

const raw: Card = { id:'a', localId:'1', name:'皮卡丘', setId:'sample', setName:'真实来源卡池', language:'ja', image:'/images/pikachu.webp', source:'TCGdex' }
const other: Card = { ...raw, id:'b', name:'伊布', localId:'2' }
const ready = (): GameState => ({ ...createGame(), cash:1000000, xp:1000, businessClosedDay:1, reception:{day:1,queue:[],completed:[],retailQueue:[],retailCompleted:[]} })
const guest = (patch:Partial<CounterCustomer> = {}):CounterCustomer => ({id:'guest',kind:'sell',customer:0,insight:0,scrutiny:0,stage:'resolved',attempts:0,rapport:0,chatted:false,offer:10,message:'',...patch})
const prepare = (state = ready()):GameState => afterHoursReducer(state,{type:'PREPARE_BLIND_POOL',pool:[raw,other],rolls:[0,.99],id:`prepare-${state.day}`})!
const legacy = ():GameState => {
  const state=prepare(), source=state.blindPool!
  const cards=source.cards.slice(0,12).map(c=>({...c,gradingAgency:'PSA' as const,value:gradedCardValue(c,10,'PSA')}))
  return {...state,blindPool:{...source,cards,layout:undefined,price:blindPoolPrice(cards,1)}}
}
const draw = (state:GameState,id:string,roll=0):GameState => afterHoursReducer(state,{type:'DRAW_BLIND_BOX',roll,id})!
const dismiss = (state:GameState,id='dismiss',poolId=state.blindPool?.id??'missing'):GameState => gameReducer(state,{type:'DISMISS_BLIND_SHOP',poolId,id})

describe('closing-time customer gate',()=>{
  it('waits for the current day and both customer lanes, including unresolved batch items',()=>{
    const s=ready()
    expect(afterHoursOpen(s)).toBe(true)
    expect(afterHoursOpen({...s,reception:undefined})).toBe(false)
    expect(afterHoursOpen({...s,day:2})).toBe(false)
    const r=s.reception!
    expect(afterHoursOpen({...s,reception:{...r,queue:[guest()]}})).toBe(false)
    expect(afterHoursOpen({...s,reception:{...r,active:guest({stage:'negotiating'})}})).toBe(false)
    expect(afterHoursOpen({...s,reception:{...r,retailQueue:[guest()]}})).toBe(false)
    expect(afterHoursOpen({...s,reception:{...r,retail:guest({stage:'arriving'})}})).toBe(false)
    const pending=guest({items:[{id:'one',status:'bought'},{id:'two',status:'pending'}]})
    expect(afterHoursOpen({...s,reception:{...r,active:pending}})).toBe(false)
    expect(afterHoursOpen({...s,reception:{...r,retail:pending}})).toBe(false)
    expect(afterHoursOpen({...s,reception:{...r,completed:[pending]}})).toBe(false)
    expect(afterHoursOpen({...s,reception:{...r,active:guest({items:[{id:'done',status:'declined'}]})}})).toBe(true)
  })
})

describe('finite simulated grade-10 blind pool',()=>{
  const sources=BLIND_TIERS.flatMap(t=>t.codes.split(' / ').map(rarity=>({...raw,id:'test-'+rarity,rarity})))
  it.each(BLIND_TIERS)('keeps every regular and all four jackpots in $codes',tier=>{
    const s=prepare()
    const pool=prepareBlindPool(s,sources,[],tier.id)!
    expect(pool.cards).toHaveLength(100)
    expect(pool.cards.every(c=>tier.codes.split(' / ').includes(cardRarityLabel(c)))).toBe(true)
    const high=Math.max(...pool.cards.slice(0,96).map(c=>c.value))
    expect(pool.cards.filter(c=>c.value>high)).toHaveLength(4)
    expect(validBlindPool(pool,()=>true)).toBe(true)
    expect(prepareBlindPool(s,[...sources],[],tier.id)).toEqual(pool)
  })
  it('repairs unclaimed off-tier jackpots without changing prizes that were already drawn',()=>{
    const s=prepare()
    const pool=s.blindPool!
    pool.rarityVersion=2
    for(const c of pool.cards.slice(96))Object.assign(c,{id:'old-special',rarity:'SAR'})
    const state=draw(s,'draw-old',.999)
    expect(state.cards.at(-1)?.rarity).toBe('SAR')
    const loaded=parseSave(JSON.stringify(state)).state
    expect(loaded.blindPool!.cards.slice(96,99).every(c=>cardRarityLabel(c).startsWith('C'))).toBe(true)
    expect(loaded.blindPool!.cards[99].rarity).toBe('SAR')
    expect(loaded.cards.at(-1)?.uid).toBe(pool.cards[99].uid)
    expect(validateSave(loaded)).toBe(true)
  })
  it('charges only once for a draw from the same wheel state and records actual purchase day',()=>{
    const s=prepare()
    const next={...s,day:2,businessClosedDay:2,reception:{...s.reception!,day:2}}
    const action={type:'DRAW_BLIND_BOX' as const,roll:.98,poolId:s.blindPool!.id,expectedDrawCount:0,id:'wheel'}
    const bought=gameReducer(next,action)
    expect(bought.cards.at(-1)).toMatchObject({acquiredDay:2,costBasis:s.blindPool!.price})
    expect(bought.cash).toBe(s.cash-s.blindPool!.price)
    expect(gameReducer(bought,{...action,id:'repeat-wheel'})).toBe(bought)
  })
  it.each([12, 100])('preserves a %i-box stall whose unmarked common later received an ACE code', size => {
    const state = draw(size === 12 ? legacy() : prepare(), 'first-prize')
    const pool = state.blindPool!
    delete pool.rarityVersion
    Object.assign(pool.cards[1], {
      id: 'SV8a-142', setId: 'SV8a', localId: '142', name: 'つりざおMAX', pricingRevision: 'old-price',
    })
    const loaded = parseSave(JSON.stringify(state)).state
    expect(loaded.blindPool).toEqual(pool)
    expect(loaded.cash).toBe(state.cash)
    expect(draw(loaded, 'next-prize').blindPool?.drawn).toEqual([pool.cards[0].uid, pool.cards[1].uid])
    expect(validBlindPool({ ...pool, rarityVersion: 2 }, () => true)).toBe(false)
  })

  it('saves the chosen physical box, rejects repeat purchases and stale shop selections',()=>{
    const s=legacy(),action={type:'DRAW_BLIND_BOX' as const,roll:.4,slot:9,poolId:s.blindPool!.id,id:'chosen-box'}
    const next=gameReducer(s,action)
    expect(next.blindPool!.openedSlots).toEqual([9])
    expect(next.blindPool!.drawn).toHaveLength(1)
    expect(next.cash).toBe(s.cash-s.blindPool!.price)
    expect(gameReducer(next,action)).toBe(next)
    expect(gameReducer(next,{...action,id:'double-click'})).toBe(next)
    for(const slot of [-1,12,1.2,NaN])expect(gameReducer(s,{...action,slot})).toBe(s)
    expect(gameReducer(s,{...action,poolId:'old-shop'})).toBe(s)
    const reloaded=JSON.parse(JSON.stringify(next)) as GameState
    expect(validateSave(reloaded)).toBe(true)
    expect(blindOpenedSlots(reloaded.blindPool!)).toEqual([9])
  })
  it('keeps sold slots for legacy pools and validates slot history',()=>{
    const first=draw(legacy(),'legacy-first')
    delete first.blindPool!.openedSlots
    expect(blindOpenedSlots(first.blindPool!)).toEqual([0])
    const next=draw(first,'legacy-next')
    expect(next.blindPool!.openedSlots).toEqual([0,1])
    for(const openedSlots of [[0],[0,0],[0,12],[0,-1],[0,1.5]])expect(validBlindPool({...next.blindPool!,openedSlots},()=>true)).toBe(false)
  })
  it('uses actual sources, creates clean genuine graded instances and rounds the lowest-tier break-even price up to ten',()=>{
    const pool=prepareBlindPool(ready(),[raw,other],[0,.99])!
    expect(pool.cards).toHaveLength(100)
    expect(new Set(pool.cards.map(c=>c.uid)).size).toBe(100)
    expect(new Set(pool.cards.slice(0,96).map(c=>c.id))).toEqual(new Set(['a','b']))
    expect(pool.cards.slice(0,96).every(c=>[raw.image,other.image].includes(c.image))).toBe(true)
    expect(pool.cards.every(c=>c.grade===10&&c.condition?.defects.length===0&&c.authenticity?.counterfeit===false&&c.authenticity?.assessment==='genuine')).toBe(true)
    expect(pool.cards.every(c=>c.value===gradedCardValue(c,10,c.gradingAgency))).toBe(true)
    expect(pool.cards.slice(96).every(c=>c.value>Math.max(...pool.cards.slice(0,96).map(c=>c.value)))).toBe(true)
    expect(Array.from({length:9},(_,i)=>pool.cards.filter((_,j)=>blindPrizeCell(j)===i).length)).toEqual([12,12,12,12,4,12,12,12,12])
    expect(pool.price).toBe(blindPoolPrice(pool.cards,1))
    expect(prepareBlindPool(ready(),[raw,other],[0,.99])).toEqual(pool)
    expect(validBlindPool(pool,()=>true)).toBe(true)
    expect(prepareBlindPool(ready(),[],[])).toBeUndefined()
    expect(prepareBlindPool(ready(),[{...raw,image:''}],[])).toBeUndefined()
  })

  it('debits once, records the expense and draws each fixed UID without replacement',()=>{
    let s=prepare()
    const pool=s.blindPool!,initial=s.cash
    for(let i=0;i<100;i++)s=draw(s,`draw-${i}`)
    expect(s.cash).toBe(initial-100*pool.price)
    expect(s.cards.map(c=>c.uid)).toEqual(pool.cards.map(c=>c.uid))
    expect(s.blindPool!.cards).toBe(pool.cards)
    expect(s.blindPool!.drawn).toHaveLength(100)
    expect(new Set(s.blindPool!.drawn).size).toBe(100)
    expect(s.ledger.filter(e=>e.kind==='purchase')).toHaveLength(100)
    expect(s.finance!.days.find(d=>d.day===1)!.expenses).toBe(100*pool.price)
    expect(draw(s,'after-sold-out')).toBe(s)
    expect(draw(s,'draw-0')).toBe(s)
  })

  it('blocks cash, level, roll and customer violations atomically while preparation can run early',()=>{
    const s=prepare(),pending={...s,reception:{...s.reception!,active:guest({stage:'negotiating'})}}
    for(const invalid of [pending,{...s,cash:s.blindPool!.price-1},{...s,xp:0}]){
      expect(draw(invalid,'blocked')).toBe(invalid)
    }
    expect(draw(s,'invalid-roll',Number.NaN)).toBe(s)
    const early={...ready(),reception:undefined}
    expect(prepare(early).blindPool).toBeDefined()
    const once=draw(s,'once')
    expect(draw(once,'once')).toBe(once)
  })

  it('keeps its remaining gallery and fixed price across JSON reloads, days and prepare replays',()=>{
    const first=draw(prepare(),'first',.99)
    const loaded=JSON.parse(JSON.stringify(first)) as GameState
    expect(prepare(loaded)).toBe(loaded)
    const tomorrow={...loaded,day:2,reception:{day:2,queue:[],completed:[]}}
    expect(prepare(tomorrow)).toBe(tomorrow)
    let empty=loaded
    for(let i=1;i<100;i++)empty=draw(empty,`rest-${i}`)
    expect(prepare(empty)).toBe(empty)
    const next={...empty,day:2,reception:{day:2,queue:[],completed:[]}}
    expect(prepare(next).blindPool!.drawn).toEqual([])
    expect(prepare(next).blindPool!.id).not.toBe(empty.blindPool!.id)
  })

  it('rejects forged galleries, duplicate UIDs, impossible drawn entries and invalid prices',()=>{
    const pool=prepare().blindPool!
    const bad:BlindPool[]=[{...pool,id:''},{...pool,id:'blind-pool-99999999999999999999999999999999'},{...pool,price:0},{...pool,price:NaN},{...pool,drawn:[pool.cards[0].uid,pool.cards[0].uid]},{...pool,drawn:['unknown']},{...pool,cards:pool.cards.slice(1)},
      ...[{grade:9},{gradingAgency:'unknown'},{authenticity:{counterfeit:true,quality:1,assessment:'genuine'}},{uid:pool.cards[1].uid}].map(patch=>({...pool,cards:[{...pool.cards[0],...patch},...pool.cards.slice(1)]} as BlindPool))]
    expect(bad.every(p=>!validBlindPool(p,()=>true))).toBe(true)
    expect(validBlindPool(pool,()=>false)).toBe(false)
  })
})

describe('paid blind-shop departure',()=>{
  it('charges only the departure fee, keeps acquired cards and abandons the remaining prizes',()=>{
    const s=draw(prepare(),'first'),fee=blindDismissalFee(s.blindPool!),next=dismiss(s)
    expect(next.cash).toBe(s.cash-fee)
    expect(next.cards).toMatchObject(s.cards)
    expect(next.blindPool).toMatchObject({id:s.blindPool!.id,drawn:s.blindPool!.drawn,closed:{day:1,reason:'dismissed'}})
    expect(next.blindPool!.cards).toBe(s.blindPool!.cards)
    expect(next.cards).toHaveLength(1)
    expect(next.ledger[0]).toMatchObject({kind:'dismissal',amount:-fee,day:1})
    expect(next.ledger[0].text).toContain('放弃 99 张')
    expect(next.finance!.days.find(d=>d.day===1)!.expenses).toBe(s.blindPool!.price+fee)
    expect([next.xp,next.revenue,next.owner]).toEqual([s.xp,s.revenue,s.owner])
    expect(validateSave(next)).toBe(true)
  })

  it('prices departures at half a box rounded to yuan with a ¥100 minimum',()=>{
    const pool=prepare().blindPool!
    expect(blindDismissalFee({...pool,price:100})).toBe(100)
    expect(blindDismissalFee({...pool,price:200})).toBe(100)
    expect(blindDismissalFee({...pool,price:501})).toBe(251)
    expect(blindDismissalFee({...pool,price:2000})).toBe(1000)
    const base=prepare(),fee=blindDismissalFee(base.blindPool!)
    const exact={...base,cash:fee}
    expect(dismiss(exact).cash).toBe(0)
    const short={...exact,cash:fee-1}
    expect(dismiss(short,'short')).toBe(short)
  })

  it('rejects unavailable shops, stale confirmation, missing funds and customer or level violations without a charge',()=>{
    const s=prepare()
    const invalid:GameState[]=[{...s,blindPool:undefined},{...s,xp:0},{...s,cash:99},{...s,reception:undefined},
      {...s,reception:{...s.reception!,retailQueue:[guest()]}},
      {...s,reception:{...s.reception!,active:guest({stage:'negotiating'})}}]
    for(const state of invalid)expect(dismiss(state)).toBe(state)
    expect(dismiss(s,'stale','previous-shop')).toBe(s)
    let empty=s
    for(let i=0;i<100;i++)empty=draw(empty,`empty-${i}`)
    expect(dismiss(empty)).toBe(empty)
    const departed=dismiss(s)
    expect(dismiss(departed)).toBe(departed)
    expect(dismiss(departed,'another-click')).toBe(departed)
  })

  it('persists departure through reload and prevents same-day redraws, catalog switches or repeated preparation',()=>{
    const departed=dismiss(draw(prepare(),'first'))
    const loaded=JSON.parse(JSON.stringify(departed)) as GameState
    expect(validateSave(loaded)).toBe(true)
    expect(draw(loaded,'after-departure')).toBe(loaded)
    expect(afterHoursReducer(loaded,{type:'PREPARE_BLIND_POOL',pool:[other],rolls:[.99],id:'different-catalog'})).toBe(loaded)
    expect(dismiss(loaded,'replay-click')).toBe(loaded)
    const tomorrow=gameReducer(loaded,{type:'NEXT_DAY',rolls:[.5],id:'tomorrow'})
    const renewed=prepare(tomorrow)
    expect(renewed.blindPool!.id).toBe('blind-pool-2-common')
    expect(renewed.blindPool!.closed).toBeUndefined()
    expect(renewed.blindPool!.drawn).toEqual([])
    expect(renewed.blindPool!.cards).toHaveLength(100)
    expect(renewed.cards).toEqual(tomorrow.cards)
    expect(renewed.cash).toBe(tomorrow.cash)
    expect(renewed.cards[0].uid).toBe(loaded.cards[0].uid)
    expect(blindShopName(renewed.blindPool!)).not.toBe(blindShopName(loaded.blindPool!))
    expect(validateSave(renewed)).toBe(true)
  })

  it('waits until tomorrow when dismissing a shop carried over from earlier days',()=>{
    const s={...draw(prepare(),'first'),day:4,businessClosedDay:4,reception:{day:4,queue:[],completed:[]}}
    const departed=dismiss(s)
    expect(departed.blindPool!.closed).toEqual({day:4,reason:'dismissed'})
    expect(prepare(departed)).toBe(departed)
    expect(prepare({...departed,day:5,reception:{day:5,queue:[],completed:[]}}).blindPool!.id).toBe('blind-pool-5-common')
    // A long-held shop must still change even when the calendar cycles to the same name.
    const held={...s,day:6,businessClosedDay:6,reception:{day:6,queue:[],completed:[]}},left=dismiss(held,'late-departure')
    const next=prepare({...left,day:7,reception:{day:7,queue:[],completed:[]}})
    expect(blindShopName(next.blindPool!)).not.toBe(blindShopName(held.blindPool!))
  })

  it('also waits until tomorrow after the last prize is drawn from an older shop',()=>{
    let s=prepare()
    for(let i=0;i<99;i++)s=draw(s,`early-${i}`)
    const today=draw({...s,day:4,businessClosedDay:4,reception:{day:4,queue:[],completed:[]}},'last')
    expect(today.blindPool!.closed).toEqual({day:4,reason:'sold-out'})
    expect(prepare(today)).toBe(today)
    expect(prepare({...today,day:5,reception:{day:5,queue:[],completed:[]}}).blindPool!.id).toBe('blind-pool-5-common')
  })

  it('accepts existing active pools and rejects impossible closure records',()=>{
    const old=prepare(),pool=old.blindPool!
    expect(validateSave(old)).toBe(true)
    const bad:BlindPool[]=[{...pool,closed:{day:0,reason:'dismissed'}},{...pool,closed:{day:2,reason:'dismissed'}},
      {...pool,closed:{day:1.5,reason:'dismissed'}},{...pool,closed:{day:1,reason:'sold-out'}},
      {...pool,drawn:pool.cards.map(c=>c.uid),closed:{day:1,reason:'dismissed'}},
      {...pool,closed:{day:1,reason:'unknown'} as unknown as BlindPool['closed']},{...pool,closed:null as unknown as BlindPool['closed']}]
    expect(bad.every(p=>!validateSave({...old,blindPool:p}))).toBe(true)
    expect(validBlindPool({...pool,id:'blind-pool-2'},()=>true,1)).toBe(false)
    for(const shopIndex of [-1,6,1.5,NaN])expect(validBlindPool({...pool,shopIndex},()=>true)).toBe(false)
    const legacy={...pool};delete legacy.shopIndex
    expect(validBlindPool(legacy,()=>true,1)).toBe(true)
    const renewed=prepareBlindPool({...old,day:7,blindPool:{...legacy,closed:{day:6,reason:'dismissed'}}},[raw],[.5])!
    expect(blindShopName(renewed)).not.toBe(blindShopName(legacy))
    expect(blindShopName(pool)).toBe(blindShopName(JSON.parse(JSON.stringify(pool))))
  })
})

it('makes only freshly prepared auction lots public and genuine while preserving lot identities and budgets',()=>{
  const card=prepare().blindPool!.cards[0]
  const business:BusinessState={day:1,events:[],offers:[],auction:{id:'auction-1',title:'old',clue:'hidden',cards:[{...card,authenticity:{counterfeit:true,quality:1,assessment:'unverified'}}],bidders:[{name:'甲',ceiling:500,tell:'谨慎'}],currentBid:100,increment:20,leader:'拍卖师',round:0,status:'active',log:['old']}}
  const result=normalizeTrueAuction(business)
  expect(result.auction.cards[0]).toMatchObject({uid:card.uid,id:card.id,authenticity:{counterfeit:false,assessment:'genuine'}})
  expect(result.auction.title).toContain('真品卡牌拍卖')
  expect(result.auction.clue).toContain('公开')
  expect(result.auction.bidders).toEqual(business.auction.bidders)
  expect(result.auction.currentBid).toBe(100)
  expect(business.auction.cards[0].authenticity!.counterfeit).toBe(true)
})
