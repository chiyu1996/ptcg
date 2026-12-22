import { warehouseEvents, warehouseOpening } from './auction-events'
import lines from '../../data/story/auctions.json'
import { money } from '../catalog'
import type { BlindAuction, WeeklyAuction, WeeklyLot } from '../types'
import { WEEKLY_BIDDERS } from '../weekly-auction'
import { formatStory } from './format'

export const auctioneer = lines.auctioneer

interface WeeklyScene {
  bidderNames?: string[]
  phase: WeeklyAuction['phase'] | undefined
  paused: boolean
  lot?: Pick<WeeklyLot, 'bidder' | 'calls' | 'currentBid'>
  sold: number
  unsold: number
  net: number
}

export function weeklyAuctionSpeech({ bidderNames = WEEKLY_BIDDERS, phase, paused, lot, sold, unsold, net }: WeeklyScene) {
  const text = lines.weekly
  if (phase === 'finished') return formatStory(text.finished, { sold, unsold, net: money(net) })
  if (phase !== 'running') return null
  if (paused) return text.paused
  if (lot?.calls) {
    const call = lot.calls === 1 ? text.firstCall : text.secondCall
    if (lot.bidder === undefined) return formatStory(text.noBids, { call })
    return formatStory(text.going, { call, price: money(lot.currentBid) })
  }
  if (lot?.bidder === undefined) return text.debut
  return formatStory(text.bid, {
    number: String(lot.bidder + 1).padStart(2, '0'),
    name: bidderNames[lot.bidder],
    price: money(lot.currentBid),
  })
}

export const warehouseSpeech = lines.warehouse
export const warehouseWin = (price: number) => formatStory(warehouseSpeech.won, { price: money(price) })

// Old saves store plain log lines. Only decorate a line if it exactly matches a known event.
export function warehouseChat(board: Pick<BlindAuction, 'log' | 'cards' | 'bidders' | 'round' | 'leader' | 'currentBid' | 'increment'>, day: number) {
  const count = board.cards.length
  const opening = warehouseOpening(day, count).log[0]
  const start = board.currentBid - (2 * board.round - Number(board.leader === 'player')) * board.increment
  return board.log.map(line => {
    let name = auctioneer, number = '', mine = false
    let text = line, amount: string | undefined
    if (line === opening) {
      amount = money(start)
      text = formatStory(warehouseSpeech.opening, { count, price: amount })
    } else if (line === warehouseEvents.fold) {
      text = warehouseSpeech.lost
    } else {
      for (const digits of line.match(/\d+/g) ?? []) {
        const price = Number(digits)
        const rival = board.bidders.findIndex(b => line === warehouseEvents.counter(b.name, price, b.tell))
        mine = line === warehouseEvents.bid(price) || line === warehouseEvents.won(price, count)
        if (!mine && rival < 0) continue
        name = mine ? warehouseSpeech.player : board.bidders[rival].name
        number = mine ? '08 号' : `0${rival + 1} 号`
        amount = money(price)
        text = formatStory(warehouseSpeech.bid, { price: amount })
        break
      }
    }
    return { name, number, mine, amount, text, line }
  })
}
