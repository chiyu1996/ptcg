import { describe, expect, it } from 'vitest'
import type { OwnedCard } from '../game/types'
import { dealSchedule, pendingReveals, revealPacks } from './pack-reveal'

function pulls(...codes:string[]):OwnedCard[] {
  return codes.map((rarity,i)=>({
    uid:'copy-'+i,id:'print-'+rarity,rarity,localId:'01',language:'ja',name:'测试卡',
    setId:'test',setName:'测试系列',image:'/card.jpg',source:'test',value:1,acquiredDay:1,
  }))
}

describe('pack reveal',()=>{
  it('reserves special and gold cards for the player, including their alternate labels',()=>{
    const [pack]=revealPacks(pulls('C','R','RR','AR','SR','CSR','SAR','HR','UR','MUR'),1)
    expect(pack.filter(item=>item.manual).map(item=>item.card.rarity)).toEqual(['SAR','HR','UR','MUR'])
  })

  it('keeps duplicate rare pulls distinct when a partial opening switches to all packs',()=>{
    const cards=pulls('SAR','SAR','R','C','UR','AR')
    const packs=revealPacks(cards,3)
    const seen=new Set<string>()
    expect(pendingReveals(packs,seen)).toEqual([0,0,2])
    seen.add(cards[1].uid)
    expect(pendingReveals(packs,seen)).toEqual([0,2])
    seen.add(cards[0].uid)
    expect(pendingReveals(packs,seen)).toEqual([2])
    seen.add(cards[4].uid)
    expect(pendingReveals(packs,seen)).toEqual([])
    expect(packs.flat().map(item=>item.card)).toEqual(cards)
  })

  it('allows time to deal the cards, then slows the rhythm for hits without stopping other slots',()=>{
    const [pack]=revealPacks(pulls('R','SAR','C','RR'),1)
    const [a,b,c,d]=dealSchedule(pack,false)
    expect(a).toBeGreaterThanOrEqual(520+92*3)
    expect(b-a).toBeGreaterThan(155)
    expect(c-b).toBeGreaterThan(b-a)
    expect(d-c).toBe(b-a)
    expect(dealSchedule(pack,true)[2]).toBeLessThan(c)
  })
})
