import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { classifyPullCard, drawPackOpening, TREASURE_PACK_CHANCE, TREASURE_TIERS, treasurePackRates } from './pull-rates'
import { createGame, gameReducer } from './engine'
import { packProduct, STARTER_SET } from './catalog'
import { cardValue } from './valuation'
import { readSave, SAVE_KEY, validateSave } from './storage'
import { CURATED_PACKS } from './pack-catalog'
import type { Card } from './types'

const card = (rarity: string): Card => ({ id:`test-${rarity}`, localId:'001', rarity, name:'测试卡', image:'/images/eevee.webp', setId:'SV8a', setName:'太晶庆典 ex', language:'ja', source:'test' })
const common=card('C'), rr=card('RR'), art=card('AR'), sr=card('SR'), sar=card('SAR'), gold=card('UR')
const pool = [common, rr, art, sr, sar, gold]
const rollSequence = (values: number[]) => { let i=0; return () => values[i++] ?? .5 }

describe('independent treasure packs', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('upgrades every slot to an existing illustration-or-higher card on a successful pack roll', () => {
    const result = drawPackOpening(pool, 10, rollSequence([TREASURE_PACK_CHANCE - Number.EPSILON]))
    expect(result.treasure).toBe(true)
    expect(result.cards).toHaveLength(10)
    expect(result.cards.every(c => TREASURE_TIERS.includes(classifyPullCard(c).tier) && pool.includes(c))).toBe(true)
    expect(pool.map(c => c.rarity)).toEqual(['C','RR','AR','SR','SAR','UR'])
  })
  it('uses a strict trigger boundary and leaves ordinary pack slots intact', () => {
    const result = drawPackOpening(pool, 5, rollSequence([TREASURE_PACK_CHANCE, 0, 0, 0, 0, 0]))
    expect(result).toEqual({ treasure:false, cards:[common, common, common, common, rr] })
    for (const roll of [NaN, Infinity, -1, 1]) expect(drawPackOpening(pool, 5, rollSequence([roll])).treasure).toBe(false)
  })
  it('produces precisely the advertised 0.5% trigger rate over stratified independent pack rolls', () => {
    let treasures=0
    for (let i=0;i<10000;i++) if (drawPackOpening(pool, 1, rollSequence([(i+.5)/10000])).treasure) treasures++
    expect(treasures).toBe(50)
  })
  it('retains relative rarity weights inside treasure packs without adding common or double-rare slots', () => {
    const counts: Record<string,number> = {}
    for (let i=0;i<500;i++) {
      const result=drawPackOpening(pool, 1, rollSequence([0,(i+.5)/500]))
      counts[result.cards[0].rarity!]=(counts[result.cards[0].rarity!]??0)+1
    }
    expect(counts).toEqual({AR:300,SR:130,SAR:60,UR:10})
    const rates=treasurePackRates(pool)
    expect(rates.chance).toBe(.005)
    expect(rates.totalCards).toBe(4)
    expect(rates.tiers.reduce((n,t)=>n+t.treasureProbability,0)).toBeCloseTo(1)
  })
  it('judges each of five packs independently and consumes one pack roll plus one roll per card', () => {
    const rolls=[.9,0,.9,.004,.9].flatMap(packRoll=>[packRoll,...Array(10).fill(.5)])
    const random=vi.fn(rollSequence(rolls))
    const results=Array.from({length:5},()=>drawPackOpening(pool,10,random))
    expect(results.map(r=>r.treasure)).toEqual([false,true,false,true,false])
    expect(random).toHaveBeenCalledTimes(55)
    expect(results.flatMap(r=>r.cards)).toHaveLength(50)
  })
  it('disables treasure packs when high tiers are missing and renormalizes a partial high-tier pool', () => {
    expect(drawPackOpening([common,rr,{...gold,image:''}],5,()=>0)).toEqual({treasure:false,cards:[common,common,common,common,rr]})
    expect(treasurePackRates([common,rr]).chance).toBe(0)
    expect(drawPackOpening([common,sr],5,()=>0)).toEqual({treasure:true,cards:Array(5).fill(sr)})
    expect(treasurePackRates([common,sr]).tiers.find(t=>t.id==='super')?.treasureProbability).toBe(1)
  })
  it('does not consume randomness or award treasure on invalid or empty input', () => {
    const random=vi.fn(()=>0)
    for (const size of [0,-1,1.5,101,NaN]) expect(drawPackOpening(pool,size,random)).toEqual({cards:[],treasure:false})
    expect(drawPackOpening([],10,random)).toEqual({cards:[],treasure:false})
    expect(drawPackOpening([{...gold,image:''}],10,random)).toEqual({cards:[],treasure:false})
    expect(random).not.toHaveBeenCalled()
  })
  it.each(CURATED_PACKS)('opens a valid treasure pack from the actual Japanese $id pool without changing source identities', pack => {
    const data=JSON.parse(readFileSync(new URL(`../../public/data/ja-${pack.id}.json`,import.meta.url),'utf8')) as {cards:Card[]}
    const result=drawPackOpening(data.cards,pack.size,()=>0)
    expect(result.treasure).toBe(true)
    expect(result.cards).toHaveLength(pack.size)
    expect(result.cards.every(c=>data.cards.includes(c)&&c.language==='ja'&&c.setId===pack.id&&TREASURE_TIERS.includes(classifyPullCard(c).tier))).toBe(true)
    expect(treasurePackRates(data.cards).chance).toBe(TREASURE_PACK_CHANCE)
  })
  it('settles a mixed opening once, records the treasure, preserves prices and survives reload', () => {
    const source={...createGame(),packsOpened:30},product=packProduct(STARTER_SET)
    const cards=[...Array(10).fill(common),...Array(10).fill(sr)]
    const action={type:'OPEN' as const,productId:product.id,packs:2,cards,treasurePacks:[1],id:'treasure-open'}
    const s=gameReducer(source,action)
    expect(s.cards).toHaveLength(20)
    expect(s.stock[product.id].quantity).toBe(source.stock[product.id].quantity-2)
    expect(s.packsOpened).toBe(32)
    expect(s.cash).toBe(source.cash)
    expect(s.cards.every(c=>c.value===cardValue(c)&&c.authenticity?.assessment==='genuine')).toBe(true)
    expect(s.ledger[0]).toMatchObject({kind:'open',amount:0})
    expect(s.ledger[0].text).toContain('发现 1 个宝藏包')
    expect(gameReducer(s,action)).toBe(s)
    expect(validateSave(JSON.parse(JSON.stringify(s)))).toBe(true)
    const store=new Map([[SAVE_KEY,JSON.stringify(s)]])
    vi.stubGlobal('localStorage',{getItem:(k:string)=>store.get(k),setItem:(k:string,v:string)=>store.set(k,v)})
    const restored=readSave().state
    expect(restored.cards).toHaveLength(20)
    expect(restored.cash).toBe(s.cash)
    expect(restored.ledger).toEqual(s.ledger)
    expect(gameReducer(restored,action)).toBe(restored)
  })
  it('rejects invalid treasure indices and ordinary cards falsely marked as treasure atomically', () => {
    const s=createGame(),product=packProduct(STARTER_SET),cards=Array(20).fill(sr)
    for (const indices of [[-1],[2],[1.5],[0,0],null,'0']) {
      expect(gameReducer(s,{type:'OPEN',productId:product.id,packs:2,cards,treasurePacks:indices as number[],id:'bad-treasure'})).toBe(s)
    }
    expect(gameReducer(s,{type:'OPEN',productId:product.id,packs:2,cards:[...Array(10).fill(sr),...Array(10).fill(common)],treasurePacks:[1],id:'fake-treasure'})).toBe(s)
  })
})
