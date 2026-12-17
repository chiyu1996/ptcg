import { describe, expect, it } from 'vitest'
import { dragOpeningProgress, openingPose, sealRelease } from './pack-opening'

describe('3D pack opening interaction', () => {
  it('tears left to right without rewinding or completing from a simple tap', () => {
    expect(dragOpeningProgress(.1, 100, 100, 400)).toBe(.1)
    expect(dragOpeningProgress(.2, 100, 40, 400)).toBe(.2)
    expect(dragOpeningProgress(0, 0, 300, 400)).toBe(.58)
    expect(dragOpeningProgress(.1, 0, 50, 400)).toBeGreaterThan(.1)
    expect(dragOpeningProgress(0, 0, 100, 0)).toBe(0)
  })
  it('keeps cards concealed until the seal has been torn and the mouth opens', () => {
    expect(openingPose(0)).toEqual({ tear: 0, mouth: 0, lift: 0, strip: 0 })
    expect(openingPose(.3).tear).toBeGreaterThan(.4)
    expect(openingPose(.3).mouth).toBe(0)
    expect(openingPose(.3).lift).toBe(0)
    expect(openingPose(.58).tear).toBe(1)
    expect(openingPose(.72).mouth).toBe(1)
    expect(openingPose(.72).lift).toBe(0)
    expect(openingPose(1)).toEqual({ tear: 1, mouth: 1, lift: 1, strip: 1 })
  })
  it('releases the left side while the right side of the strip stays attached', () => {
    expect(sealRelease(0, 0)).toBe(0)
    expect(sealRelease(1, 1)).toBe(1)
    expect(sealRelease(.1, .5)).toBe(1)
    expect(sealRelease(.9, .5)).toBe(0)
    expect(sealRelease(.5, .5)).toBeCloseTo(.5)
  })
  it('keeps the deformation bounded and continuous throughout the animation', () => {
    for (let i = 0; i <= 100; i++) {
      const current = openingPose(i / 100), previous = openingPose((i - 1) / 100)
      for (const key of ['tear', 'mouth', 'lift', 'strip'] as const) {
        expect(current[key]).toBeGreaterThanOrEqual(0)
        expect(current[key]).toBeLessThanOrEqual(1)
        expect(current[key]).toBeGreaterThanOrEqual(previous[key])
        expect(current[key] - previous[key]).toBeLessThan(.12)
      }
    }
    expect(openingPose(-10)).toEqual(openingPose(0))
    expect(openingPose(10)).toEqual(openingPose(1))
  })
})
