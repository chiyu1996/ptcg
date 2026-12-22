import { locations } from '../data/story/journey.json'
import type { GameState, ShopPremises } from './types'

/** Signing the next lease raises the shop level after its relocation fee is paid. */
export const SHOP_TIERS = [
  { tier:1, ...locations[1], level:1, fee:0, reputation:0, revenue:0, rent:300, cabinet:{ columns:42, rows:6 }, guests:0 },
  { tier:2, ...locations[2], level:2, fee:6000, reputation:35, revenue:1200, rent:500, cabinet:{ columns:46, rows:6 }, guests:1 },
  { tier:3, ...locations[3], level:3, fee:18000, reputation:45, revenue:6000, rent:900, cabinet:{ columns:48, rows:7 }, guests:2 },
  { tier:4, ...locations[4], level:4, fee:60000, reputation:55, revenue:20000, rent:2400, cabinet:{ columns:52, rows:7 }, guests:3 },
  { tier:5, ...locations[5], level:5, fee:180000, reputation:65, revenue:60000, rent:6000, cabinet:{ columns:54, rows:8 }, guests:4 },
  { tier:6, ...locations[6], level:6, fee:550000, reputation:75, revenue:180000, rent:15000, cabinet:{ columns:60, rows:8 }, guests:5 },
  { tier:7, ...locations[7], level:7, fee:1500000, reputation:85, revenue:500000, rent:36000, cabinet:{ columns:60, rows:9 }, guests:6 },
] as const

export const premisesOf = (state:GameState):ShopPremises => state.premises??{tier:1,movedDay:1}
export const shopTier = (state:GameState) => SHOP_TIERS[premisesOf(state).tier-1]
export const weeklyRent = (state:GameState) => shopTier(state).rent

export function validPremises(p:ShopPremises,day:number) {
  return !!p&&Number.isInteger(p.tier)&&p.tier>=1&&p.tier<=SHOP_TIERS.length&&Number.isSafeInteger(p.movedDay)&&p.movedDay>=1&&p.movedDay<=day&&
    (p.tier===7?Number.isSafeInteger(p.completedDay)&&p.completedDay===p.movedDay:p.completedDay===undefined)
}
