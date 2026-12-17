import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createGame, gameReducer } from './engine'
import { packProduct, STARTER_SET } from './catalog'
import { canBuyPack, canOpenPack, CURATED_PACKS } from './pack-catalog'
import { ownCard } from './valuation'
import { readSave, SAVE_KEY, validateSave } from './storage'
import type { Card, SetResponse } from './types'

const tw = packProduct({ ...STARTER_SET, language: 'zh-tw' })
const card: Card = { id:'old-tw-001', localId:'001', number:'001/187', name:'旧收藏', language:'zh-tw', setId:'SV8a', setName:'太晶庆典 ex', image:'/images/eevee.webp', source:'saved catalog' }

describe('Japanese-only active card pools with legacy asset compatibility', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('starts with fifteen unlisted Japanese packs, with seven Japanese routes', () => {
    const s = createGame()
    expect(Object.keys(s.stock)).toEqual(['pack:ja:SV8a'])
    expect(s.stock['pack:ja:SV8a'].quantity).toBe(40)
    expect(s.listings).toHaveLength(0)
    expect(s.stock['pack:ja:SV8a'].unitCost).toBe(0)
    expect(CURATED_PACKS).toHaveLength(7)
    for (const pack of CURATED_PACKS) {
      expect(pack.languages).toEqual(['ja'])
      const data = JSON.parse(readFileSync(new URL(`../../public/data/ja-${pack.id}.json`, import.meta.url), 'utf8')) as SetResponse
      expect(data.set).toMatchObject({ id:pack.id, language:'ja' })
      expect(data.cards.length).toBeGreaterThan(0)
      expect(data.cards.every(c => c.language === 'ja' && c.setId === pack.id && c.image && c.source)).toBe(true)
    }
  })
  it('blocks Chinese replenishment and opening even with fully unlocked routes and legacy exceptions', () => {
    const s = { ...createGame(), packProgression:{ unlocked:7, legacyStock:[tw.id] }, stock:{ [tw.id]:{ ...tw, quantity:3 } } }
    expect(canBuyPack(s, tw)).toBe(false)
    expect(canOpenPack(s, tw)).toBe(false)
    expect(gameReducer(s, { type:'BUY', product:tw, quantity:1, id:'buy-tw' })).toBe(s)
    expect(gameReducer(s, { type:'OPEN', productId:tw.id, packs:1, cards:Array(10).fill(card), id:'open-tw' })).toBe(s)
    const listed = gameReducer(s, { type:'LIST_PRODUCT', productId:tw.id, quantity:2, price:24, id:'list-tw' })
    expect(listed).toBe(s)
  })
  it('preserves old Chinese cards, grades, stock, listings, money and licenses on reload', () => {
    const old = createGame()
    old.cards = [ownCard(card, 'old-card', 1), { ...ownCard(card, 'old-slab', 1), grade:10, gradingAgency:'PSA' }]
    old.stock[tw.id] = { ...tw, quantity:3 }
    old.packProgression = { unlocked:5, legacyStock:[tw.id] }
    old.listings.push({ id:'old-tw-shelf', kind:'product', productId:tw.id, name:tw.name, quantity:2, price:37, basePrice:tw.basePrice })
    expect(validateSave(old)).toBe(true)
    const store = new Map([[SAVE_KEY, JSON.stringify(old)]])
    vi.stubGlobal('localStorage', { getItem:(k:string) => store.get(k), setItem:(k:string,v:string) => store.set(k,v) })
    const s = readSave().state
    expect(s.cash).toBe(old.cash)
    expect(s.cards).toHaveLength(old.cards.length)
    expect(s.cards).toMatchObject(old.cards)
    expect(s.stock[tw.id].quantity).toBe(5)
    expect(s.listings).toHaveLength(0)
    expect(s.packProgression).toEqual(old.packProgression)
    const listed = gameReducer(s, { type:'LIST_CARD', uid:'old-card', price:10, id:'sell-old-card' })
    expect(listed.listings.at(-1)?.card?.language).toBe('zh-tw')
    expect(validateSave(listed)).toBe(true)
    expect(readSave().state.cards).toEqual(s.cards)
  })
  it('matches Eevee Heroes to Japanese numbered artwork with traceable source metadata', () => {
    const data = JSON.parse(readFileSync(new URL('../../public/data/ja-S6a.json', import.meta.url), 'utf8')) as SetResponse
    expect(data.source).toContain('TCGplayer Japan')
    expect(data.cards.length).toBeGreaterThan(50)
    expect(new Set(data.cards.map(c => c.number)).size).toBe(data.cards.length)
    for (const c of data.cards) {
      expect(c.number).toBe(`${c.localId}/069`)
      expect(c.image).toBe(`https://assets.tcgdex.net/ja/S/S6a/${c.localId}/high.webp`)
    }
  })
})
