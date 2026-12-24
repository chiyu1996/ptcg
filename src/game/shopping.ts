import { buyer, openingCollector } from '../data/balance/trading.json'
import { counterStory } from './story/counter'
import { chatRapport, customerReputationEffect } from './trading'
import { hasCardEstimate, MAX_COUNTER_QUOTE, priceGradedListing, rawCardQuoteAtScore, recommendedCardQuote } from './counter-pricing'
import {judgeCard} from './taste'
import {cardPokemonNames} from '../lib/card-names'
import {cardRarityLabel} from './pull-rates'
import {displaySetName} from '../lib/locale'
import { ownerOf, skillLevel } from './owner'
import { marketValue } from './business'
import { consignmentBasePrice } from './consignment'
import { isSalePaused } from './sale-cabinet'
import { collectorLikes, collectorMultiplier, greedAdjustment } from './customer-psychology'
import { gameRandom } from './random'
import { popularityOf } from './market-prices'
import type { CounterCustomer, CounterItem, GameState, Listing, OwnedCard, QueuedCustomer } from './types'

export const shoppingShelves = (state: GameState) => state.listings.filter(l => l.quantity > 0 && (!l.consignment || l.consignment.expiresDay >= state.day) && l.kind === 'card' && !!l.card && !isSalePaused(l))
export const OPENING_COLLECTOR = 'opening-collector'

/** The first collector chooses one fresh pull. An inflated asking price cannot inflate the wallet. */
export function openingCardValue(state:GameState,guest:QueuedCustomer,listing:Listing){
  const card=listing.card
  if(state.day!==1||guest.id!==OPENING_COLLECTOR||!card||listing.consignment||card.grade||card.fakeSlab||
    card.authenticity?.assessment!=='genuine'||card.authenticity.counterfeit)return
  const value=marketValue(card,state)
  return value>=openingCollector.minValue && value<=openingCollector.maxValue ? value : undefined
}
function openingBasket(state:GameState,guest:QueuedCustomer,available:Listing[]):QueuedCustomer|undefined {
  const candidates=available.flatMap(listing=>{
    const value=openingCardValue(state,guest,listing)
    if(!value)return []
    const wallet=Math.min(openingCollector.walletLimit,Math.round(value*openingCollector.premium))
    return listing.price<=wallet?[{listing,wallet,value}]:[]
  })
  const pick=candidates.find(c=>c.value<=openingCollector.preferredMax)??candidates[0]
  if(!pick)return
  const {listing,wallet}=pick,card=listing.card!
  const [favorite]=popularityOf(card).pokemon
  return {...guest,wallet,basketReady:true,psychology:{version:1,greed:2,impatient:false,favorite},
    items:[{id:guest.id+'-0',listingId:listing.id,card,status:'pending'}]}
}
export function buyerPrices(state:GameState,guest:QueuedCustomer,listing:Listing,rapport=0) {
  const budget=Math.min(guest.wallet??Infinity,MAX_COUNTER_QUOTE)
  const negotiationRapport=listing.consignment?Math.max(rapport,chatRapport(skillLevel(ownerOf(state).conversationXp))):rapport
  const opening=openingCardValue(state,guest,listing)
  if(opening)return {offer:Math.min(budget,opening),ceiling:Math.min(budget,Math.round(opening*openingCollector.premium))}

  const card=listing.card
  // Legacy visitors without a taste roll cannot independently appraise a
  // card. Keep their original pricing instead of using the hidden true score.
  const useGuestEstimate=card&&state.randomSeed&&guest.taste&&!listing.consignment&&!hasCardEstimate(card)
  let quote=listing.basePrice,appraisal=listing.basePrice
  if(card){
    const {score,factor}=judgeCard(state,guest,card)
    // Without a shop estimate, price only what this visitor noticed. A
    // perfect raw card can earn a premium during negotiation, not up front.
    quote=useGuestEstimate?rawCardQuoteAtScore(card,state,score):recommendedCardQuote(card,state)
    appraisal=useGuestEstimate&&score<=9?quote:marketValue({...card,authenticity:undefined},state)*factor
  }
  const reference=Math.min(listing.price,quote)
  const reputationBonus=customerReputationEffect(ownerOf(state).reputation)*buyer.perReputation
  const rate=buyer.ceilingBase+guest.insight*buyer.perInsight+reputationBonus+greedAdjustment(guest)
  // A favorable inspection can earn a premium, but a low hidden grade must
  // not collapse the bid. Rapport still helps even at the minimum rate.
  const fair=reference*(Math.max(buyer.minimumOffer,rate+buyer.negotiationMargin)+negotiationRapport)
  const willing=Math.max(appraisal*(rate+negotiationRapport),fair)*collectorMultiplier(guest,listing.card)
  // Match the +10% shortcut at half-yuan boundaries (625 × 1.10 → 688).
  const ceiling=Math.min(budget,Math.max(Math.ceil(reference*buyer.minimumOffer),Math.round(willing+1e-9)))
  const target=listing.consignment?listing.price:Math.round(reference*(useGuestEstimate?buyer.uninspectedOffer:buyer.initialOffer))
  return {offer:Math.min(target,ceiling),ceiling}
}

export function listingCeiling(state:GameState,guest:QueuedCustomer,listing:Listing,rapport=0) {
  return buyerPrices(state,guest,listing,rapport).ceiling
}
function eligibleShelves(state:GameState,guest:QueuedCustomer) {
  const active=guest as CounterCustomer
  return shoppingShelves(state).filter(l=>!l.consignment||
    active.stage==='negotiating'&&active.listingId===l.id||
    listingCeiling(state,guest,l)>=consignmentBasePrice(l))
}

const stockUnits = (listing: Listing) => listing.kind === 'card' ? 1 : listing.quantity

/** Only customers who have reached a counter hold stock; waiting wish lists do not. */
export function reservedShoppingUnits(state: GameState, listingId: string, exceptGuest?: string) {
  const r = state.reception
  if (!r) return 0
  const guests = [r.active, r.retail, ...r.queue.filter(g => g.basketReady), ...(r.retailQueue ?? []).filter(g => g.basketReady)]
  return guests.reduce((count, g) => {
    if (!g || g.id === exceptGuest || g.kind !== 'buy') return count
    if (g.items) return count + g.items.filter(i => i.status === 'pending' && i.listingId === listingId).length
    const counter = g as CounterCustomer
    return count + Number(counter.stage !== 'resolved' && counter.listingId === listingId)
  }, 0)
}

export function syncGradedListings(state: GameState): GameState {
  let changed = false
  const listings = state.listings.map(l => {
    if (!(l.card?.grade||l.card?.fakeSlab) || l.consignment || isSalePaused(l)) return l
    const reserved = state.reception?.day === state.day && reservedShoppingUnits(state, l.id) > 0
    const next = priceGradedListing(l, state, reserved)
    if (next !== l) changed = true
    return next
  })
  return changed ? { ...state, listings } : state
}

export function shoppingMustWait(state: GameState, guest: QueuedCustomer) {
  if (guest.kind !== 'buy') return false
  const shelves = eligibleShelves(state,guest).filter(l => l.price <= (guest.wallet ?? Infinity))
  return shelves.length > 0 && shelves.every(l => stockUnits(l) <= reservedShoppingUnits(state, l.id, guest.id))
}

/** Reserve stock and the full listed cost of pending items against this customer's remaining cash. */
export function prepareShoppingBasket(state: GameState, guest: QueuedCustomer): QueuedCustomer {
  if (guest.kind !== 'buy'||guest.wish&&!guest.items?.length) return guest
  const seed = Math.floor(gameRandom(state,`basket:${state.day}:${guest.id}`)()*0x100000000)
  const shelves = eligibleShelves(state,guest)
  const remaining = new Map(shelves.map(l => [l.id, Math.max(0, stockUnits(l) - reservedShoppingUnits(state, l.id, guest.id))]))
  const available = shelves.filter(l => remaining.get(l.id)! > 0)
  if(guest.id===OPENING_COLLECTOR&&!guest.items?.length){
    const first=openingBasket(state,guest,available)
    if(first)return first
  }
  const favorites = available.filter(l => collectorLikes(guest, l.card))
  const ordinary = available.filter(l => !favorites.includes(l))
  const rotated = (list: Listing[]) => list.length ? [...list.slice(seed % list.length), ...list.slice(0, seed % list.length)] : []
  const preferred=rotated(favorites)
  if((state.premises?.tier??1)>=5)preferred.sort((a,b)=>Number(!!(b.card?.grade||b.card?.fakeSlab))-Number(!!(a.card?.grade||a.card?.fakeSlab)))
  const choices = [...preferred, ...rotated(ordinary)]
  const original = guest.items?.length ? guest.items : Array.from({ length: 2 + seed % 3 }, (_, i): CounterItem => ({ id: `${guest.id}-${i}`, status: 'pending' }))
  // Claim every still-valid wish before replacing unavailable ones, so replacements cannot steal a later item.
  const held = new Map<number, Listing>()
  let budget = guest.wallet ?? Infinity
  original.forEach((item, i) => {
    const listing = item.status === 'pending' ? shelves.find(l => l.id === item.listingId && remaining.get(l.id)! > 0 && l.price <= budget) : undefined
    if (listing) { held.set(i, listing); remaining.set(listing.id, remaining.get(listing.id)! - 1); budget -= listing.price }
  })
  const items = original.flatMap((item, i) => {
    if (item.status !== 'pending') return [item]
    const listing = held.get(i) ?? choices.find(l => remaining.get(l.id)! > 0 && l.price <= budget)
    if (!listing) return []
    if (!held.has(i)) { remaining.set(listing.id, remaining.get(listing.id)! - 1); budget -= listing.price }
    return [item.listingId === listing.id && item.card?.uid === listing.card?.uid ? item : { ...item, listingId: listing.id, card: listing.card }]
  })
  return guest.basketReady && items.length === guest.items?.length && items.every((item, i) => item === guest.items![i]) ? guest : { ...guest, basketReady: true, items }
}

/** Empty shelves pause a buyer before settlement; reservations are a separate checkout wait. */
export function buyerNeedsStock(state: GameState, guest?: QueuedCustomer): boolean {
  return !!guest && guest.kind==='buy' && (guest as CounterCustomer).stage!=='resolved' && shoppingShelves(state).length===0
}

export function waitingStockBuyer(state: GameState): QueuedCustomer | undefined {
  const r=state.reception
  if(!r||r.day!==state.day)return
  return [r.active,r.retail,r.active?.stage==='resolved'||!r.active?r.queue[0]:undefined,!r.retail||r.retail.stage==='resolved'?r.retailQueue?.[0]:undefined].find(g=>buyerNeedsStock(state,g))
}

function wishFor(state:GameState,guest:QueuedCustomer,card:NonNullable<Listing['card']>,kind:NonNullable<QueuedCustomer['wish']>['kind']){
  if(kind==='set')return {kind,key:card.setId,label:displaySetName(card.setName)+' 系列'}
  if(kind==='score'){
    const score=judgeCard(state,guest,card).score
    return {kind,key:String(score),label:score+' 分'}
  }
  if(kind==='pokemon'){
    const [name]=cardPokemonNames(card)
    if(name)return {kind,key:name,label:name}
    kind='rarity'
  }
  const rarity=cardRarityLabel(card)
  return {kind,key:rarity,label:rarity+' 稀有度'}
}
export function recommendationChoices(s:GameState,g:QueuedCustomer){
  return eligibleShelves(s,g).filter(l=>(!l.consignment||listingCeiling(s,g,l)>=consignmentBasePrice(l))&&l.price<=(g.wallet??0)&&!reservedShoppingUnits(s,l.id,g.id)
    &&matchesCustomerWish(s,g,l.card!))
}

export function matchesCustomerWish(s:GameState,g:QueuedCustomer,card:OwnedCard){
  return !g.wish||(g.wish.kind==='pokemon'?cardPokemonNames(card).includes(g.wish.key):wishFor(s,g,card,g.wish.kind).key===g.wish.key)
}
export function askForAdvice(s:GameState,g:QueuedCustomer):CounterCustomer{
  const choices=recommendationChoices(s,g)
  const rng=gameRandom(s,'wish:'+g.id)
  const stocked=choices[Math.floor(rng()*choices.length)]?.card
  const spare=stocked?[]:s.cards.filter(c=>recommendedCardQuote(c,s)<=(g.wallet??0))
  const card=stocked??spare[Math.floor(rng()*spare.length)]
  const kind=(['rarity','set','score','pokemon'] as const)[Math.floor(rng()*4)]
  const wish=g.wish??(card?wishFor(s,g,card,kind):{kind:'rarity' as const,key:'C',label:'C 稀有度'})
  return {...g,listingId:undefined,itemIndex:undefined,finalOffer:undefined,playerOffer:undefined,wish,items:[],basketReady:true,stage:'arriving',attempts:0,rapport:0,chatted:false,offer:0,
    message:counterStory.advice(wish.label,g.wallet??0)}
}
