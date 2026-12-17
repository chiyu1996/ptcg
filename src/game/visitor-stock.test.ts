import { describe, expect, it } from 'vitest'
import { createGame, gameReducer } from './engine'
import { cardValue } from './valuation'
import type { Card } from './types'

const card=(id:string,rarity:string):Card=>({id,localId:id,name:'フシギダネ',rarity,image:'/images/eevee.webp',setId:'test',setName:'来货分布测试',language:'ja',source:'TCGdex'})
const common=Array.from({length:200},(_,i)=>card(`common-${i}`,'C'))
const pool=[...common,card('double','RR'),card('art','AR'),card('super','SR'),card('special','SAR')]
const prepare=(seed:string,cards=pool,day=1)=>gameReducer({...createGame(),randomSeed:seed,day},{type:'PREPARE_BUSINESS',pool:cards,rolls:[],id:'visit-stock'})

describe('seller stock is balanced by value rather than catalog card counts',()=>{
 it('brings a valuable first card in each batch and avoids mostly one-yuan offers',()=>{
  const offers=Array.from({length:80},(_,i)=>prepare(`seller-save-${i}`).business!.offers.filter(o=>o.kind==='sell'))
  for(const batch of offers){
   const groups=new Set<string>()
   for(const o of batch){
    if(!groups.has(o.visitId!)){expect(cardValue(o.card)).toBeGreaterThanOrEqual(25);groups.add(o.visitId!)}
   }
  }
  const singles=offers.flat(),cheap=singles.filter(o=>cardValue(o.card)<8)
  expect(cheap.length/singles.length).toBeLessThan(.25)
  expect(singles.some(o=>cardValue(o.card)>=250)).toBe(true)
 })
 it('reproduces arrivals with the same seed and reordered catalog, and handles an ordinary-only catalog',()=>{
  const first=prepare('fixed-stock-seed').business!
  expect(prepare('fixed-stock-seed',[...pool].reverse()).business).toEqual(first)
  expect(prepare('another-stock-seed').business).not.toEqual(first)
  const ordinary=prepare('ordinary-only',common).business!.offers.filter(o=>o.kind==='sell')
  expect(ordinary.length).toBeGreaterThan(0)
  expect(ordinary.every(o=>o.card.rarity==='C'&&o.card.value===cardValue(o.card))).toBe(true)
 })
})
