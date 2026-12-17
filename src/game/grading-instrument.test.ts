import { awaitMail } from './advance-mail-fixture'
import { describe, expect, it } from 'vitest'
import { createGame, gameReducer, ownCard } from './engine'
import { parseSave, validateSave } from './storage'
import { GRADING_INSTRUMENT } from './grading-instrument'
import { agencyGrade, estimatedAgencyGrade } from './business'
import type { AgencyId, GameAction, GameState, GradingAssessment } from './types'

const card = ownCard({id:'grader-01', localId:'01', name:'ピカチュウ', image:'/card.jpg', setId:'test', setName:'Test', language:'ja', source:'TCGdex'}, 'sample', 1)
card.condition = {version:1,defects:[{id:'edge',kind:'edge',severity:2,face:'back',x:0.8,y:49,angle:90,size:3}]}
const shop = (xp=15000):GameState => ({...createGame(), xp, revenue:15000, cash:15000, cards:[card]})
const purchase:GameAction = {type:'BUY_GRADING_INSTRUMENT',id:'buy-tool'}
const submit = (s:GameState, assessment:GradingAssessment, agency:AgencyId='CCIC') => gameReducer(s,{type:'GRADE',uid:card.uid,agency,id:'submission',assessment})
const manual: GradingAssessment = {method:'manual',inspectedFaces:['front','back']}

describe('manual grades and the grading instrument',()=>{
  it('requires scanning both sides, accepts clean cards, and estimates from recorded marks alone',()=>{
    const s=shop(3000)
    expect(submit(s,{method:'instrument'})).toBe(s)
    expect(submit(s,undefined as unknown as GradingAssessment)).toBe(s)
    expect(submit(s,{method:'manual',inspectedFaces:['front']})).toBe(s)
    expect(submit(s,{method:'manual',scores:{corners:10,edges:10,surface:10}} as unknown as GradingAssessment)).toBe(s)
    expect(submit(s,manual).gradingJobs[0]).toMatchObject({estimate:10,grade:9,dueDay:8,fee:180})
    const scanned={...s,cards:[{...card,inspectedDefectIds:['edge']}]}
    expect(submit(scanned,manual).gradingJobs[0]).toMatchObject({estimate:9,grade:9})
    expect(estimatedAgencyGrade({...card,inspectedDefectIds:['missing']})).toBe(10)
    const clean={...s,cards:[{...card,condition:{version:1 as const,defects:[]}}]}
    expect(submit(clean,manual).gradingJobs[0]).toMatchObject({estimate:10,grade:10})
  })
  it('scores a large old white spot by its actual size once it is seen',()=>{
    const marked={...card,condition:{version:1 as const,defects:[{...card.condition!.defects[0],size:4,severity:1 as const}]}}
    expect(estimatedAgencyGrade(marked,'PCG')).toBe(10)
    const recorded={...marked,inspectedDefectIds:['edge']}
    for(const agency of ['CCIC','PCG','CGC','PSA','BGS'] as const){
      expect(estimatedAgencyGrade(recorded,agency)).toBe(agencyGrade(recorded,agency))
      expect(agencyGrade(recorded,agency)).toBeLessThan(10)
    }
  })
  it('applies institution-specific strictness and reserves BGS 10 for a flawless copy',()=>{
    expect(agencyGrade(card,'PCG')).toBe(9)
    expect(agencyGrade(card,'PSA')).toBe(8)
    const minor={...card,condition:{version:1 as const,defects:[{...card.condition!.defects[0],severity:1 as const,size:1}]}}
    expect(agencyGrade(minor,'PSA')).toBe(10)
    expect(agencyGrade(minor,'BGS')).toBe(9.5)
    expect(agencyGrade({...minor,condition:{version:1,defects:[]}},'BGS')).toBe(10)
    const heavilyDamaged={...card,condition:{version:1 as const,defects:Array.from({length:3},(_,i)=>({...card.condition!.defects[0],id:'dent-'+i,kind:'dent' as const,severity:3 as const}))},inspectedDefectIds:['dent-0','dent-1','dent-2']}
    const graded=submit({...shop(60000),cards:[heavilyDamaged]},manual,'PSA')
    expect(graded.gradingJobs[0]).toMatchObject({estimate:1,grade:1})
    expect(validateSave(graded)).toBe(true)
    expect(validateSave({...graded,gradingJobs:[{...graded.gradingJobs[0],estimate:1.5}]})).toBe(false)
  })
  it('compares the player estimate to the condition-based grade even after a save round-trip',()=>{
    const sent=submit(shop(3000),manual)
    const restored=parseSave(JSON.stringify(sent)).state
    const returned=awaitMail(restored)
    expect(returned.cards[0]).toMatchObject({grade:9,gradingHistory:[{estimate:10,grade:9,status:'graded'}]})
    expect(validateSave(returned)).toBe(true)
  })
  it('charges only once and retains the instrument, normal fees, and turnaround on reload',()=>{
    const s=shop()
    for(const invalid of [shop(7000),{...s,cash:GRADING_INSTRUMENT.price-1},{...s,revenue:2999}]) expect(gameReducer(invalid,purchase)).toBe(invalid)
    const bought=gameReducer(s,purchase)
    expect(bought.cash).toBe(s.cash-GRADING_INSTRUMENT.price)
    expect(bought.ledger[0]).toMatchObject({kind:'grading',amount:-GRADING_INSTRUMENT.price})
    expect(gameReducer(bought,{...purchase,id:'another'})).toBe(bought)
    const loaded=parseSave(JSON.stringify(bought)).state
    expect(loaded.gradingInstrument).toBe(true)
    const queued=submit(loaded,{method:'instrument'})
    expect(queued.gradingJobs[0]).toMatchObject({grade:9,dueDay:8,fee:180})
    expect(queued.gradingJobs[0].estimate).toBeUndefined()
    expect(queued.gradingJobs[0].card.inspectedDefectIds).toEqual(['edge'])
    expect(queued.cash).toBe(loaded.cash-180)
    expect(submit(queued,{method:'instrument'})).toBe(queued)
    expect(submit({...shop(3000),gradingInstrument:true},{method:'instrument'}).gradingJobs).toHaveLength(0)
  })
  it('restores legacy pending jobs and rejects corrupt instrument state and estimates',()=>{
    const legacy=submit(shop(3000),manual)
    delete legacy.gradingJobs[0].estimate
    legacy.gradingJobs[0].dueDay=2
    legacy.gradingJobs[0].grade=7
    const parsed=parseSave(JSON.stringify(legacy)).state
    expect(parsed.gradingJobs[0].grade).toBe(7)
    expect(gameReducer(parsed,{type:'NEXT_DAY',rolls:[],id:'legacy-return'}).cards[0].grade).toBe(7)
    expect(parsed.gradingInstrument).toBeUndefined()
    expect(validateSave({...legacy,gradingInstrument:'yes'})).toBe(false)
    expect(validateSave({...legacy,gradingJobs:[{...legacy.gradingJobs[0],estimate:20}]})).toBe(false)
  })
})
