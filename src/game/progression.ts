import type { GameState } from './types'
import { SHOP_TIERS, shopTier } from './shop-tiers'

/** Retained for validating and migrating old saves. New shops upgrade with cash only. */
export const LEVEL_THRESHOLDS = [0, 1000, 3000, 7000, 15000, 30000, 60000]
export const LEVEL_NAMES = SHOP_TIERS.map(shop => shop.name)
export const levelOf = (state: GameState) => shopTier(state).level

// Keep previously earned tools, without raising rent, visitor volume or the shop level.
export const unlockLevel = (state: GameState) => Math.max(levelOf(state), state.legacyUnlockLevel ?? 1)
export const shelfCapacity = (state: GameState) => {
  const {columns,rows}=shopTier(state).cabinet
  return columns*rows
}
export const GRADING_JOB_LIMIT = 8
export const gradingUnlocked = (state: GameState) => unlockLevel(state) >= 3 && state.revenue >= 3000
