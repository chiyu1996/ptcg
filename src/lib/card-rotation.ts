import type { CardFace } from '../game/types'

export interface CardRotation { x: number; y: number }
export const presetCardRotation = (face: CardFace): CardRotation => ({ x: -8, y: face === 'front' ? 0 : 180 })
export function dragCardRotation(start: CardRotation, dx: number, dy: number): CardRotation {
  return { x: Math.max(-70, Math.min(70, start.x - dy * .4)), y: start.y + dx * .6 }
}
export function visibleCardFace(rotation: CardRotation): CardFace {
  return Math.cos(rotation.y * Math.PI / 180) >= 0 ? 'front' : 'back'
}
