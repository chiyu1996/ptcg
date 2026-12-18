import { consignment } from '../data/balance/trading.json'
import type { Listing } from './types'

export const CONSIGNMENT_COMMISSION = consignment.commission
export const commissionPercent = Number((CONSIGNMENT_COMMISSION * 100).toFixed(6))
// Existing contracts settle at the signed rate, even after a balance change.
export const validCommission = (rate: number) =>
  rate === CONSIGNMENT_COMMISSION || consignment.previousCommissions.includes(rate)

// Older contracts stored the agreed price only in the shelf price.
export const consignmentBasePrice = (listing: Listing) => listing.consignment?.agreedPrice ?? listing.price

export function consignmentSettlement(listing: Listing, salePrice = listing.price) {
  const basePrice = consignmentBasePrice(listing)
  const commission = Math.round(basePrice * (listing.consignment?.commission ?? 0))
  const spread = salePrice - basePrice
  return { basePrice, commission, spread, ownerPayout: basePrice - commission, shopIncome: spread + commission }
}

export function consignmentReceipt(listing: Listing, salePrice: number) {
  const s = consignmentSettlement(listing, salePrice)
  return `成交 ¥${salePrice} · 寄售基准 ¥${s.basePrice} · 差价 ¥${s.spread} + 佣金 ¥${s.commission} = 店铺入账 ¥${s.shopIncome} · 已结给 ${listing.consignment!.owner} ¥${s.ownerPayout}`
}
