import { displayGrade } from '../game/authenticity'
import type { GameState, OwnedCard } from '../game/types'
import { cardRarityLabel } from '../game/pull-rates'
import { marketValue } from '../game/business'
import { assessCondition, conditionOf } from '../game/condition'
import { chineseCardName } from './card-names'
import { displayName, displaySetName } from './locale'

export type CollectionSort = 'newest' | 'oldest' | 'price-desc' | 'price-asc' | 'condition-desc' | 'condition-asc' | 'name'
export interface CollectionFilters {
  query: string
  language: string
  series: string
  rarity: string
  grading: 'all' | 'graded' | 'ungraded'
  authenticity: 'all' | 'genuine' | 'counterfeit' | 'unverified' | 'uncertain'
  restoration: 'all' | 'restored' | 'untouched'
  sort: CollectionSort
}
export const DEFAULT_COLLECTION_FILTERS: CollectionFilters = { query: '', language: 'all', series: 'all', rarity: 'all', grading: 'all', authenticity: 'all', restoration: 'all', sort: 'newest' }
const names = new Intl.Collator('zh-Hans-CN', { numeric: true, sensitivity: 'base' })
export const cardSeriesKey = (c: OwnedCard) => `${c.language}:${c.setId}`

export function selectCollection(state: GameState, filters: CollectionFilters, gradedOnly = false, source = state.cards): OwnedCard[] {
  const query = filters.query.trim().toLocaleLowerCase()
  const rows = source.map((card, index) => ({ card, index })).filter(({ card: c }) => {
    if ((gradedOnly || filters.grading === 'graded') && displayGrade(c) === undefined) return false
    if (filters.grading === 'ungraded' && displayGrade(c) !== undefined) return false
    if (filters.language !== 'all' && c.language !== filters.language) return false
    if (filters.series !== 'all' && cardSeriesKey(c) !== filters.series) return false
    if (filters.rarity !== 'all' && cardRarityLabel(c) !== filters.rarity && (c.rarity || '__unknown__') !== filters.rarity) return false
    // Only the player's assessment is searchable; a hidden counterfeit flag is never a filter.
    if (filters.authenticity !== 'all' && (c.slabExposed?'counterfeit':c.authenticity?.assessment ?? 'unverified') !== filters.authenticity) return false
    if (filters.restoration === 'restored' && !c.restoration?.length) return false
    if (filters.restoration === 'untouched' && c.restoration?.length) return false
    return !query || `${displayName(c.name, c.language)} ${chineseCardName(c) ?? ''} ${c.localId} ${c.setId} ${displaySetName(c.setName)}`.toLocaleLowerCase().includes(query)
  })
  const values = rows.map(row => ({ ...row,
    value: filters.sort.startsWith('price-') ? marketValue(row.card, state) : 0,
    condition: filters.sort.startsWith('condition-') ? displayGrade(row.card) ?? assessCondition(conditionOf(row.card)).grade : 0,
  }))
  const recent = (a: typeof values[number], b: typeof values[number]) => b.card.acquiredDay - a.card.acquiredDay || b.index - a.index
  values.sort((a, b) => {
    switch (filters.sort) {
      case 'oldest': return -recent(a, b)
      case 'price-desc': return b.value - a.value || recent(a, b)
      case 'price-asc': return a.value - b.value || recent(a, b)
      case 'condition-desc': return b.condition - a.condition || recent(a, b)
      case 'condition-asc': return a.condition - b.condition || recent(a, b)
      case 'name': return names.compare(chineseCardName(a.card) ?? displayName(a.card.name, a.card.language), chineseCardName(b.card) ?? displayName(b.card.name, b.card.language)) || recent(a, b)
      default: return recent(a, b)
    }
  })
  return values.map(row => row.card)
}
