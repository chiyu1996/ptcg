import events from '../../data/story/auction-events.json'
import speech from '../../data/story/auctions.json'
import { formatStory } from './format'

const { warehouse, weekly } = events
const { auctioneer } = speech
export const weeklyThemes = events.themes

export function warehouseOpening(day: number, count: number, sealed?: { setId: string; poolSize: number }) {
  const text = sealed ? warehouse.sealed : warehouse.public
  return {
    title: formatStory(text.title, { day }),
    clue: formatStory(text.clue, { count, ...sealed }),
    log: [formatStory(text.opening, { auctioneer })],
  }
}

export const warehouseEvents = {
  auctioneer,
  tells: warehouse.tells,
  fold: warehouse.fold,
  bid: (price: number) => formatStory(warehouse.bid, { price }),
  counter: (name: string, price: number, tell: string) => formatStory(warehouse.counter, { name, price, tell }),
  won: (price: number, count: number) => formatStory(warehouse.won, { price, count }),
}

export const weeklyEvents = {
  submitted: (card: string, reserve: number) => formatStory(weekly.submitted, { card, reserve }),
  withdrawn: (card: string) => formatStory(weekly.withdrawn, { card }),
  opening: (count: number) => formatStory(weekly.opening, { count }),
  bid: (bidder: number, name: string, price: number) =>
    formatStory(weekly.bid, { number: String(bidder + 1).padStart(2, '0'), name, price }),
  call(calls: number, price?: number) {
    const call = calls === 1 ? speech.weekly.firstCall : speech.weekly.secondCall
    return price === undefined
      ? formatStory(weekly.noBids, { call })
      : formatStory(weekly.going, { price, call })
  },
  sold: (card: string, gross: number, fee: number, net: number) => formatStory(weekly.sold, { card, gross, fee, net }),
  unsold: (card: string) => formatStory(weekly.unsold, { card }),
  expired: weekly.expired,
}
