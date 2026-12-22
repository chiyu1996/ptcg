import type { GameState } from './types'

// Only imported version 1 saves can contain these retired contracts.
type Contract={principal:number;due:number}
type Banking={
  investment?:Contract
  loan?:Contract&{remaining:number}
  lastReturn?:{day:number;profit:number}
}
const amounts=[1000,3000,5000]
type LegacyState=GameState & {bank?:Banking}
export function validLegacyBank(s:LegacyState){
  if(s.bank===undefined)return true
  if(!s.bank||typeof s.bank!=='object'||Array.isArray(s.bank))return false
  const {investment:i,loan:l,lastReturn:r}=s.bank
  const valid=(c:Contract)=>!!c&&amounts.includes(c.principal)&&Number.isSafeInteger(c.due)&&c.due>0
  return (i===undefined||valid(i)&&i.due>s.day&&i.due<=s.day+3)
    &&(l===undefined||valid(l)&&l.due<=s.day+7&&Number.isSafeInteger(l.remaining)&&l.remaining>0&&l.remaining<=l.principal*1.05)
    &&(r===undefined||!!r&&Number.isSafeInteger(r.day)&&r.day<=s.day&&r.day>=1&&Number.isSafeInteger(r.profit)&&Math.abs(r.profit)<=1000)
}

export function retireBank({bank,...shop}:LegacyState) {
  if (shop.resident?.visits.some(v=>v.kind==='finance')) {
    shop.resident={...shop.resident,visits:shop.resident.visits.filter(v=>v.kind!=='finance')}
  }
  // Refund reserved principal once. A retired contract cannot cause a forced loss on load.
  shop.cash+=bank?.investment?.principal??0
  return {shop, retired:!!(bank?.investment||bank?.loan)}
}
