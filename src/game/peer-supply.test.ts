import { describe, expect, it } from 'vitest'
import { createGame, gameReducer } from './engine'
import { canBuyPack, canOpenPack, curatedPack } from './pack-catalog'
import { createPeerOffer, peerReducer, peerTotal, receiveBoxes, validPeer, type PeerOffer } from './peer-supply'
import type { Card, GameState } from './types'
import starter from '../../public/data/ja-SV8a.json'
import eevee from '../../public/data/ja-S6a.json'

const offer:PeerOffer={
  id:'peer-2',day:2,name:'阿桃',reason:'准备搬店清货。',partial:false,
  lots:[{setId:'SV8a',boxes:2,discount:58,price:209},{setId:'S6a',boxes:1,discount:61,price:976}],
}
function shop():GameState {
  return {...createGame(),day:2,businessOpenedDay:2,randomSeed:'peer-test',
    supply:{introduced:true,ordered:1,orders:[{setId:'SV8a',boxes:1,total:360}],peer:offer}}
}
const single={type:'BUY_PEER',id:'single',offerId:offer.id,setId:'SV8a',boxes:1} as const
const all={type:'BUY_PEER',id:'batch',offerId:offer.id,all:true} as const
const starterId='pack:ja:SV8a',oldId='pack:ja:S6a'

describe('peer stock and procurement',()=>{
  it('generates a stable visit on some days after the first, with both ordinary and older boxes',()=>{
    const s=shop()
    expect(createPeerOffer({...s,day:1})).toBeUndefined()
    const reasons=new Set<string>()
    let visits=0
    for(let day=2;day<=200;day++){
      const state={...s,day}
      const visit=createPeerOffer(state)
      expect(createPeerOffer({...state,cash:0})).toEqual(visit)
      if(!visit)continue
      visits++
      reasons.add(visit.reason)
      expect(validPeer(visit,day)).toBe(true)
      expect(visit.lots.some(l=>['S6a','SM11b','SM12a'].includes(l.setId))).toBe(true)
      expect(visit.lots.some(l=>['SV8a','S12a','S8b','SV2a'].includes(l.setId))).toBe(true)
      for(const lot of visit.lots){
        expect(lot.price).toBe(Math.round(curatedPack(lot.setId)!.cost*20*lot.discount/100))
      }
    }
    expect(visits).toBeGreaterThan(0)
    expect(visits).toBeLessThan(199)
    expect(reasons.size).toBeGreaterThan(3)
  })

  it('delivers instantly, preserves free packs and pending orders, and never discounts the remainder again',()=>{
    const before=shop(),after=peerReducer(before,single)!
    expect(after.cash).toBe(before.cash-209)
    expect(after.stock[starterId]).toMatchObject({freePacks:40,quantity:60,unitCost:209/20})
    expect(after.supply).toMatchObject({introduced:true,ordered:1,orders:before.supply!.orders,peer:{partial:true}})
    expect(after.supply!.peer!.lots[0].boxes).toBe(1)
    expect(peerTotal(after.supply!.peer!)).toBe(209+976)
    expect(peerReducer(after,single)).toBe(after)
    expect(peerReducer(after,all)).toBe(after)
    const bought=peerReducer(after,{...single,id:'two'})!
    expect(bought.supply!.peer!.lots.map(l=>l.setId)).toEqual(['S6a'])
    expect(validPeer(bought.supply!.peer!,2)).toBe(true)
    const last=peerReducer(bought,{...single,id:'three',setId:'S6a'})!
    expect(last.supply!.peer).toBeUndefined()
    expect(last.cash).toBe(before.cash-2*209-976)
    expect(last.finance!.days.at(-1)?.expenses).toBe(2*209+976)
  })

  it('charges the rounded bundle total exactly once, allocates every yuan and only grants opening permission',()=>{
    const before=shop(),after=peerReducer(before,all)!
    const total=Math.round((2*209+976)*.8)
    expect(peerTotal(offer)).toBe(total)
    expect(after).toMatchObject({cash:before.cash-total,xp:0,revenue:0,packProgression:{unlocked:1}})
    expect(after.ledger[0]).toMatchObject({kind:'purchase',amount:-total,day:2})
    expect(after.finance!.days.at(-1)?.expenses).toBe(total)
    expect(after.stock[starterId].unitCost!*40+after.stock[oldId].unitCost!*20).toBeCloseTo(total)
    expect(after.supply!.peer).toBeUndefined()
    expect(peerReducer(after,{...all,id:'retry'})).toBe(after)
    expect(canOpenPack(after,after.stock[oldId])).toBe(true)
    expect(canBuyPack(after,after.stock[oldId])).toBe(false)
    const opened=gameReducer(after,{type:'OPEN',id:'old-box',productId:oldId,packs:20,pool:eevee.cards as Card[],cards:[]})
    expect(opened.cards).toHaveLength(200)
    expect(opened.cards.reduce((sum,c)=>sum+c.costBasis!,0)).toBeCloseTo(after.stock[oldId].unitCost!*20)
    expect(opened.stock[oldId].quantity).toBe(0)
    const gift=gameReducer(opened,{type:'OPEN',id:'gift',productId:starterId,packs:20,pool:starter.cards as Card[],cards:[]})
    expect(gift.cards.slice(200)).toHaveLength(200)
    expect(gift.cards.slice(200).every(c=>c.costBasis===0)).toBe(true)
  })

  it('merges prepaid deliveries by paid package count without recording a second payment',()=>{
    const s=shop()
    const first=receiveBoxes(s,'SV8a',2,720)
    const next=receiveBoxes(first,'SV8a',1,216)
    expect(next.cash).toBe(s.cash)
    expect(next.ledger).toBe(s.ledger)
    expect(next.supply).toBe(s.supply)
    expect(next.stock[starterId]).toMatchObject({quantity:100,freePacks:40,unitCost:936/60})
    expect(receiveBoxes(next,'unknown',1,100)).toBe(next)
    expect(receiveBoxes(next,'SV8a',0,100)).toBe(next)
    const legacy={...s,stock:{[starterId]:{...s.stock[starterId],quantity:60,unitCost:undefined}}}
    expect(receiveBoxes(legacy,'SV8a',1,360).stock[starterId].unitCost).toBeUndefined()
  })

  it('refuses stale visits, invalid quantities, insufficient cash, spoiled saves and expired offers',()=>{
    const s=shop()
    for(const boxes of [0,-1,1.5,3,NaN,Infinity])expect(peerReducer(s,{...single,boxes})).toBe(s)
    for(const other of [{...s,cash:0},{...s,businessClosedDay:2},{...s,businessOpenedDay:1},{...s,day:3,businessOpenedDay:3}]){
      expect(peerReducer(other,all)).toBe(other)
    }
    expect(peerReducer(s,{...single,setId:'S8b'})).toBe(s)
    expect(peerReducer(s,{...single,offerId:'old'})).toBe(s)
    expect(validPeer(offer,3)).toBe(false)
    const [first,last]=offer.lots
    for(const lots of [[first],[first,first],[first,{...last,price:1}],[first,{...last,discount:1}],[first,{...last,boxes:7}]]){
      expect(validPeer({...offer,lots},2)).toBe(false)
    }
    const declined=peerReducer(s,{type:'DECLINE_PEER',offerId:offer.id,id:'decline'})!
    expect(declined.supply!.peer).toBeUndefined()
    expect(declined.stock).toBe(s.stock)
    expect(declined.cash).toBe(s.cash)
    expect(peerReducer(declined,single)).toBe(declined)
  })
})
