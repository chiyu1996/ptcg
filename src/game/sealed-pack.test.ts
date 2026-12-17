import { describe, expect, it } from 'vitest'
import { drawSealedPack as draw } from './pull-rates'
import type { Card } from './types'

const card=(rarity:string,id=rarity):Card=>({id,rarity,localId:'001',name:'测试卡',image:'/images/eevee.webp',setId:'TEST',setName:'TEST',language:'ja',source:'test'})
describe('sealed packs with a separate rare slot',()=>{
  it('guarantees one double-rare-or-higher slot even when every roll is the minimum',()=>{
    const common=card('C'),rr=card('RR'),sar=card('SAR')
    expect(draw([common,rr,sar],10,()=>0)).toEqual([...Array(9).fill(common),rr])
  })
  it('uses rarity weights within the rare slot, independent of tier population',()=>{
    const pool=[card('C'),card('RR'),card('AR'),card('SR'),card('SAR'),...Array.from({length:10},(_,i)=>card('UR',`gold-${i}`))]
    const counts:Record<string,number>={}
    for(let i=0;i<1500;i++){
      const c=draw(pool,1,()=>(i+.5)/1500)[0]
      counts[c.rarity!]=(counts[c.rarity!]??0)+1
    }
    expect(counts).toEqual({RR:1000,AR:300,SR:130,SAR:60,UR:10})
  })
  it('falls back to the highest existing tier without inventing missing chase cards',()=>{
    const c=card('C'),r=card('R')
    expect(draw([c,r],5,()=>0)).toEqual([...Array(4).fill(c),r])
    expect(draw([c],5)).toEqual(Array(5).fill(c))
    expect(draw([c,{...card('UR'),image:''}],5)).toEqual(Array(5).fill(c))
    expect(draw([],10)).toEqual([])
    for(const n of [0,-1,1.5,101,NaN])expect(draw([c],n)).toEqual([])
  })
  it('keeps single and five-pack sequences equivalent and consumes one roll per card',()=>{
    const pool=[card('C'),card('RR'),card('SAR')]
    const random=()=>{let seed=7;return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)}
    const a=random(),b=random(),single=Array.from({length:5},()=>draw(pool,10,a)).flat(),batch=Array.from({length:5},()=>draw(pool,10,b)).flat()
    expect(single).toEqual(batch)
    let calls=0
    draw(pool,10,()=>{calls++;return 0})
    expect(calls).toBe(10)
    expect(pool.every(c=>c.rarity&&c.source==='test')).toBe(true)
  })
})
