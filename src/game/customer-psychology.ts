import { buyer, counterfeit } from '../data/balance/trading.json'
import { POPULAR_POKEMON, popularityOf } from './market-prices'
import type { Card, CounterCustomer, CustomerPsychology, GameState, QueuedCustomer } from './types'
import { randomStream } from './random'

export const COLLECTOR_PREMIUM = buyer.favoriteMultiplier
const legacyPsychology: CustomerPsychology = { version: 1, greed: 3, impatient: false }
const favoriteNames = new Set(POPULAR_POKEMON.map(p => p.name))
export const psychologyOf = (guest: QueuedCustomer): CustomerPsychology => guest.psychology ?? legacyPsychology

/** Independent salted draws avoid correlating greed, patience and collector status. No rerolls on inspection. */
export function newCustomerPsychology(guest: QueuedCustomer, cards: readonly Pick<Card, 'name'>[] = [], seed = 'legacy',tier=1): CustomerPsychology {
  const draw = (salt: string) => randomStream(`psychology-v2:${seed}:${guest.id}:${salt}`)()
  const available = [...new Set(cards.flatMap(card => popularityOf(card).pokemon))]
  const favorites = available.length ? available : POPULAR_POKEMON.map(p => p.name)
  const collectorChance = tier < 3 ? .4 : .5 + (tier - 3) * .05
  const collector = guest.kind === 'buy' && draw('collector') < collectorChance
  const temperament = draw('greed')
  const greed = temperament < .15 ? 1 : temperament < .45 ? 2 : temperament < .8 ? 3 : temperament < .95 ? 4 : 5
  return { version: 1, greed, impatient: draw('patience') < .2,
    ...(collector ? { favorite: favorites[Math.floor(draw('favorite') * favorites.length)] } : {}) }
}

export const greedAdjustment = (guest: QueuedCustomer) => (buyer.greedAdjustments[psychologyOf(guest).greed - 1] ?? 0)
export const collectorLikes = (guest: QueuedCustomer, card?: Pick<Card, 'name'>) => !!card && !!psychologyOf(guest).favorite && popularityOf(card).pokemon.includes(psychologyOf(guest).favorite!)
export const collectorMultiplier = (guest: QueuedCustomer, card?: Pick<Card, 'name'>) => collectorLikes(guest, card) ? COLLECTOR_PREMIUM : 1
export const negotiationLimit = (guest: QueuedCustomer, conversationLevel: number) => psychologyOf(guest).impatient ? 2 : 3 + Math.floor(conversationLevel / 2)
export const customerDetectionChance = (guest: QueuedCustomer, quality: number) =>
  Math.max(counterfeit.minDetection, Math.min(counterfeit.maxDetection,
    counterfeit.baseDetection + guest.insight * counterfeit.perInsight - quality * counterfeit.perQuality))

export function validCustomerPsychology(value: unknown): value is CustomerPsychology | undefined {
  if (value === undefined) return true
  if (!value || typeof value !== 'object') return false
  const p = value as CustomerPsychology
  return p.version === 1 && Number.isInteger(p.greed) && p.greed >= 1 && p.greed <= 5 && typeof p.impatient === 'boolean'
    && (p.favorite === undefined || typeof p.favorite === 'string' && favoriteNames.has(p.favorite))
}

/** Old in-progress deals keep their prices and patience; unseated old queues gain saved personalities. */
export function migrateCustomerPsychology(state: GameState): GameState {
  const r = state.reception
  if (!r) return state
  const cards = state.listings.flatMap(l => l.card ? [l.card] : [])
  let changed = false
  const assign = <T extends QueuedCustomer>(guest: T): T => {
    if (guest.psychology) return guest
    changed = true
    const inProgress = 'stage' in guest || guest.basketReady
    return { ...guest, psychology: inProgress ? { ...legacyPsychology } : newCustomerPsychology(guest, cards, state.randomSeed,state.premises?.tier) }
  }
  const active = r.active ? assign<CounterCustomer>(r.active) : undefined
  const retail = r.retail ? assign<CounterCustomer>(r.retail) : undefined
  const queue = r.queue.map(assign), retailQueue = r.retailQueue?.map(assign)
  const completed = r.completed.map(assign), retailCompleted = r.retailCompleted?.map(assign)
  return changed ? { ...state, reception: { ...r, active, retail, queue, retailQueue, completed, retailCompleted } } : state
}
