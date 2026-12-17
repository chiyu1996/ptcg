import { describe, expect, it } from 'vitest'
import { trainerAppearance } from './trainer-appearance'

describe('trainer appearance', () => {
  it('keeps a visitor recognizable after reload and unrelated random activity', () => {
    const savedVisitor = { id: 'guest-offer-12-1', stage: 'arriving' }
    const first = trainerAppearance(savedVisitor.id)
    for (let i = 0; i < 20; i++) Math.random()
    const reloaded = JSON.parse(JSON.stringify({ ...savedVisitor, stage: 'negotiating' }))
    expect(trainerAppearance(reloaded.id)).toEqual(first)
  })

  it('gives different visits varied silhouettes and colors, including returning personas', () => {
    const visitors = Array.from({ length: 180 }, (_, i) => trainerAppearance(`guest-${1 + Math.floor(i / 6)}-${i % 6}`))
    expect(new Set(visitors.map(v => v.style)).size).toBe(8)
    expect(new Set(visitors.map(v => v.skin)).size).toBeGreaterThanOrEqual(4)
    expect(new Set(visitors.map(v => v.coat)).size).toBeGreaterThanOrEqual(6)
    expect(new Set(visitors.map(v => JSON.stringify(v))).size).toBeGreaterThan(170)
    expect(trainerAppearance('guest-1-0')).not.toEqual(trainerAppearance('guest-2-0'))
  })
})
