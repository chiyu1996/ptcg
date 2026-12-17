import { describe, expect, it } from 'vitest'
import { createGame, gameReducer } from './engine'
import { validateSave } from './storage'
import { assignTrainerRoster, COUNTER_TRAINERS, TRAINER_SPRITES, trainerSpriteFor } from './trainer-roster'

const raw={id:'SV8a-223',localId:'223',name:'イーブイex',image:'/images/eevee.webp',setId:'SV8a',setName:'SV8a',language:'ja' as const,source:'TCGdex'}
const ready=()=>gameReducer({...createGame(),xp:60000},{type:'PREPARE_BUSINESS',pool:[raw],rolls:[.5],id:'prepare'})
describe('local trainer rotation',()=>{
  it('ships at least 400 distinct verified local assets with visible bounds',()=>{
    expect(TRAINER_SPRITES.length).toBeGreaterThanOrEqual(400)
    expect(new Set(TRAINER_SPRITES.map(s=>s.id)).size).toBe(TRAINER_SPRITES.length)
    expect(new Set(TRAINER_SPRITES.map(s=>s.visualHash)).size).toBe(TRAINER_SPRITES.length)
    expect(TRAINER_SPRITES.every(s=>s.bounds[2]>0&&s.bounds[3]>0&&s.bounds[0]+s.bounds[2]<=s.width&&s.bounds[1]+s.bounds[3]<=s.height)).toBe(true)
  })
  it('does not repeat across the full rotation, including both counters and consecutive days',()=>{
    let s=ready();const ids:string[]=[]
    for(let i=0;i<40;i++){
      ids.push(...[...s.reception!.queue,...(s.reception!.retailQueue??[])].map(g=>g.trainerSprite!))
      expect(validateSave(JSON.parse(JSON.stringify(s)))).toBe(true)
      s=gameReducer(s,{type:'NEXT_DAY',rolls:[.5],id:`close-${i}`})
      s=gameReducer(s,{type:'PREPARE_BUSINESS',pool:[raw],rolls:[.5],id:`prepare-${i}`})
    }
    expect(ids.length).toBeGreaterThan(400)
    expect(new Set(ids.slice(0,COUNTER_TRAINERS.length)).size).toBe(COUNTER_TRAINERS.length)
    expect(ids.slice(COUNTER_TRAINERS.length,COUNTER_TRAINERS.length+20)).toEqual(ids.slice(0,20))
  })
  it('fixes portraits across refresh, card changes and unrelated customer attributes',()=>{
    const s=ready(),g=s.reception!.queue[0],loaded=JSON.parse(JSON.stringify(s))
    expect(assignTrainerRoster(s)).toBe(s)
    expect(trainerSpriteFor(g.id,g.trainerSprite)).toEqual(trainerSpriteFor(g.id,loaded.reception.queue[0].trainerSprite))
    expect(trainerSpriteFor(g.id)).toEqual(trainerSpriteFor(g.id))
    expect(trainerSpriteFor(g.id,'../../outside')).toEqual(trainerSpriteFor(g.id))
    const original=TRAINER_SPRITES.find(p=>p.id===g.trainerSprite)!
    expect(trainerSpriteFor(g.id,g.trainerSprite)).toMatchObject({src:`/trainers/${original.id}.png`,width:original.width,height:original.height,pose:'counter-portrait'})
  })
  it('fills legacy queues once and preserves existing art and all economic state',()=>{
    const s=ready();delete s.trainerCursor
    s.reception!.queue.forEach(g=>delete g.trainerSprite)
    const old=JSON.parse(JSON.stringify(s)),next=assignTrainerRoster(s)
    expect(next.cash).toBe(old.cash);expect(next.listings).toEqual(old.listings);expect(next.business).toEqual(old.business)
    expect(next.reception!.queue.every(g=>!!g.trainerSprite)).toBe(true)
    expect(assignTrainerRoster(next)).toBe(next)
    expect(validateSave(next)).toBe(true)
  })
  it('rejects invalid persisted cursors and out-of-manifest sprite paths',()=>{
    const s=ready()
    expect(validateSave({...s,trainerCursor:-1})).toBe(false)
    expect(validateSave({...s,trainerCursor:400})).toBe(false)
    const invalid=structuredClone(s);invalid.reception!.queue[0].trainerSprite='../../outside'
    expect(validateSave(invalid)).toBe(false)
  })
  it('replaces a retired picture without discarding an otherwise valid shop save',()=>{
    const s=ready();s.reception!.queue[0].trainerSprite='retired-trainer'
    expect(validateSave(s)).toBe(true)
    const next=assignTrainerRoster(s)
    expect(next.reception!.queue[0].trainerSprite).not.toBe('retired-trainer')
    expect(next.cash).toBe(s.cash);expect(next.cards).toBe(s.cards)
  })
})
