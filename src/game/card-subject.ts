import pricing from '../data/balance/pricing.json'
import subjects from '../data/balance/card-subjects.json'
import { cardPokemonNames } from '../lib/card-names'
import { cardRarityLabel } from './pull-rates'
import type { Card } from './types'

export const SUBJECT_FACTORS = pricing.subjectFactors
type Factor = typeof SUBJECT_FACTORS[keyof typeof SUBJECT_FACTORS]

// The bundled catalogs omit card type. Use collector numbers, shared across
// languages, for Items and Tools only. Supporters and Stadiums stay separate.
const itemRanges: Record<string, number[]> = subjects.itemRanges
const extraItems = new Set(subjects.extraItems)
const itemNames = new Set(subjects.itemNames)

// Featured subjects missing from the title of individual illustrations.
const pairs = new Set(subjects.pairs)
const groups = new Set(subjects.groups)
const trainerArt = new Set(subjects.trainerArt)
const trainerNames = new Set(subjects.trainerNames)
const featuredStars: Record<string, string> = subjects.featuredStars

export type SubjectCard = Pick<Card,'name'> & Partial<Pick<Card,'setId'|'localId'|'number'>>
export function printSubject(card: SubjectCard) {
  const set = card.setId?.toUpperCase() ?? ''
  const number = Number(card.number?.match(/^(\d{1,3})(?:\s*\/\s*\d{1,3})?$/)?.[1] ?? card.localId)
  const key = `${set}-${number}`
  const range = itemRanges[set]
  return {
    item: (range && number >= range[0] && number <= range[1]) || extraItems.has(key),
    count: groups.has(key) ? 3 : pairs.has(key) ? 2 : 1,
    trainer: trainerArt.has(key),
    star: featuredStars[key],
  }
}

export function subjectFactors(card: Card, print: ReturnType<typeof printSubject>, parts: string[], stars: string[]): Factor[] {
  const name = parts.join('&')
  if (print.item || itemNames.has(name) || subjects.itemSuffixes.some(suffix => name.endsWith(suffix))) return [SUBJECT_FACTORS.item]
  const plainName = name.replace(/[◇☆★]$/u, '')
  if (subjects.energySuffixes.some(suffix => plainName.endsWith(suffix))) return [SUBJECT_FACTORS.energy]

  // A conjunction can also connect two Supporters. Require a Pokémon cue.
  const trainers = parts.filter(part => trainerNames.has(part)).length
  const hasOwner = /の|的|'s/u.test(name) || trainers > 0
  const isPokemon = stars.length > 0 || /gx$/u.test(name) ||
    ((hasOwner || parts.length > 1) && cardPokemonNames(card).length > 0)
  const count = Math.max(print.count, isPokemon ? parts.length - trainers : 1)
  const factors: Factor[] = []
  if (count > 1) factors.push(count === 2 ? SUBJECT_FACTORS.pair : SUBJECT_FACTORS.group)
  if (print.trainer || /^(?:CHR|CSR)档?$/.test(cardRarityLabel(card)) || (hasOwner && isPokemon)) factors.push(SUBJECT_FACTORS.trainer)
  return factors
}
