import type { GameState, ShopPremises } from './types'

/** The property route is separate from XP, so loading an old shop never raises its rent. */
export const SHOP_TIERS = [
  { tier:1, name:'街角旧铺', area:'晴空镇 · 老街', floor:'街角', level:1, fee:0, reputation:0, revenue:0, rent:300, cabinet:{ columns:42, rows:6 }, guests:0, material:'旧木柜台 · 小窗与暖墙', story:'一张旧木桌，第一声门铃。你的登顶故事从这里开始。' },
  { tier:2, name:'街区卡牌店', area:'晴空镇 · 商店街', floor:'商店街', level:2, fee:6000, reputation:35, revenue:1200, rent:500, cabinet:{ columns:46, rows:6 }, guests:1, material:'樱桃木柜台 · 砖墙与遮阳篷', story:'把小店搬到热闹的街口，让路过的人都记住你的招牌。' },
  { tier:3, name:'商场收藏店', area:'星光商场 · 3F', floor:'商场 3F', level:3, fee:18000, reputation:45, revenue:6000, rent:900, cabinet:{ columns:48, rows:7 }, guests:2, material:'玻璃柜台 · 商场橱窗与瓷砖', story:'明亮的玻璃橱窗里，开始出现让收藏家驻足的好卡。' },
  { tier:4, name:'城市旗舰馆', area:'中央大道 · 旗舰店', floor:'中央大道', level:4, fee:60000, reputation:55, revenue:20000, rent:2400, cabinet:{ columns:52, rows:7 }, guests:3, material:'深色展台 · 聚光灯与展柱', story:'从街坊小店到城市地标。下一站，向那座大厦进发。' },
  { tier:5, name:'豪厦云景店', area:'豪华大厦 · 10F', floor:'10F', level:5, fee:180000, reputation:65, revenue:60000, rent:6000, cabinet:{ columns:54, rows:8 }, guests:4, material:'胡桃木柜台 · 城市全景窗', story:'第一次俯瞰整座城市。楼下的车流，像刚拆开的闪卡。' },
  { tier:6, name:'豪厦天际馆', area:'豪华大厦 · 30F', floor:'30F', level:6, fee:550000, reputation:75, revenue:180000, rent:15000, cabinet:{ columns:60, rows:8 }, guests:5, material:'白石柜台 · 银色展柜与高空长廊', story:'云影掠过窗边，远处就是你曾经开店的那条街。' },
  { tier:7, name:'云端殿堂', area:'豪华大厦 · 顶层 60F', floor:'顶层 60F', level:7, fee:1500000, reputation:85, revenue:500000, rent:36000, cabinet:{ columns:60, rows:9 }, guests:6, material:'鎏金石台 · 云海与顶层穹窗', story:'从街角的一张旧木桌，到城市最高处的卡牌殿堂。这里的风景，属于你。' },
] as const

export const premisesOf = (state:GameState):ShopPremises => state.premises??{tier:1,movedDay:1}
export const shopTier = (state:GameState) => SHOP_TIERS[premisesOf(state).tier-1]
export const weeklyRent = (state:GameState) => shopTier(state).rent

export function validPremises(p:ShopPremises,day:number) {
  return !!p&&Number.isInteger(p.tier)&&p.tier>=1&&p.tier<=SHOP_TIERS.length&&Number.isSafeInteger(p.movedDay)&&p.movedDay>=1&&p.movedDay<=day&&
    (p.tier===7?Number.isSafeInteger(p.completedDay)&&p.completedDay===p.movedDay:p.completedDay===undefined)
}
