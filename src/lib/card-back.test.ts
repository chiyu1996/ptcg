import { describe, expect, it } from 'vitest'
import { cardBackFor } from './card-back'

describe('authentic card back references', () => {
  it('keeps modern Japanese and traditional Chinese backs distinct', () => {
    expect(cardBackFor({language:'ja',setId:'SV8a'}).image).toBe('/images/card-back-japanese.jpg')
    expect(cardBackFor({language:'ja',setId:'M6'}).image).toBe('/images/card-back-japanese.jpg')
    expect(cardBackFor({language:'zh-tw',setId:'SV8a'}).image).toBe('/images/card-back-international.jpg')
  })
  it('does not assign the modern Japanese back to unverified vintage or promo cards', () => {
    expect(cardBackFor({language:'ja',setId:'ExpansionPack'}).image).toBeUndefined()
    expect(cardBackFor({language:'ja',setId:'unverified-promo'}).image).toBeUndefined()
    expect(cardBackFor({language:'ja',setId:'ExpansionPack'}).note).toContain('示意')
  })
})
