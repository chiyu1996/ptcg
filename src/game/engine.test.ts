import { awaitMail } from './advance-mail-fixture'
import { withSingles } from './shelf-fixture'
import { describe, expect, it } from 'vitest'
import { createGame, gameReducer, levelOf, gradingUnlocked, GRADING_FEE, drawPack } from './engine'
import { packProduct, STARTER_SET } from './catalog'
import type { Card, GameState } from './types'
import { agencyGrade } from './business'
import { gradedCardValue } from './valuation'

const pack = packProduct(STARTER_SET)
const card: Card = { id: 'SV8a-223', localId: '223', name: 'イーブイex', image: 'https://assets.tcgdex.net/ja/SV/SV8a/223/high.webp', setId: 'SV8a', setName: 'テラスタルフェスex', language: 'ja', source: 'TCGdex' }
const open = (s: GameState, id = 'open-1') => gameReducer(s, { type: 'OPEN', productId: pack.id, packs: 1, cards: Array(10).fill(card), id })

describe('shop economy', () => {
  it('confirms every sealed-pack pull as genuine, including saved and relisted cards', () => {
    const opened = open(createGame())
    expect(opened.cards.every(c => c.authenticity?.assessment === 'genuine' && c.authenticity.counterfeit === false)).toBe(true)
    expect(gameReducer(opened, { type: 'APPRAISE_CARD', uid: opened.cards[0].uid, id: 'known-real' })).toBe(opened)
    const listed = gameReducer(opened, { type: 'LIST_CARD', uid: opened.cards[0].uid, price: 100, id: 'genuine-list' })
    const returned = gameReducer(listed, { type: 'UNLIST', listingId: 'genuine-list', id: 'genuine-return' })
    expect(JSON.parse(JSON.stringify(returned)).cards.at(-1).authenticity).toMatchObject({ counterfeit: false, assessment: 'genuine' })
  })
  it('buys only affordable positive integer quantities', () => {
    const s = {...createGame(),supply:undefined}
    const bought = gameReducer(s, { type: 'BUY', product: pack, quantity: 5, id: 'buy' })
    expect(bought.cash).toBe(s.cash - pack.cost * 5)
    expect(bought.stock[pack.id].quantity).toBe(s.stock[pack.id].quantity + 5)
    for (const quantity of [-1, 0, 0.5, 10000, NaN]) expect(gameReducer(s, { type: 'BUY', product: pack, quantity, id: 'invalid' })).toBe(s)
  })
  it('opens sealed stock once and rejects wrong card counts or language', () => {
    const s = createGame()
    const next = open(s)
    expect(next.stock[pack.id].quantity).toBe(s.stock[pack.id].quantity - 1)
    expect(next.cards).toHaveLength(10)
    expect(new Set(next.cards.map(c => c.uid)).size).toBe(10)
    expect(next.packsOpened).toBe(1)
    expect(open(next)).toBe(next)
    expect(gameReducer(s, { type: 'OPEN', productId: pack.id, packs: 1, cards: [card], id: 'bad' })).toBe(s)
    expect(gameReducer(s, { type: 'OPEN', productId: pack.id, packs: 1, cards: Array(10).fill({ ...card, language: 'zh-tw' }), id: 'bad' })).toBe(s)
  })
  it('rejects sealed product listings without removing stock',()=>{
    const s=createGame()
    for(const quantity of [1,2,999])expect(gameReducer(s,{type:'LIST_PRODUCT',productId:pack.id,quantity,price:24,id:'no-packs'})).toBe(s)
  })
  it('prevents an owned card from being listed twice or with an invalid price',()=>{
    const s=gameReducer(withSingles(),{type:'UNLIST',listingId:'single-0',id:'remove'})
    const action={type:'LIST_CARD' as const,uid:s.cards[0].uid,price:24,id:'list'}
    for(const price of [-1,0,Infinity,NaN])expect(gameReducer(s,{...action,price})).toBe(s)
    const next=gameReducer(s,action)
    expect(next.listings).toHaveLength(1)
    expect(gameReducer(next,{...action,id:'duplicate'})).toBe(next)
  })
  it('settles sales once, preserves unsold stock and increases progression', () => {
    const s = withSingles(2)
    const sold=gameReducer(s,{type:'CUSTOMER_VISIT',listingId:s.listings[0].id,customer:0,roll:.1,id:'sale'})
    const next = gameReducer(sold, { type: 'NEXT_DAY', rolls: [], id: 'day' })
    const revenue = next.history.at(-1)!.revenue
    expect(revenue).toBeGreaterThan(0)
    expect(next.cash).toBe(s.cash + revenue)
    expect(next.revenue).toBe(s.revenue + revenue)
    expect(next.day).toBe(2)
    expect(next.listings.every(l => l.quantity > 0)).toBe(true)
    expect(gameReducer(next, { type: 'NEXT_DAY', rolls: [0], id: 'day' })).toBe(next)
  })
  it('overpriced listings sell less than normal priced listings for same rolls', () => {
    const cheap=withSingles()
    const expensive=gameReducer(cheap,{type:'REPRICE',listingId:'single-0',price:240,id:'mark-up'})
    const a = gameReducer(cheap, { type: 'CUSTOMER_VISIT', listingId:'single-0',customer:0,roll:.5,id:'visit' })
    const b = gameReducer(expensive, { type: 'CUSTOMER_VISIT', listingId:'single-0',customer:0,roll:.5,id:'visit' })
    expect(a.customerVisits?.[0].purchased).toBe(true)
    expect(b.customerVisits?.[0].purchased).toBe(false)
  })
  it('a listed card cannot be listed or graded twice', () => {
    const s = open(createGame())
    const uid = s.cards[0].uid
    const listed = gameReducer(s, { type: 'LIST_CARD', uid, price: 200, id: 'list' })
    expect(listed.cards).toHaveLength(9)
    expect(gameReducer(listed, { type: 'LIST_CARD', uid, price: 200, id: 'again' })).toBe(listed)
    expect(gameReducer({ ...listed, xp: 3000, revenue: 3000 }, { type: 'GRADE',assessment:{method:'manual',inspectedFaces:['front','back']}, uid, id: 'grade' }).gradingJobs).toHaveLength(0)
  })
  it('reprices any listing without changing stock, quantity or money', () => {
    const s = withSingles()
    const next = gameReducer(s, { type: 'REPRICE', listingId: 'single-0', price: 199, id: 'reprice' })
    expect(next.listings[0].price).toBe(199)
    expect(next.listings[0].quantity).toBe(s.listings[0].quantity)
    expect(next.stock).toBe(s.stock)
    expect(next.cash).toBe(s.cash)
    for (const price of [-1, 0, Infinity, NaN]) expect(gameReducer(s, { type: 'REPRICE', listingId: 'single-0', price, id: 'bad' })).toBe(s)
    expect(gameReducer(s, { type: 'REPRICE', listingId: 'missing', price: 100, id: 'bad' })).toBe(s)
  })
})

describe('grading and pack randomness', () => {
  it('requires both shop level and turnover, charges and reserves a card, returns it exactly once next day', () => {
    const s = open(createGame())
    expect(gradingUnlocked(s)).toBe(false)
    expect(gameReducer(s, { type: 'GRADE',assessment:{method:'manual',inspectedFaces:['front','back']}, uid: s.cards[0].uid, id: 'grade' })).toBe(s)
    const unlocked = { ...s, xp: 3000, revenue: 3000 }
    expect(levelOf(unlocked.xp)).toBeGreaterThanOrEqual(3)
    expect(gradingUnlocked(unlocked)).toBe(true)
    const expectedGrade = agencyGrade(s.cards[0], 'CCIC')
    const graded = gameReducer(unlocked, { type: 'GRADE',assessment:{method:'manual',inspectedFaces:['front','back']}, uid: s.cards[0].uid, id: 'grade' })
    expect(graded.cash).toBe(unlocked.cash - GRADING_FEE)
    expect(graded.cards).toHaveLength(9)
    expect(graded.gradingJobs).toHaveLength(1)
    const returned = awaitMail(graded)
    expect(returned.cards).toHaveLength(10)
    expect(returned.cards.find(c => c.uid === s.cards[0].uid)).toMatchObject({ grade: expectedGrade, gradingRule: 'condition-v1', condition: s.cards[0].condition })
    expect(returned.cards.find(c => c.grade)!.value).toBe(gradedCardValue(card, expectedGrade, 'CCIC'))
    expect(returned.gradingJobs).toHaveLength(0)
    const later = gameReducer(returned, { type: 'NEXT_DAY', rolls: [.99], id: 'later' })
    expect(later.cards).toHaveLength(10)
    expect(gameReducer(returned, { type: 'GRADE',assessment:{method:'manual',inspectedFaces:['front','back']}, uid: returned.cards.find(c => c.grade)!.uid, id: 'again' })).toBe(returned)
  })
  it('persists distinct copy condition at opening and preserves it across listing and grading', () => {
    const s = open(createGame())
    expect(s.cards.every(c => c.condition?.version === 1)).toBe(true)
    expect(new Set(s.cards.map(c => JSON.stringify(c.condition))).size).toBeGreaterThan(1)
    const c = s.cards[0]
    const listed = gameReducer(s, { type: 'LIST_CARD', uid: c.uid, price: c.value, id: 'reserve-condition' })
    expect(listed.listings.at(-1)!.card!.condition).toEqual(c.condition)
    const restored = gameReducer(listed, { type: 'UNLIST', listingId: 'reserve-condition', id: 'restore-condition' })
    expect(restored.cards.find(card => card.uid === c.uid)!.condition).toEqual(c.condition)
    const unlocked = { ...restored, xp: 3000, revenue: 3000 }
    const a = gameReducer(unlocked, { type: 'GRADE',assessment:{method:'manual',inspectedFaces:['front','back']}, uid: c.uid, id: 'grade-a' })
    const b = gameReducer(unlocked, { type: 'GRADE',assessment:{method:'manual',inspectedFaces:['front','back']}, uid: c.uid, id: 'grade-b' })
    expect(a.gradingJobs[0].grade).toBe(agencyGrade(c, 'CCIC'))
    expect(a.gradingJobs[0].grade).toBe(b.gradingJobs[0].grade)
  })
  it('never draws cards outside the pool and gives exact pack size', () => {
    const pool = [card, { ...card, id: 'SV8a-001', localId: '001', name: 'スボミー' }]
    for (let i = 0; i < 20; i++) {
      const result = drawPack(pool, 10, () => i / 20)
      expect(result).toHaveLength(10)
      expect(result.every(c => pool.includes(c))).toBe(true)
    }
    expect(drawPack([], 10, () => 0)).toEqual([])
    expect(drawPack([card], 10, () => 1)).toHaveLength(10)
  })
})
