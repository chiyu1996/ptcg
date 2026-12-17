import { describe, expect, it } from 'vitest'
import { lensGeometry } from './inspection-lens'

describe('inspection lens framing', () => {
  const size = { width: 310, height: 310 * 1024 / 734 }
  it.each([2, 3, 4])('centers every physical corner in the %sx viewport, with visible space outside the card', zoom => {
    for (const x of [0, 1]) for (const y of [0, 1]) {
      const g = lensGeometry(size, { x, y }, zoom)
      const center = g.diameter / 2 - 2
      expect(g.sampleX).toBe(x)
      expect(g.sampleY).toBe(y)
      expect(g.reticleX).toBeCloseTo(center)
      expect(g.reticleY).toBeCloseTo(center)
      expect(Math.hypot(g.reticleX - center, g.reticleY - center)).toBeLessThan(center - 10)
      expect(Math.min(g.reticleX, g.reticleY, center * 2 - g.reticleX, center * 2 - g.reticleY)).toBeGreaterThan(20)
      expect(g.contentX + x * size.width * zoom).toBeCloseTo(g.reticleX)
      expect(g.contentY + y * size.height * zoom).toBeCloseTo(g.reticleY)
      expect(g.left).toBeGreaterThanOrEqual(0)
      expect(g.top).toBeGreaterThanOrEqual(0)
      expect(g.left + g.diameter).toBeLessThanOrEqual(size.width)
      expect(g.top + g.diameter).toBeLessThanOrEqual(size.height)
    }
  })

  it('tracks continuously through the bottom-left edge without an inset sampling dead zone', () => {
    for (const width of [246, 310]) for (const zoom of [2, 3, 4]) {
      const size = { width, height: width * 1024 / 734 }
      for (const distance of [0, .001, .01, .025, .05, .1]) {
        const point = { x: distance, y: 1 - distance }
        const g = lensGeometry(size, point, zoom)
        const center = g.diameter / 2 - 2
        expect(g.sampleX).toBeCloseTo(point.x)
        expect(g.sampleY).toBeCloseTo(point.y)
        expect(g.contentX + point.x * size.width * zoom).toBeCloseTo(center)
        expect(g.contentY + point.y * size.height * zoom).toBeCloseTo(center)
      }
    }
  })

  it('centers an interior target without changing the sampled point', () => {
    const g = lensGeometry(size, { x: .7, y: .4 }, 3)
    expect(g.sampleX).toBeCloseTo(.7)
    expect(g.sampleY).toBeCloseTo(.4)
    expect(g.reticleX).toBe(g.diameter / 2 - 2)
    expect(g.reticleY).toBe(g.diameter / 2 - 2)
  })

  it('clamps dragging outside the card and fits the smaller mobile lens', () => {
    const g = lensGeometry({ width: 246, height: 343 }, { x: -1, y: 2 }, 4)
    expect(g.diameter).toBe(124)
    expect(g.targetX).toBe(0)
    expect(g.targetY).toBe(1)
    expect(g.left).toBe(0)
    expect(g.top + g.diameter).toBe(343)
    expect(g.reticleX).toBeGreaterThan(20)
    expect(g.reticleY).toBeLessThan(g.diameter - 20)
  })
})
