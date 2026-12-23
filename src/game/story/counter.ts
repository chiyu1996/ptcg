import lines from '../../data/story/counter.json'
import { commissionPercent, type consignmentSettlement } from '../consignment'
import type { CounterCustomer } from '../types'
import { formatStory } from './format'

type Kind = CounterCustomer['kind']
type Offer = Pick<CounterCustomer, 'kind' | 'offer' | 'wallet'>

function arrival(kind: Kind, stocked: boolean, firstCollector: boolean) {
  if (kind !== 'buy') return lines.arrival.bringCards
  if (stocked) return lines.arrival.browse
  return firstCollector ? lines.arrival.firstCollector : lines.arrival.noStock
}

function opinion(favorite?: string, score?: number) {
  if (favorite) return formatStory(lines.opinion.favorite, { favorite })
  if (!score) return ''
  return formatStory(score < 9 ? lines.opinion.low : lines.opinion.high, { score })
}

interface OfferContext { opening?: boolean; favorite?: string; score?: number }

function firstOffer({ kind, offer, wallet }: Offer, context: OfferContext) {
  if (context.opening && wallet !== undefined) return formatStory(lines.offer.firstCollector, { offer, wallet })
  return formatStory(lines.offer[kind], {
    offer, commission: commissionPercent, opinion: opinion(context.favorite, context.score),
  })
}

function counterOffer(kind: Kind, offer: number, excessive: boolean) {
  if (excessive) return formatStory(lines.bargain.excessive, { offer })
  const template = kind === 'consign' ? lines.bargain.consign : lines.bargain.counter
  return formatStory(template, { offer: Math.max(1, offer) })
}

interface Sale {
  premium: number
  settlement?: ReturnType<typeof consignmentSettlement>
  counterfeit?: boolean
}

function sold({ premium, settlement, counterfeit }: Sale) {
  const deal = lines.deal
  return formatStory(deal.sold, {
    premium: premium ? formatStory(deal.premium, { premium }) : '',
    settlement: settlement ? formatStory(deal.settlement, {
      spread: settlement.spread, commission: settlement.commission, income: settlement.shopIncome,
    }) : '',
    counterfeit: counterfeit ? deal.counterfeit : '',
  })
}

const fake = lines.counterfeit
export const counterStory = {
  arrival, firstOffer, counterOffer, sold,
  problem: lines.problem, leave: lines.leave, bought: lines.deal.bought,
  overBudget: lines.arrival.overBudget, refreshed: lines.arrival.refreshed,
  shortfall: (amount: number) => formatStory(lines.problem.shortfall, { amount }),
  advice: (wish: string, wallet: number) => formatStory(lines.arrival.advice, { wish, wallet }),
  recommended: (offer: number) => formatStory(lines.arrival.recommended, { offer }),
  next: ({ kind, offer }: Offer) => formatStory(kind === 'buy' ? lines.offer.nextBuy : lines.offer.nextSell, { offer }),
  chat: (raise: boolean, offer: number) => raise ? formatStory(lines.bargain.raise, { offer }) : lines.bargain.chat,
  agreeToPrice: (offer: number) => formatStory(lines.bargain.agreeToPrice, { offer }),
  finalOffer: (kind: Kind, offer: number) => formatStory(lines.bargain.final[kind], { offer }),
  admit: (price: number) => price ? formatStory(fake.admit, { price }) : fake.surrender,
  wrongAccusation: (reasons: string) => formatStory(fake.wrongAccusation, { reasons }),
  refuseConsignment: (reasons: string) => formatStory(fake.refuseConsignment, { reasons }),
  surrender: (price: number) => price ? formatStory(fake.paid, { price }) : fake.free,
  report: () => fake.reported,
  exposed: (consigned: boolean) => formatStory(fake.exposed, { action: consigned ? fake.return : fake.withdraw }),
  consigned: (price: number) => formatStory(lines.deal.consigned, { price, commission: commissionPercent }),
}
