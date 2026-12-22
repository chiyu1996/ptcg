import { warehouseEvents } from './story/auction-events'
import type { BlindAuction } from './types'

const integer = (n: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): n is number =>
  typeof n === 'number' && Number.isSafeInteger(n) && n >= min && n <= max
const price = (n: unknown) => integer(n, 1, 1_000_000)

/** Called after the shared auction, bidder and card fields have been validated. */
export function validAuctionSession(a: BlindAuction): boolean {
  if (a.started !== undefined && a.started !== true) return false
  const s = a.session
  if (s === undefined) return true // Older auctions sold the entire batch at once.
  if (!s || !Array.isArray(s.lots) || s.lots.length !== a.cards.length ||
      !integer(s.index, 0, s.lots.length - 1) || !integer(s.step) || !integer(s.calls, 0, 3) ||
      typeof s.folded !== 'boolean' || !Array.isArray(s.remaining) || s.remaining.length !== a.bidders.length ||
      !Array.isArray(s.history) || s.history.length > 40) return false
  const names = a.bidders.map(b => b.name)
  const participants = new Set([...names, 'player', warehouseEvents.auctioneer])
  if (participants.size !== names.length + 2 ||
      new Set(a.cards.map(c => c.uid)).size !== a.cards.length) return false
  if (!s.history.every(entry => entry && participants.has(entry.name) &&
      ['bid','call','sold','unsold','fold'].includes(entry.kind) &&
      (entry.kind === 'fold' ? entry.name === 'player' && entry.price === 0 : price(entry.price)) &&
      (entry.kind === 'call' ? integer(entry.call, 1, 3) : entry.call === undefined))) return false

  // Replay payments from frozen estimates and budgets, independent of later repricing.
  const balances = a.bidders.map(b => b.ceiling)
  let playerWon = false
  for (const [i, lot] of s.lots.entries()) {
    if (!lot || !lot.uid || lot.uid !== a.cards[i].uid || !integer(lot.estimate, 1) ||
        (i > 0 && lot.estimate < s.lots[i - 1].estimate) || !price(lot.opening) || !price(lot.increment) ||
        !Array.isArray(lot.limits) || lot.limits.length !== names.length || !lot.limits.every(n => integer(n))) return false
    const settled = i < s.index || (i === s.index && s.calls === 3)
    if (!settled && lot.status !== (i === s.index ? 'active' : 'queued')) return false
    if (settled && lot.status !== 'sold' && lot.status !== 'unsold') return false
    if (lot.status !== 'sold') {
      if (lot.winner !== undefined || lot.price !== undefined) return false
      continue
    }
    if (!lot.winner || !price(lot.price) || lot.price <= lot.opening ||
        (lot.price - lot.opening) % lot.increment !== 0) return false
    if (lot.winner === 'player') playerWon = true
    else {
      const rival = names.indexOf(lot.winner)
      if (rival < 0 || lot.price > lot.limits[rival] || lot.price > balances[rival]) return false
      balances[rival] -= lot.price
    }
  }
  if (!balances.every((n, i) => n === s.remaining[i])) return false

  const current = s.lots[s.index]
  if (a.increment !== current.increment || a.currentBid !== current.opening + a.round * a.increment ||
      s.step < s.index * 4 + a.round + s.calls + Number(s.folded) || (s.folded && a.leader === 'player')) return false
  if (a.round === 0) {
    if (a.leader !== warehouseEvents.auctioneer || current.status === 'sold') return false
  } else {
    if (current.status === 'unsold' || (current.status === 'sold' &&
        (current.price !== a.currentBid || current.winner !== a.leader))) return false
    if (a.leader !== 'player') {
      const rival = names.indexOf(a.leader)
      if (rival < 0 || (current.status === 'active' &&
          a.currentBid > Math.min(current.limits[rival], balances[rival]))) return false
    }
  }
  const finished = s.index === s.lots.length - 1 && s.calls === 3
  return a.status === (finished ? (playerWon ? 'won' : 'lost') : 'active')
}
