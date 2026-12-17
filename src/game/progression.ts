import type { GameState } from './types'
import { shopTier } from './shop-tiers'

export const LEVEL_THRESHOLDS = [0, 1000, 3000, 7000, 15000, 30000, 60000]
export const LEVEL_NAMES = ['街角小店', '人气卡店', '收藏家据点', '城市旗舰店', '训练家圣地', '传奇卡牌店', '殿堂收藏馆']
export const levelOf = (xp: number) => LEVEL_THRESHOLDS.filter(t => xp >= t).length
export const shelfCapacity = (state: GameState) => {
  const {columns,rows}=shopTier(state).cabinet
  return columns*rows
}
export const gradingUnlocked = (state: GameState) => levelOf(state.xp) >= 3 && state.revenue >= 3000
