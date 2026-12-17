import { describe, expect, it } from 'vitest'
import { createGame, gameReducer } from './engine'
import { dailyBriefing } from './daily-briefing'
import { gameRandom } from './random'
import { certificateNumber, gradingPause, industryStory, queryCertificate } from './industry'
import { parseSave, validateSave } from './storage'
import { ownPackCard } from './valuation'
import { marketEvents } from './business'
import type { Card, GameState, OwnedCard } from './types'

const raw:Card={id:'sample',localId:'025',name:'ピカチュウ',rarity:'AR',image:'/images/eevee.webp',setId:'SV8a',setName:'测试',language:'ja',source:'TCGdex'}
function stateFor(topic:'theft'|'museum'|'backlog') {
  const state={...createGame(),randomSeed:'industry-test',revenue:60000,xp:60000}
  for(let day=1;day<=18;day++){
    const next={...state,day}
    if(industryStory(next)?.topic===topic)return next
  }
  throw new Error('missing story')
}
function prepare(state:GameState){return gameReducer(state,{type:'PREPARE_BUSINESS',pool:[raw],rolls:[],id:`prep-${state.day}`})}
const nextDay=(state:GameState)=>gameReducer({...state,businessClosedDay:state.day},{type:'NEXT_DAY',rolls:[],id:`close-${state.day}`})
function slab(uid:string,day:number):OwnedCard {return {...ownPackCard(raw,uid,1),grade:9,gradingAgency:'PSA',certificateRevokesDay:day}}

describe('seeded card industry events',()=>{
  it('mixes clean slabs with one affected slab and only reveals the current registry result',()=>{
    const state=stateFor('theft'),first=prepare(state),repeat=prepare({...state}),story=industryStory(first)!
    const slabs=first.business!.offers.filter(o=>o.card.grade)
    expect(slabs).toHaveLength(3)
    expect(slabs.every(o=>o.kind==='sell'&&o.card.authenticity?.assessment==='genuine')).toBe(true)
    expect(slabs.filter(o=>o.card.certificateRevokesDay!==undefined)).toHaveLength(1)
    expect(repeat.business?.offers).toEqual(first.business?.offers)
    for(const o of slabs){
      const number=certificateNumber(o.card)!
      expect(queryCertificate(first,number.toLowerCase())).toBe('有效')
      expect(queryCertificate({...first,day:story.end},number)).toBe(o.card.certificateRevokesDay?'已注销':'有效')
    }
    expect(queryCertificate(first,'PSA-XXXX')).toBe('无记录')
    expect(validateSave(first)).toBe(true)
    const archived={...first,business:undefined,reception:undefined,day:story.end}
    const archivedNumber=certificateNumber(slabs.find(o=>o.card.certificateRevokesDay)!.card)!
    expect(queryCertificate(parseSave(JSON.stringify(archived)).state,archivedNumber)).toBe('已注销')
  })
  it('pauses intake only at the named institution, without charging or disturbing jobs already on hand',()=>{
    const state=stateFor('backlog'),story=industryStory(state)!,agency=story.agency!
    const card=ownPackCard(raw,'to-submit',1),s={...state,cards:[card]}
    const grade={type:'GRADE' as const,agency,uid:card.uid,assessment:{method:'manual' as const,inspectedFaces:['front','back'] as ('front'|'back')[]},id:'submit'}
    expect(gradingPause(s,agency)).toBeTruthy()
    expect(gameReducer(s,grade)).toBe(s)
    const other=gameReducer(s,{...grade,agency:agency==='CCIC'?'BGS':'CCIC'})
    expect(other.gradingJobs).toHaveLength(1)
    expect(gameReducer({...s,day:story.end+1},grade).gradingJobs).toHaveLength(1)
    const before=gameReducer({...s,day:story.start-1},grade)
    let returned=before
    while(returned.day<before.gradingJobs[0].dueDay)returned=nextDay(returned)
    expect(returned.cards[0]).toMatchObject({uid:card.uid,gradingAgency:agency})
  })
  it('applies museum demand to Pikachu once during a three-day run',()=>{
    const first=prepare(stateFor('museum')),second=prepare(nextDay(first)),sample=ownPackCard(raw,'pikachu',1)
    for(const state of [first,second]){
      expect(marketEvents(sample,state).filter(e=>e.id.startsWith('museum-')).map(e=>e.multiplier)).toEqual([1.3])
      expect(marketEvents({...sample,name:'イーブイ'},state).some(e=>e.id.startsWith('museum-'))).toBe(false)
    }
  })
  it('only penalizes an actual sale and reports a confirmed complaint exactly once',()=>{
    const state=createGame()
    let card=slab('complaint-0',3)
    for(let i=1;gameRandom(state,`certificate-complaint:${certificateNumber(card)}`)()>=.70;i++)card=slab(`complaint-${i}`,3)
    const stocked=gameReducer({...state,cards:[card]},{type:'LIST_CARD',uid:card.uid,price:1,id:'list'})
    const listing=stocked.listings.find(l=>l.card?.uid===card.uid)!
    const returned=gameReducer(stocked,{type:'UNLIST',listingId:listing.id,id:'unlist'})
    expect(returned.certificateArchive?.some(c=>c.soldDay)).toBeFalsy()
    const sale=gameReducer(stocked,{type:'CUSTOMER_VISIT',listingId:listing.id,customer:0,roll:0,id:'purchase'})
    expect(sale.certificateArchive?.find(c=>c.serial===certificateNumber(card))?.soldDay).toBe(1)
    const day2=nextDay(sale),day3=nextDay(day2),day4=nextDay(day3)
    expect(dailyBriefing(day2).complaints).toHaveLength(0)
    expect(dailyBriefing(day3).complaints).toHaveLength(1)
    expect(day3.owner!.reputation).toBe(day2.owner!.reputation-8)
    expect(day4.owner!.reputation).toBe(day3.owner!.reputation)
    expect(dailyBriefing(day4).complaints).toHaveLength(0)
    expect(queryCertificate(parseSave(JSON.stringify(day4)).state,certificateNumber(card)!)).toBe('已注销')
  })
  it('registers a weekly auction sale completed as part of closing',()=>{
    const card=slab('auction',10)
    const stock:GameState={...createGame(),day:7,businessOpenedDay:7,businessClosedDay:7,xp:1000,cards:[card],reception:{day:7,queue:[],completed:[]}}
    const submitted=gameReducer(stock,{type:'SUBMIT_WEEKLY_CARD',week:1,uid:card.uid,reserve:1,id:'submit'})
    const active=gameReducer(submitted,{type:'START_WEEKLY_AUCTION',week:1,id:'start'})
    const closed=nextDay(active)
    expect(closed.weeklyAuction?.lots[0].status).toBe('sold')
    expect(closed.certificateArchive).toContainEqual({serial:certificateNumber(card),soldDay:7,revokesDay:10})
  })
})
