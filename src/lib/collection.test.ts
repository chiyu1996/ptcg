import { describe, expect, it } from 'vitest'
import { createGame, ownCard } from '../game/engine'
import type { OwnedCard } from '../game/types'
import { DEFAULT_COLLECTION_FILTERS, selectCollection } from './collection'

const raw = { id: 'SV8a-223', localId: '223', name: 'イーブイex', setId: 'SV8a', setName: '太晶慶典', language: 'ja' as const, image: '/images/eevee.webp', source: 'TCGdex', rarity: 'SAR' }
function fixture() {
  const cards: OwnedCard[] = [
    { ...ownCard(raw, 'first', 1), value: 100, authenticity: { counterfeit: false, quality: 1, assessment: 'genuine' } },
    { ...ownCard({ ...raw, language: 'zh-tw', setId: 'SV8', rarity: 'Common', name: '皮卡丘' }, 'second', 2), value: 900, grade: 8.5, gradingAgency: 'BGS', authenticity: { counterfeit: false, quality: 3, assessment: 'unverified' } },
    { ...ownCard({ ...raw, rarity: undefined }, 'third', 2), value: 1000, authenticity: { counterfeit: true, quality: 1, assessment: 'counterfeit' }, restoration: [{ id: 'r', day: 1, fee: 120, outcome: 'unchanged', beforeGrade: 9, afterGrade: 9 }] },
  ]
  return { ...createGame(), cards }
}
describe('collection filters and sorting', () => {
  it('uses most recent day and inventory order without mutating saved cards', () => {
    const s = fixture(), before = [...s.cards]
    expect(selectCollection(s, DEFAULT_COLLECTION_FILTERS).map(c => c.uid)).toEqual(['third', 'second', 'first'])
    expect(s.cards).toEqual(before)
    expect(selectCollection(s, { ...DEFAULT_COLLECTION_FILTERS, sort: 'oldest' }).map(c => c.uid)).toEqual(['first', 'second', 'third'])
  })
  it('combines language, series, rarity, grading and known authenticity', () => {
    const s = fixture()
    expect(selectCollection(s, { ...DEFAULT_COLLECTION_FILTERS, language: 'ja', series: 'ja:SV8a', rarity: 'SAR', grading: 'ungraded', authenticity: 'genuine' }).map(c => c.uid)).toEqual(['first'])
    expect(selectCollection(s, { ...DEFAULT_COLLECTION_FILTERS, language: 'zh-tw', rarity: 'SAR' })).toEqual([])
    expect(selectCollection(s, DEFAULT_COLLECTION_FILTERS, true).map(c => c.uid)).toEqual(['second'])
  })
  it('never leaks hidden counterfeit flags through the authenticity filter', () => {
    const s = fixture()
    delete s.cards[1].grade
    delete s.cards[1].gradingAgency
    s.cards[1].authenticity!.counterfeit = true
    expect(selectCollection(s, { ...DEFAULT_COLLECTION_FILTERS, authenticity: 'counterfeit' }).map(c => c.uid)).toEqual(['third'])
    expect(selectCollection(s, { ...DEFAULT_COLLECTION_FILTERS, authenticity: 'unverified' }).map(c => c.uid)).toEqual(['second'])
    s.cards[1].authenticity!.assessment = 'uncertain'
    expect(selectCollection(s, { ...DEFAULT_COLLECTION_FILTERS, authenticity: 'uncertain' }).map(c => c.uid)).toEqual(['second'])
  })
  it('supports missing rarity, restored cards, and simplified Chinese search', () => {
    const s = fixture()
    expect(selectCollection(s, { ...DEFAULT_COLLECTION_FILTERS, rarity: '__unknown__', restoration: 'restored', query: '太晶庆典' }).map(c => c.uid)).toEqual(['third'])
    expect(selectCollection(s, { ...DEFAULT_COLLECTION_FILTERS, query: '伊布' }).map(c => c.uid)).toEqual(['third', 'first'])
    expect(selectCollection(s, { ...DEFAULT_COLLECTION_FILTERS, query: ' 皮卡丘 ' }).map(c => c.uid)).toEqual(['second'])
  })
  it('sorts by actual market prices, including identified fake value and events', () => {
    const s = fixture()
    expect(selectCollection(s, { ...DEFAULT_COLLECTION_FILTERS, sort: 'price-desc' }).map(c => c.uid)).toEqual(['second', 'first', 'third'])
    s.business = { day: 1, events: [{ id: 'e', title: '涨价', description: '', target: { kind: 'set', key: 'SV8a', label: '' }, multiplier: 2, startDay: 1, endDay: 2 }], offers: [], auction: {} as never }
    expect(selectCollection(s, { ...DEFAULT_COLLECTION_FILTERS, sort: 'price-asc' }).map(c => c.uid)).toEqual(['third', 'first', 'second'])
  })
  it('sorts by fixed visible condition or certified grade and by name', () => {
    const s = fixture()
    s.cards[0].condition = { version: 1, defects: [] }
    s.cards[2].condition = { version: 1, defects: [{ id: 'dent', kind: 'dent', face: 'back', severity: 3, x: 50, y: 50, size: 4, angle: 0 }] }
    expect(selectCollection(s, { ...DEFAULT_COLLECTION_FILTERS, sort: 'condition-desc' }).map(c => c.uid)).toEqual(['first', 'second', 'third'])
    expect(selectCollection(s, { ...DEFAULT_COLLECTION_FILTERS, sort: 'condition-asc' }).map(c => c.uid)).toEqual(['third', 'second', 'first'])
    s.cards = s.cards.map((c, i) => ({ ...c, language: 'zh-tw', name: ['卡10', '卡2', '卡1'][i] }))
    expect(selectCollection(s, { ...DEFAULT_COLLECTION_FILTERS, sort: 'name' }).map(c => c.name)).toEqual(['卡1', '卡2', '卡10'])
  })
})
