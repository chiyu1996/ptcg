import { crackedValue, forgeDetectionMultiplier } from './commission-rates'
import { bulk } from '../data/balance/trading.json'
import { marketValue } from './business'
import { printKey } from './collectors'
import { ownerOf } from './owner'
import { gameRandom } from './random'
import { customerDetectionChance } from './customer-psychology'
import { recordBulkSale } from './achievements'
import { shopTier } from './shop-tiers'
import type { GameState, OwnedCard } from './types'

export const bulkRules = bulk
// Round only after adding up the day, so splitting a batch cannot change XP.
function bulkExperience(s:GameState,revenue:number){
  const before=s.dailyBulkSales?.revenue??0
  return Math.floor((before+revenue)/bulk.revenuePerXp)-Math.floor(before/bulk.revenuePerXp)
}

export function bulkQuote(s:GameState,limit:number,cards:OwnedCard[],includeUnchecked:boolean,keepOne=false){
  const budget=bulk.dailyBudgets[shopTier(s).tier-1]
  const available=Math.max(0,budget-(s.dailyBulkSales?.revenue??0))
  const inventory=new Set(s.cards.map(c=>c.uid))
  const candidates=Number.isSafeInteger(limit)&&limit>0&&limit<=1_000_000 ? cards.flatMap(card=>{
    if(!inventory.has(card.uid)||card.fakeSlab||card.grade!==undefined || card.authenticity?.assessment==='counterfeit')return []
    if(!includeUnchecked&&card.authenticity?.assessment!=='genuine')return []
    const market=marketValue({...card,value:crackedValue(card)},s)
    return market<limit?[{card,market,price:Math.max(bulk.minPrice,Math.floor(market*bulk.rate))}]:[]
  }):[]
  const kept=new Map<string,OwnedCard>()
  if(keepOne)for(const {card} of candidates){
    const key=printKey(card),copy=kept.get(key)
    if(!copy||copy.authenticity?.assessment!=='genuine'&&card.authenticity?.assessment==='genuine')kept.set(key,card)
  }
  // Fill the buyer's budget with inexpensive cards first. Overflow stays in the album.
  const offered=keepOne?candidates.filter(r=>kept.get(printKey(r.card))!==r.card):candidates
  offered.sort((a,b)=>a.market-b.market)
  let total=0,marketTotal=0,count=0
  for(const row of offered){
    if(total+row.price>available)break
    total+=row.price
    marketTotal+=row.market
    count++
  }
  return {rows:offered.slice(0,count),total,marketTotal,available,budget,experience:bulkExperience(s,total),deferred:offered.length-count,kept:kept.size}
}

export function sellBulk(s:GameState,limit:number,uids:string[],includeUnchecked:boolean,total:number){
  if(!Array.isArray(uids)||typeof includeUnchecked!=='boolean')return
  const ids=new Set(uids)
  if(!ids.size||ids.size!==uids.length)return
  const quote=bulkQuote(s,limit,s.cards.filter(c=>ids.has(c.uid)),includeUnchecked)
  if(quote.rows.length!==ids.size||quote.total!==total)return
  const caught=new Set<string>()
  let revenue=0,best=0,passed=0
  for(const {card,price} of quote.rows){
    const auth=card.authenticity
    if(auth?.counterfeit&&!auth.certified){
      const chance=customerDetectionChance({id:'bulk',kind:'buy',customer:0,insight:3,scrutiny:0},auth.quality)*forgeDetectionMultiplier(card)
      if(gameRandom(s,'bulk:'+s.day+':'+card.uid)()<chance){caught.add(card.uid);continue}
      passed++
    }
    revenue+=price
    best=Math.max(price,best)
  }
  const cards=s.cards.filter(c=>!ids.has(c.uid)||caught.has(c.uid)).map(c=>caught.has(c.uid)?
    {...c,authenticity:{...c.authenticity!,assessment:'counterfeit' as const}}:c)
  const owner=ownerOf(s)
  const units=ids.size-caught.size
  const next=recordBulkSale({...s,cards,cash:s.cash+revenue,xp:s.xp+bulkExperience(s,revenue),revenue:s.revenue+revenue,
    owner:{...owner,reputation:Math.max(0,owner.reputation-passed*5-caught.size*18)},
    dailyBulkSales:{revenue:(s.dailyBulkSales?.revenue??0)+revenue,units:(s.dailyBulkSales?.units??0)+units}
  },revenue,best,passed,caught.size)
  return {next,revenue,units,caught:caught.size}
}
