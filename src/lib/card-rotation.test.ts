import { describe, expect, it } from 'vitest'
import { dragCardRotation, visibleCardFace, presetCardRotation } from './card-rotation'

describe('3D card inspection orientation', () => {
  it('rotates continuously through a full revolution and exposes both faces', () => {
    const start={x:0,y:0}
    expect(visibleCardFace(dragCardRotation(start,300,0))).toBe('back')
    expect(visibleCardFace(dragCardRotation(start,600,0))).toBe('front')
  })
  it('limits vertical tilt so drag never inverts front and back unexpectedly', () => {
    expect(dragCardRotation({x:0,y:0},0,1000).x).toBe(-70)
    expect(dragCardRotation({x:0,y:0},0,-1000).x).toBe(70)
  })
  it('handles negative rotations and deterministic face presets', () => {
    expect(visibleCardFace({x:10,y:-180})).toBe('back')
    expect(visibleCardFace({x:0,y:720})).toBe('front')
    expect(presetCardRotation('back')).toEqual({x:-8,y:180})
    expect(presetCardRotation('front')).toEqual({x:-8,y:0})
  })
})
