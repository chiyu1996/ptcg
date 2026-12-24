import { counterStory } from './story/counter'
import { directSaleChance } from './trading'
import {dailyTradeTotals} from './statistics'
import {sellBulk} from './bulk-sale'
import {displayName} from '../lib/locale'
import { collectEmergencyLoan, coverShortfall, dueLoan, isBankrupt } from './emergency-loan'
import { GRADING_FEES, gradingSurcharge, postalRate } from './agency-pricing'
import { packProduct, packSize, STARTER_SET } from './catalog'
import type { CollectorOffer, GameAction, GameState, GradingJob, LedgerEntry, Listing, OwnedCard } from './types'
import { inspectPackCards, recordInspection } from './inspection-record'
import { conditionOf } from './condition'
import { GRADING_INSTRUMENT, instrumentUnlocked } from './grading-instrument'
import { CUSTOMERS } from './customers'
import { GRADING_JOB_LIMIT, levelOf, unlockLevel, gradingUnlocked } from './progression'
import { canPlaceInCabinet, isSalePaused } from './sale-cabinet'
import { cabinetPages, cabinetPositions, isCabinetLayout } from './cabinet-layout'
import { shopTier } from './shop-tiers'
import { gradingPause, syncCertificates } from './industry'
import { ownPackCard, gradedCardValue } from './valuation'
import { PRICING_REVISION } from './market-prices'
import { agencyFor, agencyGrade, estimatedAgencyGrade, businessReducer, counterfeitDetectionChance, detectionChance, listingValue, marketValue } from './business'
import { recordFinance } from './accounting'
import { getFinanceDays, syncFinance } from './finance'
import { newAchievements, recordMilestones, recordSale } from './achievements'
import { collectorOffer, collectorProfile, collectorReview, ensureCollectorOrders, expireCollectorOrders, pickupQuote, registerPrints, stockBatch } from './collectors'
import { peerReducer } from './peer-supply'
import { deliverOrders, orderBoxes, preparePeer, supplyOf } from './supply'
import { retireMerchandise } from './retire-merchandise'
import { newOwner, ownerOf } from './owner'
import { receptionReducer, tradeRevision } from './reception'
import { canBuyPack, canOpenPack, CURATED_PACKS, packProgressionOf } from './pack-catalog'
import { commissionReducer, returnCommissions } from './commissions'
import { confirmOwnedCard, displayGrade, isFraud, knownFraud } from './authenticity'
import { afterHoursReducer } from './after-hours'
import { nightActivity, nightFinished } from './after-hours-visit'
import { openingSupport, STARTER_VALUE_FLOOR } from './pack-support'
import { validTreasurePacks } from './pull-rates'
import { reservedShoppingUnits, syncGradedListings } from './shopping'
import { priceGradedListing, recommendedCardQuote } from './counter-pricing'
import { merchandisingReducer } from './merchandising'
import { consignmentBasePrice, consignmentReceipt, consignmentSettlement } from './consignment'
import { lenderVisit, requiredVisit, residentReducer, syncResidentVisits } from './resident'
import { addCardCost, allocateCardCosts, blendedCost } from './cost-basis'
import { closeWeeklyDay, weeklyAuctionReducer } from './weekly-auction'
import { premisesReducer } from './premises'
import { BOX_PACKS, BOX_SIZE, seededAction, seedHash } from './random'
import { queueNewUnlockGuides } from './unlocks'
export { GRADING_JOB_LIMIT, LEVEL_NAMES, LEVEL_THRESHOLDS, levelOf, unlockLevel, shelfCapacity, gradingUnlocked } from './progression'
export { cardValue, ownCard, ownPackCard } from './valuation'
export { drawPack, drawSealedPack, drawPackOpening } from './pull-rates'

export const GRADING_FEE = GRADING_FEES.CCIC
const LEGACY_GRADING_FEE = 180
const validQty = (n: number) => Number.isSafeInteger(n) && n > 0 && n <= 999
const validPrice = (n: number) => Number.isSafeInteger(n) && n > 0 && n <= 1_000_000
const clampRoll = (n: number) => Number.isFinite(n) ? Math.max(0, Math.min(.999999, n)) : .5

export function visitsRemaining(state: GameState, listing: Listing) {
  if ((state.customerVisits?.length ?? 0) >= 1000) return 0
  const visits = (state.customerVisits ?? []).filter(v => v.listingId === listing.id)
  const limit = visits[0]?.limit ?? Math.min(listing.quantity, 2 + levelOf(state) * 2)
  return Math.max(0, limit - visits.length)
}

export function createGame(): GameState {
  const pack = packProduct(STARTER_SET)
  return syncFinance({
    version: 1, cash: 2000, day: 1, businessOpenedDay:0, xp: 0, legacyUnlockLevel: 1, revenue: 0, packsOpened: 0, packProgression: { unlocked: 1 }, premises:{tier:1,movedDay:1},
    supply:{introduced:false,ordered:0,orders:[]},
    stock: Object.fromEntries([
      { ...pack, quantity: 2*BOX_PACKS, freePacks:2*BOX_PACKS, unitCost: 0 },
    ].map(p => [p.id, p])),
    cards: [],
    listings: [], achievements:newAchievements(),
    gradingJobs: [], ledger: [], history: [], processed: [], owner:newOwner(), resident:{lastRentDay:0,introducedLevel:1,debt:0,visits:[]},
  })
}

function record(state: GameState, actionId: string, entries: Omit<LedgerEntry, 'id' | 'day'>[]): Pick<GameState, 'ledger' | 'processed' | 'finance'> {
  const added = entries.map((e, i) => ({ ...e, id: `${actionId}-${i}`, day: state.day }))
  return {
    ledger: [...added, ...state.ledger].slice(0, 100),
    finance: recordFinance(state, added),
    processed: [...state.processed, actionId].slice(-500),
  }
}

function settleCollectorDebt(state:GameState):GameState {
  const board=state.collectorBoard,debt=board?.debt??0
  if(!board||debt<=0||state.cash<=0)return state
  const paid=Math.min(debt,state.cash)
  return {...state,cash:state.cash-paid,collectorBoard:{...board,debt:debt-paid}}
}

function applyCollectorReviews(state:GameState,entries:Omit<LedgerEntry,'id'|'day'>[]):GameState {
  const board=state.collectorBoard,audits=board?.audits??[]
  const due=audits.filter(review=>review.reviewDay<=state.day)
  if(!board||!due.length)return state
  let cash=state.cash,debt=board.debt??0,expense=0,rewardsLeft=3,penaltyLeft=5
  for(const review of due){
    const name=displayName(review.cardName,review.language)
    if(review.reputationReward>0&&rewardsLeft>0){
      const reward=Math.min(rewardsLeft,review.reputationReward)
      rewardsLeft-=reward
      entries.push({text:`收卡委托复核 · ${name} · 品相检查准确 · 声望 +${reward}`,amount:0,kind:'incident'})
    }
    if(review.clawback>0){
      const applied=Math.min(cash,review.clawback),shortage=review.clawback-applied
      cash-=applied;debt+=shortage;expense+=review.clawback
      const penalty=Math.min(penaltyLeft,review.reputationPenalty)
      penaltyLeft-=penalty
      const missed=Math.max(0,review.reportedScore-review.actualScore)
      entries.push({amount:-review.clawback,kind:'collector-review',
        text:`收卡委托复核 · ${name} · 检查 ${review.reportedScore} 分，实际 ${review.actualScore} 分${missed?`，少看 ${missed} 分`:''} · 退还差价 ¥${review.clawback} · 声望 −${penalty}${shortage?` · 现金不足，记欠款 ¥${shortage}`:''}`})
    }
  }
  const reward=3-rewardsLeft,penalty=5-penaltyLeft
  const reputation=Math.max(0,ownerOf(state).reputation-penalty+reward)
  return {...state,cash,xp:Math.max(0,state.xp-expense),revenue:Math.max(0,state.revenue-expense),
    owner:{...ownerOf(state),reputation},
    collectorBoard:{...board,audits:audits.filter(review=>review.reviewDay>state.day),debt}}
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  if (isBankrupt(state) && action.type !== 'RESET') return state
  if(action.type==='ANSWER_BEGINNER_GUIDE'){
    if(state.beginnerGuide!=='pending')return state
    return {...state,beginnerGuide:action.enabled?'enabled':'disabled'}
  }
  if(action.type==='START_BEGINNER_GUIDE'){
    if(state.beginnerGuide!=='enabled')return state
    return {...state,beginnerGuide:'active'}
  }
  if(action.type==='COMPLETE_BEGINNER_GUIDE'){
    if(state.beginnerGuide!=='enabled'&&state.beginnerGuide!=='active')return state
    return {...state,beginnerGuide:'completed'}
  }
  if(action.type==='DISMISS_UNLOCK_GUIDE'){
    if(!action.id||state.processed.includes(action.id)||!state.pendingUnlockGuides?.includes(action.guide))return state
    return {...state,pendingUnlockGuides:state.pendingUnlockGuides.filter(id=>id!==action.guide),processed:[...state.processed,action.id].slice(-500)}
  }
  if(action.type==='COMPLETE_ACCUSATION_GUIDE'){
    if(!action.id||state.processed.includes(action.id)||state.accusationGuideSeen)return state
    return {...state,accusationGuideSeen:true,processed:[...state.processed,action.id].slice(-500)}
  }
  if(action.type==='COMPLETE_AFTER_HOURS_TOUR'){
    if(!action.id||state.processed.includes(action.id)||state.afterHoursTourSeen)return state
    return {...state,afterHoursTourSeen:true,processed:[...state.processed,action.id].slice(-500)}
  }
  if (nightFinished(state) && action.type !== 'NEXT_DAY' && action.type !== 'RESET') return state
  if (action.type === 'ARRANGE_CABINET') {
    if (!action.id || state.processed.includes(action.id) ||
        !isCabinetLayout(state.listings, shopTier(state).cabinet, action.positions)) return state
    return { ...state, cabinetLayout: action.positions, processed: [...state.processed, action.id].slice(-500) }
  }
  if(action.type==='CHECKOUT_BASKET'){
    const guest=state.reception?.active
    if(!guest||!action.id||state.processed.includes(action.id)||action.expectedTrade!==tradeRevision(guest))return state
    const basket=quickBasket(state,action.id)
    return basket&&basket.total===action.total?basket.next:state
  }
  const reduced = reduceGame(state, action)
  // A leading bid is binding even if the player leaves the hall to shop.
  const auction = reduced.business?.auction
  if (auction?.session && auction.leader === 'player' && auction.session.calls < 3 &&
      reduced.cash < auction.currentBid && reduced.cash < state.cash) return state
  const result = reduced.day>state.day ? returnCommissions(reduced) : reduced
  const settled = result.day>state.day?deliverOrders(result):
    action.type==='PREPARE_BUSINESS'&&result.business?.day===state.day&&state.business?.day!==state.day?preparePeer(result):result
  // A card held during a price update keeps its ticket until the customer releases it.
  const syncPrices = settled.day !== state.day || (settled.reception !== state.reception &&
    settled.listings.some(l => l.priceMode === 'auto' && l.price !== l.basePrice))
  const priced = syncPrices ? syncGradedListings(settled) : settled
  const next = priced.cards!==state.cards ? registerPrints(priced,priced.cards) : priced
  if (next === state) return state
  const covered = coverShortfall(next)
  const updated = queueNewUnlockGuides(state,syncFinance(syncResidentVisits(state,action.type==='RESET'?covered:syncCertificates(state,recordMilestones(state,covered,action.type)))))
  // Preserve manual positions through sales, restocking and shop upgrades.
  if (updated.cabinetLayout && (updated.listings !== state.listings || updated.premises !== state.premises)) {
    const pages = cabinetPages(updated.listings, shopTier(updated).cabinet, updated.cabinetLayout)
    return { ...updated, cabinetLayout: cabinetPositions(pages) }
  }
  return updated
}

/** Use the same per-card settlement for the quote and the commit, including the remaining wallet. */
export function quickBasket(state:GameState,id='preview-basket'){
  const guest=state.reception?.active
  if(guest?.kind!=='buy'||guest.stage!=='negotiating'||guest.wish)return
  const items=guest.items?.filter(item=>item.status==='pending')
  if(!items||items.length<2||items.length>4)return
  let next=state
  for(const [index,item] of items.entries()){
    const listing=state.listings.find(l=>l.id===item.listingId)
    const card=listing?.card
    if(!listing||listing.consignment||!card||displayGrade(card)!==undefined||card.authenticity?.assessment!=='genuine'||
      card.authenticity.counterfeit||listing.price>30||marketValue(card,state)>30)return
    if(index)next=gameReducer(next,{type:'NEXT_CARD',id:id+'-advance-'+index})
    const current=next.reception?.active
    if(current?.stage!=='negotiating'||current.listingId!==item.listingId)return
    next=gameReducer(next,{type:'COUNTER_ACCEPT',id:index===items.length-1?id:id+'-sale-'+index})
    if(next.reception?.active?.result!=='sold')return
  }
  return {next,count:items.length,total:next.cash-state.cash}
}

// Leaving the room cannot cancel a leading offer. An unstarted consignment
// returns to the album, while a live sale finishes with the same bidder limits.
function settleNight(state:GameState,id:string) {
  let closing = state
  for(let i=0;i<3;i++){
    const a=closing.business?.auction
    if(!a?.session || a.session.calls===3 || a.leader!=='player')break
    closing=businessReducer(closing,{type:'AUCTION_TICK',auctionId:a.id,step:a.session.step,id:`${id}-hammer-${i}`}) ?? closing
  }
  return closeWeeklyDay(closing)
}

function reduceGame(state: GameState, requested: GameAction): GameState {
  const action=seededAction(state,requested)
  if (action.type === 'RESET') return createGame()
  if (!action.id || state.processed.includes(action.id)) return state
  if(action.type==='EXIT_AFTER_HOURS'){
    if(!nightActivity(state))return state
    return afterHoursReducer(settleNight(state,action.id),action) ?? state
  }
  const peer=peerReducer(state,action)
  if(peer!==undefined)return peer
  if (action.type === 'RECORD_CARD_DEFECTS') return recordInspection(state,action.uid,action.ids)
  if(action.type==='COLLECT_LOAN')return lenderVisit(state)?.due ? collectEmergencyLoan(state) : state
  if(action.type==='COVER_RENT' && (!lenderVisit(state)||dueLoan(state)))return state
  const premises=premisesReducer(state,action)
  if(premises!==undefined)return premises
  const weekly=weeklyAuctionReducer(state,action)
  if(weekly!==undefined)return weekly
  const resident=residentReducer(state,action)
  if(resident!==undefined)return resident
  const shelves=merchandisingReducer(state,action)
  if(shelves!==undefined)return shelves
  if(action.type==='COMMISSION')return commissionReducer(state,action)??state
  const market=afterHoursReducer(state,action)
  if(market!==undefined)return market
  const received=receptionReducer(state,action)
  if(received!==undefined)return received
  const expanded = businessReducer(state, action)
  if (expanded !== undefined) return expanded
  switch (action.type) {
    case 'ACK_GRADING_REVIEW': {
      if (state.pendingDayReport !== undefined || typeof state.gradingReview !== 'object' || state.gradingReview.uid !== action.uid) return state
      return {...state, gradingReview:'seen'}
    }
    case 'DISMISS_DAY_REPORT': {
      if(state.pendingDayReport!==action.day)return state
      return {...state,pendingDayReport:undefined,...record(state,action.id,[])}
    }
    case 'START_BUSINESS': {
      if (state.pendingDayReport!==undefined || state.businessOpenedDay === undefined || state.businessOpenedDay === state.day || state.reception?.day !== state.day || state.business?.day !== state.day) return state
      const board=state.collectorBoard
      const due=(board?.pending??[]).filter(order=>order.day<=state.day)
      const entries:Omit<LedgerEntry,'id'|'day'>[]=[]
      let opened:GameState={...state,businessOpenedDay:state.day,
        ...(board?{collectorBoard:{...board,pending:board.pending.filter(order=>order.day>state.day)}}:{})}
      if(due.length){
        entries.push(...due.map(order=>({
          text:`网上委托到账 · ${order.kind==='daily'?'临时委托':'周委托'} · ${collectorProfile(order.collector).name} 购买 ${displayName(order.card.name,order.card.language)}`,
          amount:order.price,kind:'sale' as const,
        })))
        for(const order of due){
          opened=recordSale({...opened,cash:opened.cash+order.price,xp:opened.xp+order.price,
            revenue:opened.revenue+order.price},order.price,order.card)
        }
      }
      opened=settleCollectorDebt(opened)
      opened=applyCollectorReviews(opened,entries)
      opened=ensureCollectorOrders(opened)
      return {...opened,...record(opened,action.id,entries)}
    }
    case 'BOOK_PICKUP': {
      if((state.businessOpenedDay!==undefined&&state.businessOpenedDay!==state.day)||state.businessClosedDay===state.day)return state
      const board=state.collectorBoard,order=collectorOffer(state,action.offerId)
      if(!board||!order||order.claimedDay!==undefined)return state
      const card=state.cards.find(c=>c.uid===action.uid)
      const quote=card&&pickupQuote(state,card,order.id)
      if(!card||!quote||quote.price!==action.price)return state
      const review=collectorReview(state,card,quote.price,order)
      const update=(orders:CollectorOffer[])=>orders.map(item=>item.id===order.id?{...item,claimedDay:state.day}:item)
      const settled=recordSale({...state,collectorBoard:{...board,daily:update(board.daily),weekly:update(board.weekly),
          audits:[...(board.audits??[]),...(review?[review]:[])]},
        cards:state.cards.filter(c=>c.uid!==card.uid),cash:state.cash+quote.price,xp:state.xp+quote.price,revenue:state.revenue+quote.price},
        quote.price,card)
      const label=order.kind==='daily'?'临时委托':'周委托'
      return {...settleCollectorDebt(settled),...record(state,action.id,[{
        text:`网上委托结算 · ${label} · ${collectorProfile(order.collector).name} 购买 ${displayName(card.name,card.language)}`,
        amount:quote.price,kind:'sale',
      }])}
    }
    case 'CANCEL_PICKUP': {
      const board=state.collectorBoard,payment=board?.pending.find(order=>order.card.uid===action.uid)
      if(!board||!payment||payment.submittedDay!==state.day||payment.day!==state.day+1||state.businessClosedDay===state.day)return state
      const release=(orders:CollectorOffer[])=>orders.map(item=>item.id===payment.offerId?{...item,claimedDay:undefined}:item)
      return {...state,collectorBoard:{...board,daily:release(board.daily),weekly:release(board.weekly),
        pending:board.pending.filter(item=>item.card.uid!==action.uid)},cards:[...state.cards,payment.card],...record(state,action.id,[])}
    }
    case 'STOCK_CARDS': {
      const stocked=stockBatch(state,action.uids,action.id)
      return stocked?{...stocked,...record(state,action.id,[])}:state
    }
    case 'CLOSE_BUSINESS': {
      if(state.businessClosedDay===state.day||state.reception?.day!==state.day||requiredVisit(state))return state
      const r=state.reception
      if(state.resident?.debt){
        const paid=residentReducer(state,{type:'PAY_RENT',id:action.id+'-rent'})
        if(!paid||paid.resident?.debt)return state
        state=paid
      }
      const closeGuest=(g:NonNullable<typeof r.active>)=>({...g,stage:'resolved' as const,result:g.stage==='resolved'?g.result:'declined' as const,message:counterStory.leave.closed,items:g.items?.map(i=>i.status==='pending'?{...i,status:'declined' as const}:i)})
      return {...state,businessClosedDay:state.day,reception:{...r,active:undefined,retail:undefined,queue:[],retailQueue:[],completed:[...r.completed,...(r.active?[closeGuest(r.active)]:[])],retailCompleted:[...(r.retailCompleted??[]),...(r.retail?[closeGuest(r.retail)]:[])]},business:state.business?{...state.business,offers:state.business.offers.map(o=>o.status==='open'?{...o,status:'declined' as const}:o)}:undefined,...record(state,action.id,[])}
    }
    case 'RETIRE_MERCHANDISE': return retireMerchandise(state)
    case 'UNLOCK_PACK': {
      if(!supplyOf(state).introduced)return state
      const progress = packProgressionOf(state)
      const next = CURATED_PACKS[progress.unlocked]
      if (!next || action.setId !== next.id || state.cash < next.unlockCost) return state
      return { ...state, cash: state.cash - next.unlockCost,
        packProgression: { ...progress, unlocked: progress.unlocked + 1 },
        ...record(state, action.id, [{ text: `开放官方供货系列 · ${next.name}`, amount: -next.unlockCost, kind: 'unlock' }]),
      }
    }
    case 'ORDER_BOXES': {
      const placed=orderBoxes(state,action.setId,action.boxes)
      if(!placed)return state
      const {pack,order,supply}=placed
      return {...state,supply,cash:state.cash-order.total,...record(state,action.id,[
        {kind:'purchase',text:`电话预订 ${pack.name} ×${order.boxes} 盒 · 第 ${state.day+1} 天送达`,amount:-order.total}
      ])}
    }
    case 'BUY': {
      // Legacy unseeded single-pack commands are not a live shop supply channel.
      if(state.supply||state.randomSeed)return state
      if (!canBuyPack(state, action.product)) return state
      const p = packProduct({ id: action.product.setId!, language: action.product.language!, name: action.product.name, image: action.product.image, cardCount: 0, source: 'curated' })
      if (!validQty(action.quantity) || !validPrice(p.cost) || !validPrice(p.basePrice) || !p.id || !p.name || p.kind!=='pack') return state
      if (p.kind === 'pack' && (!p.setId || !['ja', 'zh-tw'].includes(p.language ?? ''))) return state
      const freePacks=Math.min(state.stock[p.id]?.quantity??0,state.stock[p.id]?.freePacks??0)
      const total = p.cost * action.quantity
      if (state.cash < total) return state
      return { ...state, cash: state.cash - total,
        stock: { ...state.stock, [p.id]: { ...p, freePacks, quantity: (state.stock[p.id]?.quantity ?? 0) + action.quantity, unitCost: blendedCost(state.stock[p.id]?.unitCost,Math.max(0,(state.stock[p.id]?.quantity??0)-freePacks),p.cost,action.quantity) } },
        ...record(state, action.id, [{ text: `进货 ${p.name} ×${action.quantity}`, amount: -total, kind: 'purchase' }]),
      }
    }
    case 'INSPECT_PACK_CARDS': {
      const inspection=inspectPackCards(state,action.uids,action.total)
      if (!inspection) return state
      return { ...state,...inspection,...record(state,action.id,[
        {kind:'open',text:`开包品相鉴定 · ${action.uids.length} 张`,amount:-action.total},
      ]) }
    }
    case 'OPEN': {
      const p = state.stock[action.productId]
      if (!p || p.kind !== 'pack' || !validQty(action.packs) || (action.packs > 5 && action.packs!==BOX_PACKS) || p.quantity < action.packs) return state
      if (!canOpenPack(state, p)) return state
      const box=action.packs===BOX_PACKS, size=box?BOX_SIZE:packSize(p.setId!)
      if (box&&!action.pool?.length || action.cards.length !== size * action.packs || action.cards.some(c => !c.id || !c.image || c.language !== p.language || c.setId.toUpperCase() !== p.setId!.toUpperCase())) return state
      if (action.treasurePacks !== undefined && !validTreasurePacks(action.treasurePacks, action.packs, action.cards, size)) return state
      const cards: OwnedCard[] = action.cards.map((c, i) => {
        const uid=state.randomSeed?`pack-${seedHash(state.randomSeed)}-${state.packsOpened+Math.floor(i/size)}-${i%size}`:`${action.id}-${i}`
        return {...ownPackCard(c,uid,state.day), openingBatch:state.packsOpened+action.packs}
      })
      const support=box?{amount:0,coveredPacks:0}:openingSupport(state,p,action.cards,action.packs)
      const free=Math.min(p.freePacks??0,action.packs)
      const cost=p.unitCost===undefined?undefined:Math.max(0,p.unitCost*(action.packs-free)-support.amount)
      const treasureCount = action.treasurePacks?.length ?? 0
      const entries:Omit<LedgerEntry,'id'|'day'>[]=[{text:`拆开 ${p.name} ×${action.packs}，获得 ${cards.length} 张卡牌${treasureCount ? ` · 发现 ${treasureCount} 个宝藏包` : ''}`,amount:0,kind:'open'}]
      if(support.amount)entries.push({text:`新手开包补贴 · ${support.coveredPacks} 包${p.name} · 基础估值不足进货价 ${STARTER_VALUE_FLOOR*100}% 的差额`,amount:support.amount,kind:'support'})
      return { ...state, cash:state.cash+support.amount, packsOpened: state.packsOpened + action.packs,
        stock: { ...state.stock, [p.id]: { ...p, freePacks:Math.max(0,(p.freePacks??0)-free), quantity: p.quantity - action.packs } },
        cards: [...state.cards, ...(box?cards.map(c=>({...c,costBasis:cost===undefined?undefined:cost/cards.length})):allocateCardCosts(cards,cost))],
        ...record(state, action.id, entries),
      }
    }
    case 'LIST_PRODUCT': return state // Legacy command. Sealed packs are for opening only.
    case 'SELL_LOW_CARDS': {
      const sale=sellBulk(state,action.limit,action.uids,action.includeUnchecked,action.total)
      if(!sale)return state
      const {next,revenue,units,caught}=sale
      const text='一键出售 '+units+' 张单卡'+(caught?' · '+caught+' 张假卡被识破，退回卡册':'')
      return {...next,...record(state,action.id,[{kind:'sale',amount:revenue,text}])}
    }
    case 'LIST_CARD': {
      const c = state.cards.find(c => c.uid === action.uid)
      if (!c || !validPrice(action.price) || !canPlaceInCabinet(state,!!displayGrade(c))) return state
      const listing: Listing = {
        id: action.id, kind: 'card', card: c, name: c.name, quantity: 1, price: action.price, image: c.image,
        basePrice: marketValue(c,state),
        ...(displayGrade(c) ? { priceMode:'auto' as const } : {}),
        ...(knownFraud(c)?{counterfeitRiskAccepted:true as const}:{})
      }
      return { ...state, cards: state.cards.filter(card => card.uid !== c.uid),
        listings: [...state.listings, priceGradedListing(listing,state)],
        ...record(state, action.id, []),
      }
    }
    case 'UNLIST': {
      const l = state.listings.find(l => l.id === action.listingId)
      if (!l || reservedShoppingUnits(state, l.id) > 0) return state
      if (l.consignment) return { ...state, listings: state.listings.filter(x=>x.id!==l.id), ...record(state,action.id,[{kind:'consignment',amount:0,text:`取消寄售，${displayName(l.name)} 已归还 ${l.consignment.owner}`}]) }
      if (l.kind === 'product' && !state.stock[l.productId!]) return state
      return { ...state, listings: state.listings.filter(x => x.id !== l.id),
        cards: l.card ? [...state.cards, l.card] : state.cards,
        stock: l.kind === 'product' ? { ...state.stock, [l.productId!]: { ...state.stock[l.productId!], quantity: state.stock[l.productId!].quantity + l.quantity, unitCost:blendedCost(state.stock[l.productId!].unitCost,state.stock[l.productId!].quantity,l.unitCost,l.quantity) } } : state.stock,
        ...record(state, action.id, []),
      }
    }
    case 'REPRICE': {
      const listing=state.listings.find(l=>l.id===action.listingId)
      if (!listing?.card || isSalePaused(listing) || reservedShoppingUnits(state,listing.id)>0) return state
      if (!validPrice(action.price) || listing.consignment && action.price < consignmentBasePrice(listing)) return state
      const updated = { ...listing, price: action.price }
      if (listing.consignment) updated.consignment = { ...listing.consignment, agreedPrice:consignmentBasePrice(listing) }
      else if (displayGrade(listing.card)) {
        updated.basePrice = recommendedCardQuote(listing.card,state)
        updated.priceMode = action.price === updated.basePrice ? 'auto' : 'manual'
      }
      return { ...state, listings: state.listings.map(l => l === listing ? updated : l), ...record(state, action.id, []) }
    }
    case 'CLAIM_GRADE': {
      const job = state.gradingJobs.find(j => j.card.uid === action.uid)
      if (!job?.balanceDue || job.dueDay > state.day || !job.card.grade || job.rejected || state.cash < job.balanceDue) return state
      const balance = job.balanceDue
      const history = job.card.gradingHistory!
      const last = history.at(-1)!
      const card = addCardCost({...job.card, gradingHistory:[...history.slice(0,-1), {...last, fee:last.fee + balance}]}, balance)
      return { ...state, cash:state.cash - balance, gradingJobs:state.gradingJobs.filter(j=>j!==job), cards:[...state.cards,card],
        ...record(state,action.id,[{kind:'grading',amount:-balance,text:`${job.agency} 评级补差 · 领取 ${displayName(card.name)} ${card.grade} 分`}]) }
    }
    case 'BUY_GRADING_INSTRUMENT': {
      if (state.gradingInstrument || !instrumentUnlocked(state) || state.cash < GRADING_INSTRUMENT.price) return state
      return { ...state, gradingInstrument:true, cash:state.cash-GRADING_INSTRUMENT.price,
        ...record(state, action.id, [{kind:'grading',text:'购置品相评级仪',amount:-GRADING_INSTRUMENT.price}]) }
    }
    case 'GRADE': {
      const provider=agencyFor(action.agency)
      const agency=provider&&{...provider,...postalRate(provider.id,action.speed)}
      if(agency&&action.speed!=='fast'&&gradingPause(state,agency.id))return state
      if (!agency || action.roll!==undefined&&!Number.isFinite(action.roll) || !gradingUnlocked(state) || unlockLevel(state)<agency.level || state.cash < agency.fee || state.gradingJobs.length >= GRADING_JOB_LIMIT) return state
      const card = state.cards.find(c => c.uid === action.uid && !displayGrade(c))
      if (!card) return state
      const assessment = action.assessment
      let estimate: number | undefined
      if (assessment?.method === 'manual' && Array.isArray(assessment.inspectedFaces) && assessment.inspectedFaces.includes('front') && assessment.inspectedFaces.includes('back')) {
        estimate = estimatedAgencyGrade(card)
      } else if (assessment?.method !== 'instrument' || !state.gradingInstrument || !instrumentUnlocked(state)) {
        return state
      }
      const condition = conditionOf(card)
      const grade = agencyGrade(card,agency.id,state)
      // Freeze discoveries at mailing time, even if a card is inspected in transit.
      const missed = estimate !== undefined && !state.gradingReview
        ? condition.defects.filter(mark=>!card.inspectedDefectIds?.includes(mark.id)).map(mark=>mark.id)
        : []
      const submittedCard = assessment.method==='instrument'
        ? {...card,inspectedDefectIds:condition.defects.map(mark=>mark.id)}
        : card
      const rejected=(action.roll===undefined ? .5 : clampRoll(action.roll))<Math.max(counterfeitDetectionChance(card),detectionChance(card,agency.id))
      return { ...state, cash: state.cash - agency.fee, cards: state.cards.filter(c => c.uid !== card.uid),
        gradingJobs: [...state.gradingJobs, { id: action.id, card: { ...addCardCost(submittedCard,agency.fee), condition }, dueDay: state.day + agency.days, grade,agency:agency.id,rejected,fee:agency.fee,tieredFee:true,...(estimate!==undefined?{estimate}:{}),...(missed.length?{missedDefectIds:missed}:{}) }],
        ...record(state, action.id, [{ text: `送评 ${displayName(card.name)} · ${agency.id} · 第 ${state.day+agency.days} 天返回`, amount: -agency.fee, kind: 'grading' }]),
      }
    }
    case 'CUSTOMER_VISIT': {
      if(state.reception)return state
      const listing = state.listings.find(l => l.id === action.listingId)
      const visits = state.customerVisits ?? []
      if (!listing || listing.kind!=='card'||!listing.card || isSalePaused(listing) || listing.consignment && listing.consignment.expiresDay<state.day || !Number.isInteger(action.customer) || !CUSTOMERS[action.customer] || visits.some(v => v.id === action.id) || !visitsRemaining(state, listing)) return state
      const earlier = visits.find(v => v.listingId === listing.id)
      const limit = earlier?.limit ?? Math.min(listing.quantity, 2 + levelOf(state) * 2)
      const ratio = listing.price / listingValue(listing,state)
      const chance = directSaleChance(ratio,levelOf(state))
      const purchased = !isFraud(listing.card) && clampRoll(action.roll) < chance
      const amount = purchased ? listing.consignment ? consignmentSettlement(listing).shopIncome : listing.price : 0
      return { ...state, cash: state.cash + amount, revenue: state.revenue + amount, xp: state.xp + amount,
        listings: purchased ? state.listings.flatMap(l => l.id !== listing.id ? [l] : l.quantity > 1 ? [{ ...l, quantity: l.quantity - 1 }] : []) : state.listings,
        customerVisits: [...visits, { id: action.id, listingId: listing.id, customer: action.customer, name: listing.name, purchased, amount, limit }],
        ...record(state, action.id, purchased ? [{ text: listing.consignment ? `寄售 ${displayName(listing.name)} · ${consignmentReceipt(listing,listing.price)}` : `${CUSTOMERS[action.customer].name} 购买 ${displayName(listing.name)} ×1`, amount, kind: listing.consignment?'consignment':'sale' }] : []),
      }
    }
    case 'NEXT_DAY': {
      if((state.pickup&&state.pickup.day<=state.day)||state.collectorBoard?.pending.some(order=>order.day<=state.day))return state
      if(dueLoan(state)||(state.randomSeed&&state.businessClosedDay!==state.day))return state
      let settled = settleNight(settleCollectorDebt(state),action.id)
      const totals = dailyTradeTotals(settled)
      const sold: Omit<LedgerEntry, 'id' | 'day'>[] = []
      const returned = state.gradingJobs.filter(j => !j.balanceDue && j.dueDay <= state.day + 1)
      const gradingJobs: GradingJob[] = state.gradingJobs.filter(j => j.balanceDue || j.dueDay > state.day + 1)
      const firstMiss = returned.find(job=>!job.rejected && job.missedDefectIds?.length)
      const gradingReview = state.gradingReview ?? (firstMiss?.missedDefectIds
        ? {uid:firstMiss.card.uid, missedDefectIds:firstMiss.missedDefectIds}
        : undefined)
      const confiscated=returned.filter(j=>j.rejected&&j.card.authenticity?.counterfeit)
      const graded: OwnedCard[] = []
      for (const j of returned) {
        if (confiscated.includes(j)) continue
        const condition = conditionOf(j.card)
        const agency=agencyFor(j.agency)!,grade=j.grade,fee=j.fee??LEGACY_GRADING_FEE
        const fake=!!j.card.authenticity?.counterfeit
        const gradingHistory=[...(j.card.gradingHistory??[]),{agency:agency.id,day:state.day+1,fee,status:j.rejected?'rejected' as const:'graded' as const,...(j.estimate!==undefined?{estimate:j.estimate}:{}),...(j.rejected?{reason:fake?'counterfeit' as const:'restored' as const}:{grade})}].slice(-30)
        if (j.rejected) {
          graded.push({...j.card,condition,gradingHistory})
          continue
        }
        // Freeze the quote at return, without temporary market events or a second express premium.
        const value = gradedCardValue(j.card,grade,agency.id)
        const balanceDue = j.tieredFee ? gradingSurcharge(agency.id,value) : 0
        const card: OwnedCard = { ...confirmOwnedCard(j.card), condition, grade, gradingAgency:agency.id, gradingHistory,
          gradingRule:'condition-v1', value, pricingRevision:PRICING_REVISION,
          ...(fake?{authenticity:{...j.card.authenticity!,certified:true,assessment:'genuine' as const}}:{}) }
        if (balanceDue) {
          gradingJobs.push({...j,card,balanceDue,returnValue:value})
          sold.push({text:`${displayName(card.name)} · ${agency.id} ${grade} 分 · 待补 ¥${balanceDue} 领取`,amount:0,kind:'grading'})
        } else graded.push(card)
      }
      for (const c of graded) sold.push({ text: c.grade ? `${displayName(c.name)} · ${c.gradingAgency} 评级完成 · ${c.grade} 分` : `${displayName(c.name)} 被识别${c.authenticity?.counterfeit?'为假卡':'有修复痕迹'}，拒绝评级，原卡退回；评级费不退`, amount: 0, kind: 'grading' })
      for(const j of confiscated)sold.push({text:`${displayName(j.card.name)} · ${j.agency??'CCIC'} 识别为假卡，卡片和评级费均被没收`,amount:0,kind:'grading'})
      const expired=settled.listings.filter(l=>l.consignment&&l.consignment.expiresDay<state.day+1)
      settled=syncFinance(settled)
      const collectorBoard=settled.collectorBoard&&expireCollectorOrders(settled,state.day).collectorBoard
      for(const l of expired)sold.push({text:`${displayName(l.name)} 寄售到期，已归还 ${l.consignment!.owner}`,amount:0,kind:'consignment'})
      return { ...settled, day: state.day + 1, businessOpenedDay:state.day, businessClosedDay:undefined, pendingDayReport:state.day, dailyBulkSales:undefined, customerVisits: [], reception:undefined,owner:{...ownerOf(settled),stamina:100,rests:0},
        ...(collectorBoard?{collectorBoard}:{}),
        listings:settled.listings.filter(l=>!expired.some(e=>e.id===l.id)),
        gradingReview, cards: [...settled.cards, ...graded], gradingJobs,
        confiscated:[...(state.confiscated??[]),...confiscated.map(j=>({uid:j.card.uid,name:j.card.name,agency:j.agency??'CCIC' as const,day:state.day+1}))].slice(-100),
        history: [...state.history, { day: state.day, ...totals, graded: returned.filter(j=>!j.rejected).length, rejected: returned.filter(j=>j.rejected).length, expenses: getFinanceDays(settled).find(d=>d.day===state.day)!.expenses }].slice(-60),
        ...record(settled, action.id, sold),
      }
    }
  }
  return state
}
