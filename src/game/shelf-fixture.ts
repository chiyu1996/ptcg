import { syncFinance } from './finance'
import { createGame } from './engine'
import { ownPackCard } from './valuation'
import type { GameState } from './types'

/** Explicit single-card inventory for tests. Production shops start with no listings. */
export function withSingles(count=1):GameState {
  const s=createGame()
  s.listings=Array.from({length:count},(_,i)=>{
    const card=ownPackCard({id:'test-001',language:'ja',setId:'test',setName:'测试',localId:'001',source:'test',image:'/images/eevee.webp',rarity:'AR',name:'测试卡'},'copy-'+i,1)
    return {id:'single-'+i,kind:'card',name:card.name,card,basePrice:card.value,price:24,quantity:1}
  })
  return syncFinance(s)
}
export function legacyWithPacks(){
  const s=createGame(),p=s.stock['pack:ja:SV8a']
  delete p.freePacks
  p.quantity=11
  s.listings=[{id:'starter-pack',kind:'product',productId:p.id,name:p.name,quantity:4,price:p.basePrice,basePrice:p.basePrice,unitCost:0}]
  return s
}
