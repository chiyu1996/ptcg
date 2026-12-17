import {validBank} from './banking'
import { registerPrints } from './collectors'
import { validSupply } from './supply'
import { validAchievements } from './achievements'
import { createGame } from './engine'
import { validAgencyScore } from './grading-instrument'
import type { GameState, OwnedCard } from './types'
import { conditionOf, isCardCondition } from './condition'
import { CUSTOMERS } from './customers'
import { agencyFor, validBusinessState, validCardBusiness } from './business'
import { LEVEL_THRESHOLDS } from './progression'
import { validFinance } from './accounting'
import { syncFinance, validPriceHistory } from './finance'
import { retireMerchandise } from './retire-merchandise'
import { newOwner, validOwner } from './owner'
import { refreshShoppingReception, validReception } from './reception'
import { packProgressionOf, validPackProgression } from './pack-catalog'
import { validStaff } from './staff'
import { repairBlindTier, validBlindPool } from './after-hours'
import { assignTrainerRoster, TRAINER_SPRITES } from './trainer-roster'
import { repriceSave } from './reprice-save'
import { repricePackStock } from './reprice-pack-stock'
import { consignmentBasePrice } from './consignment'
import { syncResidentVisits, validResident } from './resident'
import { migrateCustomerPsychology } from './customer-psychology'
import { validCost } from './cost-basis'
import { validWeeklyAuction } from './weekly-auction'
import { validPremises } from './shop-tiers'
import { validCertificates } from './industry'

export const SAVE_KEY = 'pokemart-save-v1'

function nonNegative(n: unknown) { return typeof n === 'number' && Number.isFinite(n) && n >= 0 }
export function validateSave(value: unknown): value is GameState {
  if (!value || typeof value !== 'object') return false
  const s = value as GameState
  if(s.discoveries!==undefined&&(!Array.isArray(s.discoveries)||new Set(s.discoveries).size!==s.discoveries.length||
    !s.discoveries.every(k=>typeof k==='string'&&k.startsWith('ja:')&&k.length<=300)))return false
  if(s.certificateArchive!==undefined&&!validCertificates(s.certificateArchive,s.day))return false
  if(s.dailyBulkSales!==undefined&&(!s.dailyBulkSales||Array.isArray(s.dailyBulkSales)||!Number.isSafeInteger(s.dailyBulkSales.units)||s.dailyBulkSales.units<0||!Number.isSafeInteger(s.dailyBulkSales.revenue)||s.dailyBulkSales.revenue<s.dailyBulkSales.units||s.dailyBulkSales.revenue>s.dailyBulkSales.units*999999||s.dailyBulkSales.revenue>s.revenue))return false
  if(!validBank(s))return false
  if(s.achievements!==undefined&&!validAchievements(s.achievements,s.day))return false
  if(s.gradingInstrument!==undefined&&typeof s.gradingInstrument!=='boolean')return false
  if(s.randomSeed!==undefined&&(typeof s.randomSeed!=='string'||!s.randomSeed||s.randomSeed.length>100))return false
  if(s.appraisalLessonDay!==undefined&&(!Number.isSafeInteger(s.appraisalLessonDay)||s.appraisalLessonDay<1||s.appraisalLessonDay>s.day))return false
  if(s.businessClosedDay!==undefined&&(!Number.isSafeInteger(s.businessClosedDay)||s.businessClosedDay<1||s.businessClosedDay>s.day))return false
  if(s.businessOpenedDay!==undefined&&(!Number.isSafeInteger(s.businessOpenedDay)||s.businessOpenedDay<0||s.businessOpenedDay>s.day))return false
  if(s.pendingDayReport!==undefined&&(!Number.isSafeInteger(s.pendingDayReport)||s.pendingDayReport<1||s.pendingDayReport!==s.day-1||!Array.isArray(s.history)||!s.history.some(r=>r?.day===s.pendingDayReport)))return false
  if (s.version !== 1 || !nonNegative(s.cash) || !nonNegative(s.revenue) || !nonNegative(s.xp) || !Number.isSafeInteger(s.day) || s.day < 1 || !nonNegative(s.packsOpened)) return false
  if (!s.stock || typeof s.stock !== 'object' || !Array.isArray(s.cards) || !Array.isArray(s.listings) || !Array.isArray(s.gradingJobs) || !Array.isArray(s.ledger) || !Array.isArray(s.history) || !Array.isArray(s.processed)) return false
  if(s.trainerCursor!==undefined&&(!Number.isSafeInteger(s.trainerCursor)||s.trainerCursor<0||s.trainerCursor>=TRAINER_SPRITES.length))return false
  if(s.afterHoursVisit!==undefined&&(!s.afterHoursVisit||!Number.isSafeInteger(s.afterHoursVisit.day)||s.afterHoursVisit.day<1||s.afterHoursVisit.day>s.day||!['auction','blind'].includes(s.afterHoursVisit.activity)))return false
  const validCard = (c: GameState['cards'][number]) => !!c && typeof c.uid === 'string' && typeof c.name === 'string' && typeof c.image === 'string' && typeof c.id === 'string' && typeof c.localId === 'string' && typeof c.setId === 'string' && ['ja', 'zh-tw'].includes(c.language) && nonNegative(c.value) && (c.grade===undefined||Number.isFinite(c.grade)&&c.grade>=1&&c.grade<=10) && (c.condition === undefined || isCardCondition(c.condition)) && (c.gradingRule === undefined || c.gradingRule === 'condition-v1') && validCardBusiness(c) && (c.costBasis===undefined||validCost(c.costBasis))
  if (s.business!==undefined&&!validBusinessState(s.business,validCard))return false
  if(s.weeklyAuction!==undefined&&!validWeeklyAuction(s.weeklyAuction,s.day,validCard))return false
  if (s.packProgression !== undefined && !validPackProgression(s.packProgression)) return false
  if(!validSupply(s)||(s.collectorAccess!==undefined&&typeof s.collectorAccess!=='boolean'))return false
  if(s.resident!==undefined&&!validResident(s.resident,s.day))return false
  if(s.premises!==undefined&&!validPremises(s.premises,s.day))return false
  if(s.owner!==undefined&&!validOwner(s.owner,s.day)||s.reception!==undefined&&!validReception(s.reception,s,validCard))return false
  if(s.staff!==undefined&&!validStaff(s.staff,s.day)||s.blindPool!==undefined&&!validBlindPool(s.blindPool,validCard,s.day))return false
  if(s.confiscated!==undefined&&(!Array.isArray(s.confiscated)||s.confiscated.length>100||!s.confiscated.every(c=>c&&typeof c.uid==='string'&&typeof c.name==='string'&&!!agencyFor(c.agency)&&Number.isSafeInteger(c.day)&&c.day>=1&&c.day<=s.day)))return false
  if (s.finance!==undefined&&!validFinance(s.finance,s.day))return false
  const activeCards=[...s.cards,...s.listings.flatMap(l=>l?.card?[l.card]:[]),...s.gradingJobs.flatMap(j=>j?.card?[j.card]:[]),...(s.business?.offers??[]).flatMap(o=>o.status==='open'?[o.card]:[]),...(s.business?.auction?.status==='active'?s.business.auction.cards:[]),...(s.blindPool?.cards??[]).filter(c=>!s.blindPool!.drawn.includes(c.uid)),...(s.weeklyAuction?.lots.filter(l=>l.status==='queued'||l.status==='active').map(l=>l.card)??[])]
  if(s.pickup!==undefined){
    const o=s.pickup
    if(!o||!validCard(o.card)||o.card.grade!==undefined||o.card.authenticity?.assessment!=='genuine'||o.card.authenticity.counterfeit||
      !Number.isInteger(o.customer)||!CUSTOMERS[o.customer]||!Number.isSafeInteger(o.price)||o.price<1||o.price>1_000_000||
      o.day!==((s.businessOpenedDay??s.day)===s.day?s.day+1:s.day))return false
    activeCards.push(o.card)
  }
  if(new Set(activeCards.map(c=>c?.uid)).size!==activeCards.length)return false
  if(!activeCards.every(c=>c && (c.priceHistory===undefined||validPriceHistory(c.priceHistory))))return false
  const stocks = Object.values(s.stock)
  if([...stocks,...s.listings].some(p=>p?.unitCost!==undefined&&!validCost(p.unitCost)))return false
  if (s.customerVisits !== undefined && (!Array.isArray(s.customerVisits) || s.customerVisits.length > 1000 || new Set(s.customerVisits.map(v => v?.id)).size !== s.customerVisits.length || !s.customerVisits.every(v => v && typeof v.id === 'string' && typeof v.listingId === 'string' && typeof v.name === 'string' && Number.isInteger(v.customer) && !!CUSTOMERS[v.customer] && typeof v.purchased === 'boolean' && nonNegative(v.amount) && (v.purchased || v.amount === 0) && Number.isSafeInteger(v.limit) && v.limit > 0 && v.limit <= 2 + LEVEL_THRESHOLDS.length * 2))) return false
  return stocks.every(p => p && typeof p.id === 'string' && typeof p.name === 'string' && ['pack', 'sleeves', 'box', 'mat'].includes(p.kind) && Number.isSafeInteger(p.quantity) && p.quantity >= 0 && (p.freePacks===undefined||Number.isSafeInteger(p.freePacks)&&p.freePacks>=0&&p.freePacks<=p.quantity) && nonNegative(p.cost) && nonNegative(p.basePrice)) &&
    s.cards.every(validCard) && s.listings.every(l => l && typeof l.id === 'string' && typeof l.name === 'string' && Number.isSafeInteger(l.quantity) && l.quantity > 0 && nonNegative(l.price) && nonNegative(l.basePrice) && (!l.consignment||l.kind==='card'&&l.quantity===1&&typeof l.consignment.owner==='string'&&l.consignment.commission===.2&&Number.isSafeInteger(l.consignment.expiresDay)&&l.consignment.expiresDay>=1&&(l.consignment.agreedPrice===undefined||Number.isSafeInteger(l.consignment.agreedPrice)&&l.consignment.agreedPrice>=1&&l.consignment.agreedPrice<=1_000_000&&l.price>=l.consignment.agreedPrice)) && (l.kind === 'product' ? !!s.stock[l.productId!] : l.kind === 'card' && validCard(l.card!))) &&
    s.gradingJobs.every(j => j && validCard(j.card) && Number.isSafeInteger(j.dueDay) && Number.isFinite(j.grade)&&j.grade>=1&&j.grade<=10 && (j.agency===undefined||!!agencyFor(j.agency)) && (j.fee===undefined||nonNegative(j.fee)) && (j.estimate===undefined||validAgencyScore(j.estimate,j.agency)) && (j.rejected===undefined||typeof j.rejected==='boolean')) &&
    s.history.every(h => h && nonNegative(h.revenue) && nonNegative(h.units) && nonNegative(h.customers)) &&
    s.ledger.every(l => l && typeof l.text === 'string' && typeof l.amount === 'number' && Number.isFinite(l.amount)) &&
    s.processed.every(id => typeof id === 'string')
}

function migrateSave(parsed:GameState):{state:GameState;warning?:string} {
      let migrated = false
      const restore = (card: OwnedCard): OwnedCard => {
        if (card.condition) return card
        migrated = true
        return { ...card, condition: conditionOf(card) }
      }
      const state: GameState = { ...parsed,owner:parsed.owner??newOwner(), packProgression: packProgressionOf(parsed),
        cards: parsed.cards.map(restore),
        listings: parsed.listings.map(l => ({...l,...(l.card?{card:restore(l.card)}:{}),...(l.consignment?{consignment:{...l.consignment,agreedPrice:consignmentBasePrice(l)}}:{})})),
        gradingJobs: parsed.gradingJobs.map(j => ({ ...j, card:restore(j.card) })),
      }
      const retired=retireMerchandise(registerPrints(state,[
        ...state.cards,...state.listings.flatMap(l=>l.card&&!l.consignment?[l.card]:[]),
        ...state.gradingJobs.map(j=>j.card),...(state.pickup?[state.pickup.card]:[]),
        ...(state.weeklyAuction?.lots.filter(l=>l.status==='queued'||l.status==='active').map(l=>l.card)??[])
      ]))
      const packs=repricePackStock(retired)
      const repriced=repriceSave(packs.state)
      if(repriced.state.blindPool)repriced.state={...repriced.state,blindPool:repairBlindTier(repriced.state.blindPool)}
      const warning=[...(migrated?['已为旧收藏建立固定品相；已完成的历史评级保持原结果。']:[]),...(repriced.changed?['单卡定价已在稀有度与人气规则上加入系列加成；现金、成交记录与已约定售价保留。']:[]),...(packs.changed?['卡包进货价已更新，原有库存和历史收支保留。']:[]),...(state.listings.some(l=>l.kind==='product'&&state.stock[l.productId!]?.kind==='pack')?['在售卡包已退回开包库存。']:[]),...(Object.values(state.stock).some(p=>p.kind!=='pack')?['周边售卖已取消，库存与在架周边已按进货价退回资金，不计营业额或经验。']:[])].join(' ')
      return { state:assignTrainerRoster(refreshShoppingReception(migrateCustomerPsychology(syncFinance(syncResidentVisits(repriced.state,repriced.state))))), ...(warning?{warning}:{}) }
}

/** Validate and migrate an uploaded save before touching the current shop. */
export function parseSave(raw:string) {
  const parsed:unknown=JSON.parse(raw)
  if(!validateSave(parsed))throw new Error('存档格式不兼容或数据不完整，当前小店未改变。')
  return migrateSave(parsed)
}

export function importSave(raw:string,previous:GameState) {
  const result=parseSave(raw)
  // Keep one recoverable copy; a failed backup must never overwrite the shop.
  localStorage.setItem(`${SAVE_KEY}-before-import`,JSON.stringify(previous))
  localStorage.setItem(SAVE_KEY,JSON.stringify(result.state))
  return result
}

export function readSave(): { state: GameState; warning?: string; canSave?: boolean } {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(SAVE_KEY)
    if (!raw) return { state: createGame() }
    const parsed: unknown = JSON.parse(raw)
    if (validateSave(parsed)) return migrateSave(parsed)
    localStorage.setItem(`${SAVE_KEY}-recovery`, raw)
    return { state: createGame(), warning: '存档资料异常，已保留原档备份并建立新店铺。' }
  } catch {
    if (raw) {
      try {
        localStorage.setItem(`${SAVE_KEY}-recovery`, raw)
        return { state: createGame(), warning: '存档格式异常，已保留原始资料备份并建立新店铺。' }
      } catch {
        return { state: createGame(), canSave: false, warning: '原始存档无法备份，已暂停自动储存以保护资料。请汇出目前进度，或在设定重新开始。' }
      }
    }
    return { state: createGame(), warning: '无法读取本机存档，请检查浏览器储存空间。' }
  }
}
