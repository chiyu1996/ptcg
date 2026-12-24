import { consignmentSettlement } from './consignment'
import { listingCost } from './cost-basis'
import { hasMoreCards } from './reception'
import { ownerOf } from './owner'
import type { Card, GameAction, GameState, Listing } from './types'

export interface TransactionReceipt {
  id: string
  kind: 'sale' | 'purchase' | 'consignment' | 'contract' | 'reputation'
  name: string
  card?: Card
  price: number
  gain?: number
  rate?: number
  cost?: number
  reference?: number
  commission?: number
  spread?: number
  continuesBasket?: boolean
  bulk?: boolean
  automatic: boolean
  reputationChange?: number
  detail?: string
}

const cents = (n: number) => Math.round(n * 100) / 100
function saleReceipt(listing: Listing, price: number): Omit<TransactionReceipt, 'id' | 'automatic'> {
  if (listing.consignment) {
    const s = consignmentSettlement(listing, price)
    return { kind:'consignment', name:listing.name, card:listing.card, price, gain:s.shopIncome, commission:s.commission, spread:s.spread, cost:s.ownerPayout }
  }
  const cost = listingCost(listing)
  const gain = cost === undefined ? undefined : cents(price - cost)
  return { kind:'sale', name:listing.name, card:listing.card, price, cost, gain, rate:cost && gain !== undefined ? gain / cost * 100 : undefined }
}

/** Observe only freshly committed settlements. Loading/importing a save never generates a receipt. */
export function transactionReceipts(before: GameState, after: GameState, action: GameAction): TransactionReceipt[] {
  if (before === after || action.type === 'RESET') return []
  if(action.type==='ACCUSE_SELLER'){
    const reputationChange=ownerOf(after).reputation-ownerOf(before).reputation
    if(reputationChange<0){
      const offer=before.business?.offers.find(o=>o.card.uid===action.uid)
      return [{id:action.id,automatic:false,kind:'reputation',name:offer?.card.name??'错误指认',card:offer?.card,price:0,reputationChange,detail:'所指破绽未成立，可以重新选择。'}]
    }
  }
  if(action.type==='REPORT_SELLER'){
    const reputationChange=ownerOf(after).reputation-ownerOf(before).reputation
    if(reputationChange>0){
      const offer=before.business?.offers.find(o=>o.id===before.reception?.active?.offerId)
      return [{id:action.id,automatic:false,kind:'reputation',name:offer?.card.name??'报警奖励',card:offer?.card,price:0,reputationChange,detail:'涉假卖家已被警方带走。'}]
    }
  }
  if(action.type==='CHECKOUT_BASKET'){
    const sold=before.listings.filter(l=>!after.listings.some(other=>other.id===l.id))
    const costs=sold.map(listingCost)
    const cost=costs.every(c=>c!==undefined)?cents(costs.reduce((sum,c)=>sum+c,0)):undefined
    const price=after.cash-before.cash
    return [{id:action.id,automatic:false,kind:'sale',name:'整篮结账 · '+sold.length+' 张',price,cost,gain:cost===undefined?undefined:cents(price-cost)}]
  }
  if(action.type==='BOOK_PICKUP'){
    const card=before.cards.find(item=>item.uid===action.uid),price=after.cash-before.cash
    if(card&&price===action.price){
      const cost=card.costBasis
      return [{id:action.id,automatic:false,kind:'sale',name:card.name,card,price,cost,gain:cost===undefined?undefined:cents(price-cost)}]
    }
  }
  if(action.type==='START_BUSINESS'){
    const due=before.collectorBoard?.pending.filter(payment=>payment.day<=after.day).map((payment,index)=>{
      const {card,price}=payment,cost=card.costBasis
      return {id:`${action.id}:${index}`,automatic:false,kind:'sale' as const,name:card.name,card,price,cost,
        gain:cost===undefined?undefined:cents(price-cost)}
    })??[]
    if(due.length)return due
    if(before.pickup&&!after.pickup){
      const {card,price}=before.pickup,cost=card.costBasis
      return [{id:action.id,automatic:false,kind:'sale',name:card.name,card,price,cost,gain:cost===undefined?undefined:cents(price-cost)}]
    }
  }
  if(action.type==='SELL_LOW_CARDS'){
    const remaining=new Set(after.cards.map(c=>c.uid))
    const sold=before.cards.filter(c=>!remaining.has(c.uid))
    const price=after.cash-before.cash
    const cost=sold.every(c=>c.costBasis!==undefined)?cents(sold.reduce((n,c)=>n+c.costBasis!,0)):undefined
    const returned=action.uids.length-sold.length
    return [{id:action.id,bulk:true,automatic:false,kind:'sale',name:'一键出售 '+sold.length+' 张'+(returned?' · 退回 '+returned+' 张假卡':''),price,cost,gain:cost===undefined?undefined:cents(price-cost)}]
  }
  const receipts: TransactionReceipt[] = []
  for (const lane of ['active', 'retail'] as const) {
    const previous = before.reception?.[lane], guest = after.reception?.[lane]
    if (!guest || !previous || previous.id !== guest.id || previous.stage !== 'negotiating' || guest.stage !== 'resolved') continue
    const base = { id:`${action.id}:${guest.id}:${guest.itemIndex??0}`, automatic:!!guest.autoHandled, continuesBasket:hasMoreCards(guest) }
    if (guest.result === 'sold') {
      const listing = before.listings.find(l => l.id === previous.listingId)
      if (listing) receipts.push({ ...base, ...saleReceipt(listing, guest.offer) })
    }
  }
  if (receipts.length) return receipts
  if (action.type === 'CUSTOMER_VISIT' && after.customerVisits?.some(v => v.id === action.id && v.purchased) && !before.customerVisits?.some(v => v.id === action.id)) {
    const listing = before.listings.find(l => l.id === action.listingId)
    if (listing) receipts.push({ id:action.id, automatic:true, ...saleReceipt(listing, listing.price) })
  }
  return receipts
}
