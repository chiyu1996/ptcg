import { market as rates } from '../../data/balance/market.json'
import news from '../../data/story/news.json'
import headlines from '../../data/story/market-headlines.json'
import championships from '../../data/story/championships.json'
import type { AgencyId } from '../types'
import { formatStory } from './format'

const { industry, market } = news

export function theftNews(finalDay: boolean) {
  const { title, bulletin, finalBulletin } = industry.theft
  return { title, bulletin: finalDay ? finalBulletin : bulletin }
}

export function backlogNews(agency: AgencyId, resumeDay: number) {
  const { title, bulletin } = industry.backlog
  return {
    title: formatStory(title, { agency }),
    bulletin: formatStory(bulletin, { resumeDay }),
  }
}

export const gradingPauseNotice = (resumeDay: number) => formatStory(industry.backlog.pause, { resumeDay })
export const museumNews = {
  title: industry.museum.title,
  bulletin: formatStory(industry.museum.bulletin, { percent: Number(((rates.museumMultiplier - 1) * 100).toFixed(2)) }),
}
export const museumMarketTitle = market.museumTitle
export const specialReports = industry.specials
export const gradedLabel = market.graded

export function championshipNews(names: Set<string>, recent: Set<string>, roll: number) {
  const available = championships.filter(item => names.has(item.card) && !recent.has(item.title))
  if (!available.length) return
  const { title, card, description } = available[Math.floor(roll * available.length)]
  return { title, card, description: formatStory(description, { card }) }
}

export function marketNews(kind: keyof typeof headlines, name: string, up: boolean, roll: number, recent: Set<string>) {
  const options = headlines[kind][up ? 'rising' : 'falling']
  const fresh = options.filter(item => !recent.has(item.title))
  const pool = fresh.length ? fresh : options
  const item = pool[Math.floor(roll * pool.length)]
  return { title: item.title, description: formatStory(item.description, { name }) }
}
export const pokemonLabel = (name: string) => formatStory(market.pokemon, { name })
export const rarityLabel = (codes: string, label: string) => formatStory(market.rarity, { codes, label })
