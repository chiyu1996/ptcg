import {dailyTradeTotals} from './statistics'
import {sellBulk} from './bulk-sale'
import {displayName} from '../lib/locale'
import { bankingAction,settleBank } from './banking'
import { postalRate } from './agency-pricing'
import { packProduct, packSize, STARTER_SET } from './catalog'
import type { GameAction, GameState, LedgerEntry, Listing, OwnedCard } from './types'
import { recordInspection } from './inspection-record'
import { conditionOf } from './condition'
import { GRADING_INSTRUMENT, instrumentUnlocked } from './grading-instrument'
import { CUSTOMERS } from './customers'
import { levelOf, gradingUnlocked } from './progression'
import { canPlaceInCabinet } from './sale-cabinet'
import { gradingPause, syncCertificates } from './industry'
import { ownPackCard, gradedCardValue } from './valuation'
import { PRICING_REVISION } from './market-prices'
import { agencyFor, agencyGrade, estimatedAgencyGrade, businessReducer, counterfeitDetectionChance, detectionChance, listingValue, marketValue } from './business'
import { recordFinance } from './accounting'
import { getFinanceDays, syncFinance } from './finance'
import { newAchievements, recordMilestones, recordSale } from './achievements'
import { COLLECTOR_FEE, pickupQuote, registerPrints, stockBatch } from './collectors'
import { peerReducer } from './peer-supply'
import { deliverOrders, orderBoxes, preparePeer, supplyOf } from './supply'
import { retireMerchandise } from './retire-merchandise'
import { newOwner, ownerOf } from './owner'
import { receptionReducer, tradeRevision } from './reception'
import { canBuyPack, canOpenPack, CURATED_PACKS, packProgressionOf } from './pack-catalog'
import { staffReducer } from './staff'
import { afterHoursReducer } from './after-hours'
import { openingSupport } from './pack-support'
import { validTreasurePacks } from './pull-rates'
import { reservedShoppingUnits } from './shopping'
import { merchandisingReducer } from './merchandising'
import { consignmentBasePrice, consignmentReceipt, consignmentSettlement } from './consignment'
import { residentReducer, syncResidentVisits } from './resident'
import { addCardCost, allocateCardCosts, blendedCost } from './cost-basis'
import { closeWeeklyDay, weeklyAuctionReducer } from './weekly-auction'
import { premisesReducer } from './premises'
import { BOX_PACKS, BOX_SIZE, seededAction, seedHash } from './random'
export { LEVEL_NAMES, LEVEL_THRESHOLDS, levelOf, shelfCapacity, gradingUnlocked } from './progression'
export { cardValue, ownCard, ownPackCard } from './valuation'
export { drawPack, drawSealedPack, drawPackOpening } from './pull-rates'

export const GRADING_FEE = 180
const validQty = (n: number) => Number.isSafeInteger(n) && n > 0 && n <= 999
const validPrice = (n: number) => Number.isSafeInteger(n) && n > 0 && n <= 1_000_000
const clampRoll = (n: number) => Number.isFinite(n) ? Math.max(0, Math.min(.999999, n)) : .5

export function visitsRemaining(state: GameState, listing: Listing) {
  if ((state.customerVisits?.length ?? 0) >= 1000) return 0
  const visits = (state.customerVisits ?? []).filter(v => v.listingId === listing.id)
  const limit = visits[0]?.limit ?? Math.min(listing.quantity, 2 + levelOf(state.xp) * 2)
  return Math.max(0, limit - visits.length)
}

export function createGame(): GameState {
  const pack = packProduct(STARTER_SET)
  return syncFinance({
    version: 1, cash: 5000, day: 1, businessOpenedDay:0, xp: 0, revenue: 0, packsOpened: 0, packProgression: { unlocked: 1 }, premises:{tier:1,movedDay:1},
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

export function gameReducer(state: GameState, action: GameAction): GameState {
  if(action.type==='CHECKOUT_BASKET'){
    const guest=state.reception?.active
    if(!guest||!action.id||state.processed.includes(action.id)||action.expectedTrade!==tradeRevision(guest))return state
    const basket=quickBasket(state,action.id)
    return basket&&basket.total===action.total?basket.next:state
  }
  const result = reduceGame(state, action)
  const settled = result.day>state.day?settleBank(deliverOrders(result)):
    action.type==='PREPARE_BUSINESS'&&result.business?.day===state.day&&state.business?.day!==state.day?preparePeer(result):result
  const next = settled.cards!==state.cards ? registerPrints(settled,settled.cards) : settled
  return next === state ? state : syncFinance(syncResidentVisits(state,action.type==='RESET'?next:syncCertificates(state,recordMilestones(state,next,action.type))))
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
    if(!listing||listing.consignment||!card||card.grade!==undefined||card.authenticity?.assessment!=='genuine'||
      card.authenticity.counterfeit||listing.price>30||marketValue(card,state)>30)return
    if(index)next=gameReducer(next,{type:'NEXT_CARD',id:id+'-advance-'+index})
    const current=next.reception?.active
    if(current?.stage!=='negotiating'||current.listingId!==item.listingId)return
    next=gameReducer(next,{type:'COUNTER_ACCEPT',id:index===items.length-1?id:id+'-sale-'+index})
    if(next.reception?.active?.result!=='sold')return
  }
  return {next,count:items.length,total:next.cash-state.cash}
}

function reduceGame(state: GameState, requested: GameAction): GameState {
  const action=seededAction(state,requested)
  if (action.type === 'RESET') return createGame()
  if (!action.id || state.processed.includes(action.id)) return state
  const peer=peerReducer(state,action)
  if(peer!==undefined)return peer
  if (action.type === 'RECORD_CARD_DEFECTS') return recordInspection(state,action.uid,action.ids)
  const bank=bankingAction(state,action)
  if(bank)return bank
  const premises=premisesReducer(state,action)
  if(premises!==undefined)return premises
  const weekly=weeklyAuctionReducer(state,action)
  if(weekly!==undefined)return weekly
  const resident=residentReducer(state,action)
  if(resident!==undefined)return resident
  const shelves=merchandisingReducer(state,action)
  if(shelves!==undefined)return shelves
  const employee=staffReducer(state,action)
  if(employee!==undefined)return employee
  const market=afterHoursReducer(state,action)
  if(market!==undefined)return market
  const received=receptionReducer(state,action)
  if(received!==undefined)return received
  const expanded = businessReducer(state, action)
  if (expanded !== undefined) return expanded
  switch (action.type) {
    case 'DISMISS_DAY_REPORT': {
      if(state.pendingDayReport!==action.day)return state
      return {...state,pendingDayReport:undefined,...record(state,action.id,[])}
    }
    case 'START_BUSINESS': {
      if (state.pendingDayReport!==undefined || state.businessOpenedDay === undefined || state.businessOpenedDay === state.day || state.reception?.day !== state.day || state.business?.day !== state.day) return state
      const order=state.pickup
      if(order?.day===state.day){
        const {card,customer,price}=order
        const text=`预约取卡 · ${CUSTOMERS[customer].name} 购买 ${displayName(card.name,card.language)}`
        const visit={id:action.id,listingId:'pickup-'+card.uid,customer,name:card.name,purchased:true,amount:price,limit:1}
        return recordSale({...state,businessOpenedDay:state.day,pickup:undefined,cash:state.cash+price,
          xp:state.xp+price,revenue:state.revenue+price,customerVisits:[...(state.customerVisits??[]),visit],
          ...record(state,action.id,[{text,amount:price,kind:'sale'}])},price,card)
      }
      return {...state, businessOpenedDay:state.day, ...record(state,action.id,[])}
    }
    case 'UNLOCK_COLLECTORS': {
      if(state.collectorAccess||state.cash<COLLECTOR_FEE)return state
      return {...state,collectorAccess:true,cash:state.cash-COLLECTOR_FEE,
        ...record(state,action.id,[{kind:'unlock',text:'开通收藏家预约',amount:-COLLECTOR_FEE}])}
    }
    case 'BOOK_PICKUP': {
      if(state.pickup||(state.businessOpenedDay!==undefined&&state.businessOpenedDay!==state.day)||state.businessClosedDay===state.day)return state
      const card=state.cards.find(c=>c.uid===action.uid)
      const quote=card&&pickupQuote(state,card)
      if(!card||!quote||quote.price!==action.price)return state
      return {...state,pickup:{card,customer:quote.customer,price:quote.price,day:state.day+1},
        cards:state.cards.filter(c=>c.uid!==card.uid),...record(state,action.id,[])}
    }
    case 'CANCEL_PICKUP': {
      const order=state.pickup
      if(!order||order.card.uid!==action.uid||order.day!==state.day+1||state.businessClosedDay===state.day)return state
      return {...state,pickup:undefined,cards:[...state.cards,order.card],...record(state,action.id,[])}
    }
    case 'STOCK_CARDS': {
      const stocked=stockBatch(state,action.uids,action.id)
      return stocked?{...stocked,...record(state,action.id,[])}:state
    }
    case 'CLOSE_BUSINESS': {
      if(state.businessClosedDay===state.day||state.reception?.day!==state.day)return state
      const r=state.reception
      const closeGuest=(g:NonNullable<typeof r.active>)=>({...g,stage:'resolved' as const,result:g.stage==='resolved'?g.result:'declined' as const,message:'小店已打烊。',items:g.items?.map(i=>i.status==='pending'?{...i,status:'declined' as const}:i)})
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
        ...record(state, action.id, [{ text: `官方供货服务升至 Lv.${progress.unlocked+1} · ${next.name}`, amount: -next.unlockCost, kind: 'unlock' }]),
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
    case 'OPEN': {
      const p = state.stock[action.productId]
      if (!p || p.kind !== 'pack' || !validQty(action.packs) || (action.packs > 5 && action.packs!==BOX_PACKS) || p.quantity < action.packs) return state
      if (!canOpenPack(state, p)) return state
      const box=action.packs===BOX_PACKS, size=box?BOX_SIZE:packSize(p.setId!)
      if (box&&!action.pool?.length || action.cards.length !== size * action.packs || action.cards.some(c => !c.id || !c.image || c.language !== p.language || c.setId.toUpperCase() !== p.setId!.toUpperCase())) return state
      if (action.treasurePacks !== undefined && !validTreasurePacks(action.treasurePacks, action.packs, action.cards, size)) return state
      const cards: OwnedCard[] = action.cards.map((c, i) => ownPackCard(c, state.randomSeed?`pack-${seedHash(state.randomSeed)}-${state.packsOpened+Math.floor(i/size)}-${i%size}`:`${action.id}-${i}`, state.day))
      const support=box?{amount:0,coveredPacks:0}:openingSupport(state,p,action.cards,action.packs)
      const free=Math.min(p.freePacks??0,action.packs)
      const cost=p.unitCost===undefined?undefined:Math.max(0,p.unitCost*(action.packs-free)-support.amount)
      const treasureCount = action.treasurePacks?.length ?? 0
      const entries:Omit<LedgerEntry,'id'|'day'>[]=[{text:`拆开 ${p.name} ×${action.packs}，获得 ${cards.length} 张卡牌${treasureCount ? ` · 发现 ${treasureCount} 个宝藏包` : ''}`,amount:0,kind:'open'}]
      if(support.amount)entries.push({text:`新手开包补贴 · ${support.coveredPacks} 包太晶庆典 ex · 基础估值不足进货价 80% 的差额`,amount:support.amount,kind:'support'})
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
      if (!c || !validPrice(action.price) || !canPlaceInCabinet(state,!!c.grade)) return state
      return { ...state, cards: state.cards.filter(card => card.uid !== c.uid),
        listings: [...state.listings, { id: action.id, kind: 'card', card: c, name: c.name, quantity: 1, price: action.price, basePrice: marketValue(c,state), image: c.image }],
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
      if (!validPrice(action.price) || !listing?.card || reservedShoppingUnits(state,listing.id)>0 || listing.consignment&&action.price<consignmentBasePrice(listing)) return state
      return { ...state, listings: state.listings.map(l => l.id === action.listingId ? { ...l, price: action.price, ...(l.consignment?{consignment:{...l.consignment,agreedPrice:consignmentBasePrice(l)}}:{}) } : l), ...record(state, action.id, []) }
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
      if (!agency || action.roll!==undefined&&!Number.isFinite(action.roll) || !gradingUnlocked(state) || levelOf(state.xp)<agency.level || state.cash < agency.fee || state.gradingJobs.length >= 3) return state
      const card = state.cards.find(c => c.uid === action.uid && !c.grade)
      if (!card) return state
      const assessment = action.assessment
      let estimate: number | undefined
      if (assessment?.method === 'manual' && Array.isArray(assessment.inspectedFaces) && assessment.inspectedFaces.includes('front') && assessment.inspectedFaces.includes('back')) {
        estimate = estimatedAgencyGrade(card,agency.id)
      } else if (assessment?.method !== 'instrument' || !state.gradingInstrument || !instrumentUnlocked(state)) {
        return state
      }
      const condition = conditionOf(card)
      const grade = agencyGrade(card,agency.id)
      const submittedCard = assessment.method==='instrument'
        ? {...card,inspectedDefectIds:condition.defects.map(mark=>mark.id)}
        : card
      const rejected=(action.roll===undefined ? .5 : clampRoll(action.roll))<Math.max(counterfeitDetectionChance(card),detectionChance(card,agency.id))
      return { ...state, cash: state.cash - agency.fee, cards: state.cards.filter(c => c.uid !== card.uid),
        gradingJobs: [...state.gradingJobs, { id: action.id, card: { ...addCardCost(submittedCard,agency.fee), condition }, dueDay: state.day + agency.days, grade,agency:agency.id,rejected,fee:agency.fee,...(estimate!==undefined?{estimate}:{}) }],
        ...record(state, action.id, [{ text: `送评 ${displayName(card.name)} · ${agency.id} · 第 ${state.day+agency.days} 天返回`, amount: -agency.fee, kind: 'grading' }]),
      }
    }
    case 'CUSTOMER_VISIT': {
      if(state.reception)return state
      const listing = state.listings.find(l => l.id === action.listingId)
      const visits = state.customerVisits ?? []
      if (!listing || listing.kind!=='card'||!listing.card || listing.consignment && listing.consignment.expiresDay<state.day || !Number.isInteger(action.customer) || !CUSTOMERS[action.customer] || visits.some(v => v.id === action.id) || !visitsRemaining(state, listing)) return state
      const earlier = visits.find(v => v.listingId === listing.id)
      const limit = earlier?.limit ?? Math.min(listing.quantity, 2 + levelOf(state.xp) * 2)
      const ratio = listing.price / listingValue(listing,state)
      const chance = Math.max(.01, Math.min(.96, .82 - (ratio - 1) * .7 + (levelOf(state.xp) - 1) * .025))
      const purchased = !listing.card?.authenticity?.counterfeit && clampRoll(action.roll) < chance
      const amount = purchased ? listing.consignment ? consignmentSettlement(listing).shopIncome : listing.price : 0
      return { ...state, cash: state.cash + amount, revenue: state.revenue + amount, xp: state.xp + amount,
        listings: purchased ? state.listings.flatMap(l => l.id !== listing.id ? [l] : l.quantity > 1 ? [{ ...l, quantity: l.quantity - 1 }] : []) : state.listings,
        customerVisits: [...visits, { id: action.id, listingId: listing.id, customer: action.customer, name: listing.name, purchased, amount, limit }],
        ...record(state, action.id, purchased ? [{ text: listing.consignment ? `寄售 ${displayName(listing.name)} · ${consignmentReceipt(listing,listing.price)}` : `${CUSTOMERS[action.customer].name} 购买 ${displayName(listing.name)} ×1`, amount, kind: listing.consignment?'consignment':'sale' }] : []),
      }
    }
    case 'NEXT_DAY': {
      if(state.pickup&&state.pickup.day<=state.day)return state
      if(state.randomSeed&&state.businessClosedDay!==state.day)return state
      let settled = closeWeeklyDay(state)
      const totals = dailyTradeTotals(settled)
      const sold: Omit<LedgerEntry, 'id' | 'day'>[] = []
      const returned = state.gradingJobs.filter(j => j.dueDay <= state.day + 1)
      const confiscated=returned.filter(j=>j.rejected&&j.card.authenticity?.counterfeit)
      const graded: OwnedCard[] = returned.filter(j=>!confiscated.includes(j)).map(j => {
        const condition = conditionOf(j.card)
        const agency=agencyFor(j.agency)!,grade=j.grade,fee=j.fee??GRADING_FEE
        const fake=!!j.card.authenticity?.counterfeit
        const gradingHistory=[...(j.card.gradingHistory??[]),{agency:agency.id,day:state.day+1,fee,status:j.rejected?'rejected' as const:'graded' as const,...(j.estimate!==undefined?{estimate:j.estimate}:{}),...(j.rejected?{reason:fake?'counterfeit' as const:'restored' as const}:{grade})}].slice(-30)
        if(j.rejected)return {...j.card,condition,gradingHistory,...(fake?{authenticity:{...j.card.authenticity!,assessment:'counterfeit' as const}}:{})}
        return { ...j.card, condition, grade, gradingAgency:agency.id,gradingHistory,gradingRule: 'condition-v1', value: gradedCardValue(j.card,grade,agency.id),pricingRevision:PRICING_REVISION,...(fake?{authenticity:{...j.card.authenticity!,certified:true,assessment:'genuine' as const}}:{}) }
      })
      for (const c of graded) sold.push({ text: c.grade ? `${displayName(c.name)} · ${c.gradingAgency} 评级完成 · ${c.grade} 分` : `${displayName(c.name)} 被识别${c.authenticity?.counterfeit?'为假卡':'有修复痕迹'}，拒绝评级，原卡退回；评级费不退`, amount: 0, kind: 'grading' })
      for(const j of confiscated)sold.push({text:`${displayName(j.card.name)} · ${j.agency??'CCIC'} 识别为假卡，卡片和评级费均被没收`,amount:0,kind:'grading'})
      const expired=settled.listings.filter(l=>l.consignment&&l.consignment.expiresDay<state.day+1)
      settled=syncFinance(settled)
      for(const l of expired)sold.push({text:`${displayName(l.name)} 寄售到期，已归还 ${l.consignment!.owner}`,amount:0,kind:'consignment'})
      return { ...settled, day: state.day + 1, businessOpenedDay:state.day, businessClosedDay:undefined, pendingDayReport:state.day, dailyBulkSales:undefined, customerVisits: [], reception:undefined,owner:{...ownerOf(settled),stamina:100,rests:0},
        listings:settled.listings.filter(l=>!expired.some(e=>e.id===l.id)),
        cards: [...settled.cards, ...graded], gradingJobs: state.gradingJobs.filter(j => j.dueDay > state.day + 1),
        confiscated:[...(state.confiscated??[]),...confiscated.map(j=>({uid:j.card.uid,name:j.card.name,agency:j.agency??'CCIC' as const,day:state.day+1}))].slice(-100),
        history: [...state.history, { day: state.day, ...totals, graded: graded.filter(c=>c.grade).length, rejected: graded.filter(c=>!c.grade).length+confiscated.length, expenses: getFinanceDays(settled).find(d=>d.day===state.day)!.expenses }].slice(-60),
        ...record(settled, action.id, sold),
      }
    }
  }
  return state
}
