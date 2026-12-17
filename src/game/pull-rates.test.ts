import { describe, expect, it } from 'vitest'
import { drawPack } from './engine'
import { classifyPullCard, packPullRates } from './pull-rates'
import { readFileSync } from 'node:fs'
import type { Card } from './types'

const sample = (rarity: string | undefined, id = rarity ?? 'unknown', fields: Partial<Card> = {}): Card => ({
  id, rarity, localId: '001', name: '测试卡', image: '/images/eevee.webp',
  setId: 'TEST', setName: '测试系列', language: 'ja', source: 'test', ...fields,
})

describe('rarity-weighted pack draws', () => {
  it('assigns probability to a rarity tier independently of its number of cards', () => {
    // Reverting to uniform card sampling would flood packs with the ten UR entries.
    const pool = [
      ...Array.from({ length: 3 }, (_, i) => sample('C', `common-${i}`)),
      sample('R'), sample('RR'), sample('AR'), sample('SR'), sample('SAR'),
      ...Array.from({ length: 10 }, (_, i) => sample('UR', `gold-${i}`)),
    ]
    let step = 0
    const draws = Array.from({ length: 100 }, () => drawPack(pool, 100, () => (step++ + .5) / 10_000)).flat()
    const counts = draws.reduce<Record<string, number>>((total, card) => {
      total[card.rarity!] = (total[card.rarity!] ?? 0) + 1
      return total
    }, {})
    expect(counts).toEqual({ C: 6500, R: 2000, RR: 1000, AR: 300, SR: 130, SAR: 60, UR: 10 })
    expect(draws.every(c => pool.includes(c))).toBe(true)
  })

  it('redistributes missing tiers and samples each entry uniformly within the chosen tier', () => {
    const pool = [sample('C', 'c1'), sample('C', 'c2'), sample('UR', 'ur1'), sample('UR', 'ur2')]
    let step = 0
    const draws = Array.from({ length: 66 }, () => drawPack(pool, 100, () => (step++ + .5) / 6600)).flat()
    const counts = draws.reduce<Record<string, number>>((total, c) => {
      total[c.id] = (total[c.id] ?? 0) + 1
      return total
    }, {})
    expect(counts).toEqual({ c1: 3295, c2: 3295, ur1: 5, ur2: 5 })
  })

  it('uses printed series numbers when rarity is missing, without rewriting source metadata', () => {
    const chase = sample(undefined, 'official-tw-12298', { setId: 'SV8a', localId: '12298', number: '217/187', name: '月亮伊布ex' })
    const ordinary = sample(undefined, 'official-tw-1', { setId: 'SV8a', localId: '001', number: '001/187' })
    expect(drawPack([chase, ordinary], 10, () => .05)).toEqual(Array(10).fill(ordinary))
    expect(drawPack([chase, ordinary], 1, () => .9999)).toEqual([chase])
    expect(chase.rarity).toBeUndefined()
  })

  it('ignores unavailable images and IDs, draws with replacement, and rejects invalid sizes', () => {
    const card = sample('SAR')
    const pool = [sample('UR', 'missing', { image: '' }), sample('UR', ''), card]
    expect(drawPack(pool, 5, () => 0)).toEqual(Array(5).fill(card))
    for (const size of [0, -1, 1.5, 101, NaN, Infinity]) expect(drawPack(pool, size)).toEqual([])
    expect(drawPack([], 10)).toEqual([])
    expect(drawPack([sample('UR', 'missing', { image: '' })], 10)).toEqual([])
  })

  it('keeps finite out-of-range and non-finite random inputs inside the playable pool', () => {
    const pool = [sample('C'), sample('UR')]
    expect(drawPack(pool, 1, () => -1)).toEqual([pool[0]])
    expect(drawPack(pool, 1, () => 1)).toEqual([pool[1]])
    for (const roll of [NaN, Infinity, -Infinity]) expect(drawPack(pool, 1, () => roll)).toEqual([pool[0]])
  })
})

describe('pull tier classification and published odds', () => {
  it.each([
    ['C', 'common'], ['Uncommon', 'common'], ['Rare', 'rare'], ['R', 'rare'],
    ['RRR', 'double'], ['Rare Holo VMAX', 'double'], ['Double Rare', 'double'],
    ['AR', 'art'], ['CHR', 'art'], ['Shiny Rare', 'art'], ['Illustration Rare', 'art'],
    ['SR', 'super'], ['CSR', 'super'], ['Shiny Ultra Rare', 'super'], ['Ultra Rare', 'super'],
    ['SAR', 'special'], ['Special illustration rare', 'special'], ['Rare Rainbow', 'special'],
    ['UR', 'gold'],
  ])('recognizes source rarity %s without confusing its English names', (rarity, tier) => {
    expect(classifyPullCard(sample(rarity))).toMatchObject({ tier, basis: 'rarity' })
  })

  it.each([
    ['SV8a', '188', 'super'], ['SV8a', '217', 'special'], ['SV8a', '233', 'gold'],
    ['S12a', '173', 'art'], ['S12a', '210', 'special'], ['S12a', '245', 'super'], ['S12a', '259', 'gold'],
    ['S8b', '185', 'art'], ['S8b', '213', 'super'], ['S8b', '278', 'gold'],
    ['SV2a', '166', 'art'], ['SV2a', '184', 'super'], ['SV2a', '200', 'special'], ['SV2a', '208', 'gold'],
    ['SM11b', '050', 'art'], ['SM11b', '062', 'super'], ['SM11b', '069', 'special'], ['SM11b', '073', 'gold'],
    ['SM12a', '174', 'super'], ['SM12a', '211', 'special'], ['SM12a', '220', 'gold'],
  ])('assigns a game tier using the printed %s #%s when metadata is missing', (setId, localId, tier) => {
    const card = sample(undefined, 'opaque-id', { setId, localId })
    expect(classifyPullCard(card)).toMatchObject({ tier, basis: 'series' })
    expect(card.rarity).toBeUndefined()
  })

  it('gives explicit source rarity priority and never treats opaque catalog IDs as print numbers', () => {
    expect(classifyPullCard(sample('AR', 'explicit', { setId: 'SV8a', localId: '217' })).tier).toBe('art')
    expect(classifyPullCard(sample(undefined, 'official-217', { setId: 'SV8a', localId: '12298' }))).toMatchObject({ tier: 'common', basis: 'unknown' })
    expect(classifyPullCard(sample('None', 'named', { name: '月亮伊布VMAX' }))).toMatchObject({ tier: 'double', basis: 'name' })
  })

  it.each(['かがやくリザードン', 'Radiant Charizard', '光輝噴火龍', '光辉喷火龙'])('keeps the same name-based tier across languages: %s', name => {
    expect(classifyPullCard(sample(undefined, 'radiant', { name }))).toMatchObject({ tier: 'rare', basis: 'name' })
  })

  it('publishes the same normalized odds used by draws and excludes unusable entries', () => {
    const pool = [sample('C'), sample('UR'), sample('SR', 'missing', { image: '' })]
    const rates = packPullRates(pool)
    expect(rates.totalCards).toBe(2)
    expect(rates.tiers.find(t => t.id === 'common')!.probability).toBeCloseTo(650 / 651)
    expect(rates.tiers.find(t => t.id === 'gold')!.probability).toBeCloseTo(1 / 651)
    expect(rates.tiers.find(t => t.id === 'super')!.probability).toBe(0)
    expect(rates.tiers.reduce((sum, t) => sum + t.probability, 0)).toBeCloseTo(1)
    expect(packPullRates([]).tiers.every(t => t.probability === 0)).toBe(true)
  })

  it.each([
    ['ja', 'SV8a'], ['zh-tw', 'SV8a'], ['ja', 'S12a'], ['zh-tw', 'S12a'],
    ['ja', 'S8b'], ['zh-tw', 'S8b'], ['ja', 'SV2a'], ['zh-tw', 'SV2a'],
    ['zh-tw', 'S6a'], ['ja', 'S6a'], ['ja', 'SM11b'], ['ja', 'SM12a'],
  ])('keeps every usable card reachable in the real %s %s backup', (language, setId) => {
    const { cards } = JSON.parse(readFileSync(new URL(`../../public/data/${language}-${setId}.json`, import.meta.url), 'utf8')) as { cards: Card[] }
    const rates = packPullRates(cards)
    expect(rates.tiers.filter(t => t.cards.length).length).toBeGreaterThan(1)
    expect(rates.tiers.flatMap(t => t.cards)).toHaveLength(cards.length)
    expect(rates.tiers.filter(t => t.cards.length).every(t => t.probability > 0)).toBe(true)
    expect(rates.tiers.reduce((sum, t) => sum + t.probability, 0)).toBeCloseTo(1)
  })
})
