import { describe, expect, it } from 'vitest'
import { createGame, gameReducer } from './engine'
import { appraise } from './owner'
import { validateSave } from './storage'
import { prepareAppraisalLesson } from './appraisal-lesson'
import { cardRarityLabel } from './pull-rates'
import { ownPackCard } from './valuation'
import { counterCard, isAppraisalLessonTrade, REPORT_REPUTATION_GAIN } from './reception'
import { staffOffer, appraiserStamina, appraisalOption, isMentorAppraisal } from './staff'
import type { Card } from './types'

const source:Card={id:'S12a-183',localId:'183',name:'ミュウ',image:'/images/eevee.webp',setId:'S12a',setName:'VSTAR宇宙',language:'ja',source:'TCGdex'}
describe('the first seller at a newly opened shop',()=>{
  const open=()=>gameReducer({...createGame(),randomSeed:'mentor-at-opening'},{type:'PREPARE_BUSINESS',id:'prepare',pool:[source],rolls:[]})
  function meetSeller(){
    let state=gameReducer(open(),{type:'START_BUSINESS',id:'start'})
    state=gameReducer(state,{type:'NEXT_CUSTOMER',id:'shopper'})
    state=gameReducer(state,{type:'DISMISS_CUSTOMER',id:'skip'})
    state=gameReducer(state,{type:'NEXT_CUSTOMER',id:'seller'})
    return gameReducer(state,{type:'SEAT_CUSTOMER',id:'receive'})
  }
  it('keeps one seeded mentor card behind the first buyer, without consuming the specialist lesson',()=>{
    const state=open()
    expect(state.reception!.queue.slice(0,2).map(g=>g.kind)).toEqual(['buy','sell'])
    const mentorCards=state.business!.offers.filter(o=>o.card.uid.startsWith('mentor-'))
    expect(mentorCards).toHaveLength(1)
    const card=mentorCards[0].card
    expect(state.reception!.queue[1].items?.[0].card).toEqual(card)
    expect(card.authenticity?.assessment).toBe('unverified')
    expect(card.condition?.defects).toContainEqual(expect.objectContaining({id:'mentor-spot',face:'back'}))
    expect(isMentorAppraisal(state,card)).toBe(false)
    expect(state.appraisalLessonDay).toBeUndefined()
    expect(validateSave(JSON.parse(JSON.stringify(state)))).toBe(true)
    expect(prepareAppraisalLesson(state,state.business!).business).toEqual(state.business)
  })
  it('allows a free check with no stamina, then confrontation and reporting without taking the card',()=>{
    const seated=meetSeller()
    const state={...seated,owner:{...seated.owner!,stamina:0}}
    const card=counterCard(state)!
    expect(isAppraisalLessonTrade(state,state.reception!.active!)).toBe(true)
    expect(gameReducer(state,{type:'STAFF_CHECKOUT',id:'checkout'})).toBe(state)
    expect(appraisalOption(state,card,'owner')).toMatchObject({available:true,cost:0})
    const found=gameReducer(state,{type:'RECORD_CARD_DEFECTS',uid:card.uid,ids:['mentor-spot'],id:'inspect'})
    expect(counterCard(found)?.inspectedDefectIds).toContain('mentor-spot')
    const checked=gameReducer(found,{type:'APPRAISE_CARD',uid:card.uid,id:'check'})
    expect(counterCard(checked)?.authenticity?.assessment).toBe('counterfeit')
    expect(checked.owner?.stamina).toBe(0)
    expect(gameReducer(checked,{type:'APPRAISE_CARD',uid:card.uid,id:'again'})).toBe(checked)
    const admitted=gameReducer(checked,{type:'CONFRONT_SELLER',id:'confront'})
    const reported=gameReducer(admitted,{type:'REPORT_SELLER',id:'report'})
    expect(reported.reception?.active?.result).toBe('reported')
    expect(reported.owner?.reputation).toBe(state.owner.reputation+REPORT_REPUTATION_GAIN)
    expect(reported.cash).toBe(state.cash)
    expect(reported.cards).toHaveLength(0)
    expect(validateSave(reported)).toBe(true)
  })
  it('allows refusal, keeping the rest of the batch on normal terms',()=>{
    const state=meetSeller()
    const skipped=gameReducer(state,{type:'DECLINE_CARD',id:'decline'})
    const next=gameReducer(skipped,{type:'NEXT_CARD',id:'next'})
    expect(next.reception?.active?.itemIndex).toBe(1)
    expect(next.cash).toBe(state.cash)
    expect(isMentorAppraisal(next,counterCard(next)!)).toBe(false)
    expect(appraisalOption(next,counterCard(next)!,'owner').cost).toBe(8)
    expect(validateSave(next)).toBe(true)
  })
})

describe('the first specialist lesson',()=>{
  it('checks the first-day total after wages and defers the visit if it is unaffordable',()=>{
    const guide=gameReducer({...createGame(),xp:3000},{type:'HIRE_STAFF',role:'guide',id:'guide'})
    const prepare=(cash:number)=>gameReducer({...guide,cash,day:2,randomSeed:'mentor-example'},{type:'PREPARE_BUSINESS',id:'start',pool:[source],rolls:[]})
    const poor=prepare(1199)
    expect(staffOffer(poor,'appraiser').shortfall).toBe(1)
    expect(poor.appraisalLessonDay).toBeUndefined()
    expect(poor.resident?.visits.some(v=>v.kind==='appraisal')).toBe(false)
    expect(prepare(1200).appraisalLessonDay).toBe(2)
  })
  it('lets the player hire during the lesson and examine the next seller before automatic checkout',()=>{
    let state=gameReducer({...createGame(),xp:3000},{type:'HIRE_STAFF',role:'cashier',id:'cashier'})
    state=gameReducer({...state,day:2,cash:1240,randomSeed:'mentor-example'},{type:'PREPARE_BUSINESS',id:'start',pool:[source],rolls:[]})
    state=gameReducer(state,{type:'HIRE_STAFF',role:'appraiser',id:'join'})
    expect(state.cash).toBe(0)
    expect(staffOffer(state,'appraiser').working).toBe(true)
    state=gameReducer(state,{type:'ACK_GUIDANCE',visitId:'appraisal-lesson',id:'ok'})
    state=gameReducer(state,{type:'NEXT_CUSTOMER',id:'first'})
    state=gameReducer(state,{type:'SEAT_CUSTOMER',id:'seat'})
    const uid=counterCard(state)!.uid
    expect(uid).toMatch(/^lesson-/)
    const funded={...state,cash:5000}
    expect(gameReducer(funded,{type:'STAFF_CHECKOUT',id:'auto'})).toBe(funded)
    const result=gameReducer(state,{type:'STAFF_APPRAISE',uid,id:'inspect'})
    expect(counterCard(result)?.authenticity?.assessment).toBe('counterfeit')
    expect(appraiserStamina(result)).toBeLessThan(appraiserStamina(state))
    expect(validateSave(result)).toBe(true)
  })
  it('persists a seeded high-rarity counterfeit and a one-time visit from the mentor',()=>{
    const state={...createGame(),day:2,xp:3000,randomSeed:'mentor-example'}
    const run=()=>gameReducer(state,{type:'PREPARE_BUSINESS',id:'day2',pool:[source],rolls:[]})
    const next=run(), card=next.business!.offers.find(o=>o.card.uid.startsWith('lesson-'))!.card
    expect(next.appraisalLessonDay).toBe(2)
    expect(next.resident?.visits.some(v=>v.kind==='appraisal')).toBe(true)
    expect(validateSave(next)).toBe(true)
    expect(cardRarityLabel(card)).toBe('AR')
    expect(appraise(card,1)).toBeUndefined()
    expect(appraise(card,2)?.authenticity?.assessment).toBe('counterfeit')
    expect(run().business!.offers).toEqual(next.business!.offers)
    expect(prepareAppraisalLesson(next,next.business!).resident?.visits.filter(v=>v.kind==='appraisal')).toHaveLength(1)
  })
  it('keeps pack wear on each physical copy without identifying a defect for the player',()=>{
    const copies=Array.from({length:80},(_,i)=>ownPackCard(source,'pack-teaching-'+i,1))
    const lined=copies.find(c=>c.condition?.defects.some(d=>d.id==='factory-line'))!
    expect(lined).toBeDefined()
    expect(ownPackCard(source,lined.uid,1).condition).toEqual(lined.condition)
    expect(lined.inspectedDefectIds).toBeUndefined()
    expect(copies.some(c=>c.condition?.defects.length===0)).toBe(true)
    const before={...createGame(),cards:[lined]}
    const after=gameReducer(before,{type:'RECORD_CARD_DEFECTS',uid:lined.uid,ids:['invalid','factory-line','factory-line'],id:'scan'})
    expect(after.cards[0].inspectedDefectIds).toEqual(['factory-line'])
    expect(gameReducer(after,{type:'RECORD_CARD_DEFECTS',uid:lined.uid,ids:['factory-line'],id:'again'})).toBe(after)
  })
})
