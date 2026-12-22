import { market } from '../data/balance/market.json'
import { cardPokemonNames } from '../lib/card-names'
import { displayName } from '../lib/locale'
import { popularityOf } from './market-prices'
import { classifyPullCard, PULL_TIERS } from './pull-rates'
import { gameRandom } from './random'
import { championshipNews, marketNews, pokemonLabel, rarityLabel } from './story/news'
import type { Card, GameState, MarketEvent, MarketTarget } from './types'

export const marketPokemon = (card: Card) => [...cardPokemonNames(card), ...popularityOf(card).pokemon]

// Alternate artwork shares a name. Keep ex, VMAX, VSTAR and other gameplay distinctions.
export const marketCardName = (card: Card) => displayName(card.name, card.language).normalize('NFKC').replace(/\s/g, '')

function championshipHeadline(state: GameState, pool: Card[], recent: Set<string>) {
  const random = gameRandom(state, `market:championship:${state.day}`)
  if (random() >= market.championshipChance) return
  const story = championshipNews(new Set(pool.map(marketCardName)), recent, random())
  if (!story) return
  const { title, description, card } = story
  return { title, description, target: { kind: 'cardName' as const, key: card, label: card } }
}

function marketMultiplier(up: boolean, random: () => number) {
  const trend = up ? market.rising : market.falling
  return trend.base + Math.floor(random() * trend.steps) * trend.stepSize
}

export function prepareMarketEvents(state: GameState, pool: Card[], random: () => number, report?: MarketEvent) {
  const recent = state.business?.events ?? []
  const active = recent.filter(event => event.endDay >= state.day)
  const tiers = new Set(pool.map(card => classifyPullCard(card).tier))
  const rarities = PULL_TIERS.filter(tier => tiers.has(tier.id))
  const pokemon = [...new Set(pool.flatMap(marketPokemon))]

  // Preserve the business draw order. Changing the copy must not reroll visitors or auctions.
  const species = pokemon.length > 0 && random() < market.pokemonChance
  const rarity = rarities[Math.floor(random() * rarities.length)]
  const name = pokemon[Math.floor(random() * pokemon.length)]
  const target = (species
    ? { kind: 'pokemon', key: name, label: pokemonLabel(name) }
    : { kind: 'rarity', key: rarity.id, label: rarityLabel(rarity.codes, rarity.label) }) satisfies MarketTarget
  const up = random() < market.risingChance
  const recentTitles = new Set(recent.map(event => event.title))
  const championship = up ? championshipHeadline(state, pool, recentTitles) : undefined
  const headline = championship ?? {
    target,
    ...marketNews(target.kind, species ? name : rarity.label, up,
      gameRandom(state, `market:headline:${state.day}`)(), recentTitles),
  }
  const daily: MarketEvent = {
    id: `market-${state.day}`, ...headline,
    multiplier: marketMultiplier(up, random),
    startDay: state.day, endDay: state.day + 1 + Math.floor(random() * 3),
  }
  active.push(daily)
  // Keep the published version for the full run, even after a config update.
  if (report && !active.some(event => event.id === report.id)) active.push(report)
  // Pair narrow headlines with at most one broader trend, without displacing a published event.
  if (daily.target.kind !== 'rarity' && rarities.length > 1 && active.length < 8 &&
      !active.some(event => event.id.startsWith('market-rarity-'))) {
    const choices = rarities.filter(tier => !active.some(e => e.target.kind === 'rarity' && e.target.key === tier.id))
    if (choices.length) {
      const draw = gameRandom(state, `market:rarity:${state.day}`)
      const tier = choices[Math.floor(draw() * choices.length)]
      const rising = draw() < market.risingChance
      recentTitles.add(daily.title)
      active.push({
        id: `market-rarity-${state.day}`,
        target: { kind: 'rarity', key: tier.id, label: rarityLabel(tier.codes, tier.label) },
        multiplier: marketMultiplier(rising, draw),
        ...marketNews('rarity', tier.label, rising, draw(), recentTitles),
        startDay: state.day, endDay: state.day + market.supplementalRarityDays - 1,
      })
    }
  }
  return active.slice(-8)
}
