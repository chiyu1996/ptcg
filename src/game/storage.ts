import {retireBank, validLegacyBank} from './legacy-bank'
import {validEmergencyLoans} from './emergency-loan'
import { DAILY_PREMIUMS, WEEKLY_PREMIUMS, ensureCollectorOrders, registerPrints } from './collectors'
import { validSupply } from './supply'
import { restoreAchievements, validAchievements } from './achievements'
import { createGame } from './engine'
import { validSavedEstimate } from './grading-instrument'
import { validGradingSurcharge } from './agency-pricing'
import type { CollectorAudit, CollectorOffer, CollectorPayment, GameState, GradingJob, OwnedCard } from './types'
import { conditionOf, isCardCondition } from './condition'
import { CUSTOMERS } from './customers'
import { agencyFor, validBusinessState, validCardBusiness } from './business'
import { LEVEL_THRESHOLDS, levelOf } from './progression'
import { validFinance } from './accounting'
import { syncFinance, validPriceHistory } from './finance'
import { retireMerchandise } from './retire-merchandise'
import { newOwner, validOwner } from './owner'
import { refreshShoppingReception, validReception } from './reception'
import { packProgressionOf, validPackProgression } from './pack-catalog'
import { validStaff, validShelfAutomation } from './staff'
import { validCommissions } from './commissions'
import { confirmOwnedCard, knownFraud, displayGrade } from './authenticity'
import { BLIND_AGENCIES, blindAgencyOf, repairBlindTier, validBlindPool } from './after-hours'
import { assignTrainerRoster, TRAINER_SPRITES } from './trainer-roster'
import { repriceSave } from './reprice-save'
import { repricePackStock } from './reprice-pack-stock'
import { consignmentBasePrice, validCommission } from './consignment'
import { syncResidentVisits, validResident } from './resident'
import { migrateCustomerPsychology } from './customer-psychology'
import { validCost } from './cost-basis'
import { migrateWeeklyAuction, validWeeklyAuction } from './weekly-auction'
import { isNightActivity } from './after-hours-visit'
import { shopTier, validPremises } from './shop-tiers'
import { isCabinetLayout } from './cabinet-layout'
import { validCertificates } from './industry'
import { UNLOCK_GUIDE_IDS } from './unlocks'

export const SAVE_KEY = 'pokemart-save-v1'

function nonNegative(n: unknown) { return typeof n === 'number' && Number.isFinite(n) && n >= 0 }
function validMissedMarks(card:OwnedCard,ids:string[]) {
  return Array.isArray(ids) && ids.length>0 && ids.length<=32 && new Set(ids).size===ids.length &&
    ids.every(id=>card.condition?.defects.some(mark=>mark.id===id))
}

function validGradingBalance(job:GradingJob, day:number) {
  if (job.tieredFee!==undefined && job.tieredFee!==true) return false
  if (job.balanceDue===undefined) return job.returnValue===undefined && !job.card.grade
  const last=job.card.gradingHistory?.at(-1)
  return job.tieredFee && !!job.agency && !job.rejected && job.dueDay<=day &&
    job.grade===job.card.grade && job.agency===job.card.gradingAgency &&
    last?.status==='graded' && last.grade===job.grade && last.agency===job.agency && last.fee===job.fee &&
    job.returnValue!==undefined && Number.isSafeInteger(job.returnValue) && job.returnValue>0 &&
    job.balanceDue>0 && validGradingSurcharge(job.agency,job.returnValue,job.balanceDue)
}

function validCollectorOffer(value:unknown,kind:'daily'|'weekly',day:number):value is CollectorOffer {
  if(!value||typeof value!=='object')return false
  const offer=value as CollectorOffer
  const premiums:readonly number[]=kind==='daily'?DAILY_PREMIUMS:WEEKLY_PREMIUMS
  return typeof offer.id==='string'&&offer.id.length>0&&offer.kind===kind&&
    Number.isSafeInteger(offer.collector)&&offer.collector>=0&&offer.collector<9&&
    Number.isSafeInteger(offer.request)&&offer.request>=0&&offer.request<3&&
    premiums.includes(offer.premiumPercent)&&offer.deadline>=day&&offer.deadline<=day+6&&
    (offer.claimedDay===undefined||Number.isSafeInteger(offer.claimedDay)&&offer.claimedDay>=1&&offer.claimedDay<=day)
}

function validCollectorPayment(value:unknown,validCard:(card:OwnedCard)=>boolean,day:number):value is CollectorPayment {
  if(!value||typeof value!=='object')return false
  const payment=value as CollectorPayment
  return typeof payment.offerId==='string'&&payment.offerId.length>0&&validCard(payment.card)&&
    payment.card.authenticity?.assessment==='genuine'&&!payment.card.authenticity.counterfeit&&!payment.card.fakeSlab&&
    Number.isSafeInteger(payment.collector)&&payment.collector>=0&&payment.collector<9&&
    Number.isSafeInteger(payment.price)&&payment.price>=1&&payment.price<=1_500_000&&
    ['daily','weekly'].includes(payment.kind)&&Number.isSafeInteger(payment.submittedDay)&&
    Number.isSafeInteger(payment.deadline)&&payment.deadline>=payment.submittedDay&&
    (payment.day===day||payment.day===day+1)&&payment.submittedDay===payment.day-1
}

function validCollectorAudit(value:unknown,day:number):value is CollectorAudit {
  if(!value||typeof value!=='object')return false
  const audit=value as CollectorAudit
  return typeof audit.id==='string'&&audit.id.length>0&&typeof audit.offerId==='string'&&audit.offerId.length>0&&
    ['daily','weekly'].includes(audit.kind)&&Number.isSafeInteger(audit.collector)&&audit.collector>=0&&audit.collector<9&&
    typeof audit.cardName==='string'&&audit.cardName.length>0&&['ja','zh-tw'].includes(audit.language)&&
    Number.isSafeInteger(audit.reviewDay)&&audit.reviewDay>=day&&audit.reviewDay<=day+1&&
    Number.isSafeInteger(audit.reportedScore)&&audit.reportedScore>=1&&audit.reportedScore<=10&&
    Number.isSafeInteger(audit.actualScore)&&audit.actualScore>=1&&audit.actualScore<=10&&
    Number.isSafeInteger(audit.paid)&&audit.paid>=1&&audit.paid<=1_500_000&&
    Number.isSafeInteger(audit.corrected)&&audit.corrected>=1&&audit.corrected<=1_500_000&&
    Number.isSafeInteger(audit.clawback)&&audit.clawback>=0&&audit.clawback<=audit.paid&&
    Number.isSafeInteger(audit.reputationPenalty)&&audit.reputationPenalty>=0&&audit.reputationPenalty<=3&&
    [0,1].includes(audit.reputationReward)&&(audit.clawback>0||audit.reputationReward===1)
}

export function validateSave(value: unknown): value is GameState {
  if (!value || typeof value !== 'object') return false
  const s = value as GameState
  if(s.discoveries!==undefined&&(!Array.isArray(s.discoveries)||new Set(s.discoveries).size!==s.discoveries.length||
    !s.discoveries.every(k=>typeof k==='string'&&k.startsWith('ja:')&&k.length<=300)))return false
  if(s.certificateArchive!==undefined&&!validCertificates(s.certificateArchive,s.day))return false
  if(s.dailyBulkSales!==undefined&&(!s.dailyBulkSales||Array.isArray(s.dailyBulkSales)||!Number.isSafeInteger(s.dailyBulkSales.units)||s.dailyBulkSales.units<0||!Number.isSafeInteger(s.dailyBulkSales.revenue)||s.dailyBulkSales.revenue<s.dailyBulkSales.units||s.dailyBulkSales.revenue>s.dailyBulkSales.units*999999||s.dailyBulkSales.revenue>s.revenue))return false
  if(!validLegacyBank(s)||!validEmergencyLoans(s))return false
  if(s.gradingInstrument!==undefined&&typeof s.gradingInstrument!=='boolean')return false
  if(s.randomSeed!==undefined&&(typeof s.randomSeed!=='string'||!s.randomSeed||s.randomSeed.length>100))return false
  if(s.beginnerGuide!==undefined&&!['pending','enabled','disabled','active','completed'].includes(s.beginnerGuide))return false
  if(s.accusationGuideSeen!==undefined&&typeof s.accusationGuideSeen!=='boolean')return false
  if(s.afterHoursTourSeen!==undefined&&typeof s.afterHoursTourSeen!=='boolean')return false
  if(s.pendingUnlockGuides!==undefined&&(!Array.isArray(s.pendingUnlockGuides)||s.pendingUnlockGuides.length>UNLOCK_GUIDE_IDS.length||
    new Set(s.pendingUnlockGuides).size!==s.pendingUnlockGuides.length||!s.pendingUnlockGuides.every(id=>UNLOCK_GUIDE_IDS.includes(id))))return false
  if(s.appraisalLessonDay!==undefined&&(!Number.isSafeInteger(s.appraisalLessonDay)||s.appraisalLessonDay<1||s.appraisalLessonDay>s.day))return false
  if(s.businessClosedDay!==undefined&&(!Number.isSafeInteger(s.businessClosedDay)||s.businessClosedDay<1||s.businessClosedDay>s.day))return false
  if(s.businessOpenedDay!==undefined&&(!Number.isSafeInteger(s.businessOpenedDay)||s.businessOpenedDay<0||s.businessOpenedDay>s.day))return false
  if(s.pendingDayReport!==undefined&&(!Number.isSafeInteger(s.pendingDayReport)||s.pendingDayReport<1||s.pendingDayReport!==s.day-1||!Array.isArray(s.history)||!s.history.some(r=>r?.day===s.pendingDayReport)))return false
  if (s.legacyUnlockLevel !== undefined && (!Number.isInteger(s.legacyUnlockLevel) || s.legacyUnlockLevel < 1 || s.legacyUnlockLevel > LEVEL_THRESHOLDS.length)) return false
  if (s.version !== 1 || !nonNegative(s.cash) || !nonNegative(s.revenue) || !nonNegative(s.xp) || !Number.isSafeInteger(s.day) || s.day < 1 || !nonNegative(s.packsOpened)) return false
  if(s.premises!==undefined&&!validPremises(s.premises,s.day))return false
  if (!s.stock || typeof s.stock !== 'object' || !Array.isArray(s.cards) || !Array.isArray(s.listings) || !Array.isArray(s.gradingJobs) || !Array.isArray(s.ledger) || !Array.isArray(s.history) || !Array.isArray(s.processed)) return false
  if(s.trainerCursor!==undefined&&(!Number.isSafeInteger(s.trainerCursor)||s.trainerCursor<0||s.trainerCursor>=TRAINER_SPRITES.length))return false
  const visit = s.afterHoursVisit
  if(visit!==undefined&&(!visit || !Number.isSafeInteger(visit.day) || visit.day < 1 || visit.day > s.day ||
    !isNightActivity(visit.activity) || (visit.closed !== undefined && typeof visit.closed !== 'boolean')))return false
  // An exited visit leaves only NEXT_DAY, which requires a closed shop and no overdue pickup.
  if(visit?.closed && visit.day===s.day && (s.businessClosedDay!==s.day || (s.pickup && s.pickup.day<=s.day)))return false
  const validCard = (c: GameState['cards'][number]) => !!c && typeof c.uid === 'string' && typeof c.name === 'string' && typeof c.image === 'string' && typeof c.id === 'string' && typeof c.localId === 'string' && typeof c.setId === 'string' && ['ja', 'zh-tw'].includes(c.language) && nonNegative(c.value) && (c.grade===undefined||Number.isFinite(c.grade)&&c.grade>=1&&c.grade<=10) && (c.condition === undefined || isCardCondition(c.condition)) && (c.gradingRule === undefined || c.gradingRule === 'condition-v1') && validCardBusiness(c) && (c.costBasis===undefined||validCost(c.costBasis))
  if(!validCommissions(s,validCard))return false
  if(s.shelves!==undefined&&!validShelfAutomation(s.shelves))return false
  if(s.shelfThreshold!==undefined&&(!Number.isSafeInteger(s.shelfThreshold)||s.shelfThreshold<1||s.shelfThreshold>1_000_000))return false
  if (s.business!==undefined&&!validBusinessState(s.business,validCard))return false
  if(s.weeklyAuction!==undefined&&!validWeeklyAuction(s.weeklyAuction,s.day,validCard))return false
  if (s.packProgression !== undefined && !validPackProgression(s.packProgression)) return false
  if(!validSupply(s))return false
  if(s.collectorBoard!==undefined){
    const board=s.collectorBoard
    if(!board||typeof board!=='object'||!Array.isArray(board.daily)||!Array.isArray(board.weekly)||!Array.isArray(board.pending)||
      board.daily.length>3||board.weekly.length>6||board.pending.length>9||
      !board.daily.every(offer=>validCollectorOffer(offer,'daily',s.day))||
      !board.weekly.every(offer=>validCollectorOffer(offer,'weekly',s.day))||
      !board.pending.every(payment=>validCollectorPayment(payment,validCard,s.day))||
      (board.audits!==undefined&&(!Array.isArray(board.audits)||board.audits.length>18||!board.audits.every(audit=>validCollectorAudit(audit,s.day))))||
      (board.debt!==undefined&&(!Number.isSafeInteger(board.debt)||board.debt<0))||
      new Set([...board.daily,...board.weekly].map(offer=>offer.id)).size!==board.daily.length+board.weekly.length||
      new Set([...board.daily,...board.weekly].map(offer=>offer.collector)).size!==board.daily.length+board.weekly.length)return false
  }
  if(s.resident!==undefined&&!validResident(s.resident,s.day))return false
  if(s.owner!==undefined&&!validOwner(s.owner,s.day)||s.reception!==undefined&&!validReception(s.reception,s,validCard))return false
  if(s.achievements!==undefined&&!validAchievements(s))return false
  if(s.staff!==undefined&&!validStaff(s.staff,s.day)||s.blindPool!==undefined&&!validBlindPool(s.blindPool,validCard,s.day))return false
  if(s.blindPools!==undefined){
    if(!s.blindPool||!s.blindPools||typeof s.blindPools!=='object'||Array.isArray(s.blindPools))return false
    const selected=blindAgencyOf(s.blindPool)
    for(const [key,pool] of Object.entries(s.blindPools)){
      if(key===selected||!BLIND_AGENCIES.some(a=>a===key)||!validBlindPool(pool,validCard,s.day)||blindAgencyOf(pool)!==key)return false
    }
  }
  if(s.confiscated!==undefined&&(!Array.isArray(s.confiscated)||s.confiscated.length>100||!s.confiscated.every(c=>c&&typeof c.uid==='string'&&typeof c.name==='string'&&!!agencyFor(c.agency)&&Number.isSafeInteger(c.day)&&c.day>=1&&c.day<=s.day)))return false
  if (s.finance!==undefined&&!validFinance(s.finance,s.day))return false
  // Settled lots remain on the board for the recap, but no longer hold the card.
  const auction=s.business?.auction
  const pendingLots=auction?.status==='active'?auction.cards.filter((_,i)=>{
    const lot=auction.session?.lots[i]
    return !lot||lot.status==='active'||lot.status==='queued'
  }):[]
  const activeCards=[...s.cards,...(s.commissions?.jobs.map(j=>j.card)??[]),...s.listings.flatMap(l=>l?.card?[l.card]:[]),...s.gradingJobs.flatMap(j=>j?.card?[j.card]:[]),...(s.business?.offers??[]).flatMap(o=>o.status==='open'?[o.card]:[]),...pendingLots,...(s.blindPool?.cards??[]).filter(c=>!s.blindPool!.drawn.includes(c.uid)),...(s.weeklyAuction?.lots.filter(l=>l.status==='queued'||l.status==='active').map(l=>l.card)??[])]
  activeCards.push(...(s.collectorBoard?.pending.map(payment=>payment.card)??[]))
  for(const pool of Object.values(s.blindPools??{}))activeCards.push(...pool.cards.filter(c=>!pool.drawn.includes(c.uid)))
  if(s.pickup!==undefined){
    const o=s.pickup
    if(!o||!validCard(o.card)||displayGrade(o.card)!==undefined||o.card.authenticity?.assessment!=='genuine'||o.card.authenticity.counterfeit||
      !Number.isInteger(o.customer)||!CUSTOMERS[o.customer]||!Number.isSafeInteger(o.price)||o.price<1||o.price>1_000_000||
      o.day!==((s.businessOpenedDay??s.day)===s.day?s.day+1:s.day))return false
    activeCards.push(o.card)
  }
  if(new Set(activeCards.map(c=>c?.uid)).size!==activeCards.length)return false
  if(!activeCards.every(c=>c && (c.priceHistory===undefined||validPriceHistory(c.priceHistory))))return false
  const review=s.gradingReview
  if (review !== undefined && review !== 'seen') {
    if (!review || typeof review.uid!=='string') return false
    const card=s.cards.find(c=>c?.uid===review.uid) ?? s.gradingJobs.find(j=>j?.balanceDue && j.card?.uid===review.uid)?.card
    if (!card?.grade || !validCard(card) || !validMissedMarks(card,review.missedDefectIds)) return false
  }
  const stocks = Object.values(s.stock)
  if (s.listings.some(l => l?.priceMode !== undefined &&
    (l.kind !== 'card' || !l.card || !displayGrade(l.card) || l.consignment || !['auto','manual'].includes(l.priceMode)))) return false
  if([...stocks,...s.listings].some(p=>p?.unitCost!==undefined&&!validCost(p.unitCost)))return false
  if(s.listings.some(l=>l?.counterfeitRiskAccepted!==undefined&&(l.counterfeitRiskAccepted!==true||l.consignment||l.kind!=='card'||(!l.card||!knownFraud(l.card)))))return false
  if (s.customerVisits !== undefined && (!Array.isArray(s.customerVisits) || s.customerVisits.length > 1000 || new Set(s.customerVisits.map(v => v?.id)).size !== s.customerVisits.length || !s.customerVisits.every(v => v && typeof v.id === 'string' && typeof v.listingId === 'string' && typeof v.name === 'string' && Number.isInteger(v.customer) && !!CUSTOMERS[v.customer] && typeof v.purchased === 'boolean' && nonNegative(v.amount) && (v.purchased || v.amount === 0) && Number.isSafeInteger(v.limit) && v.limit > 0 && v.limit <= 2 + LEVEL_THRESHOLDS.length * 2))) return false
  return stocks.every(p => p && typeof p.id === 'string' && typeof p.name === 'string' && ['pack', 'sleeves', 'box', 'mat'].includes(p.kind) && Number.isSafeInteger(p.quantity) && p.quantity >= 0 && (p.freePacks===undefined||Number.isSafeInteger(p.freePacks)&&p.freePacks>=0&&p.freePacks<=p.quantity) && nonNegative(p.cost) && nonNegative(p.basePrice)) &&
    s.cards.every(validCard) && s.listings.every(l => l && typeof l.id === 'string' && typeof l.name === 'string' && Number.isSafeInteger(l.quantity) && l.quantity > 0 && nonNegative(l.price) && nonNegative(l.basePrice) && (!l.consignment||l.kind==='card'&&l.quantity===1&&typeof l.consignment.owner==='string'&&validCommission(l.consignment.commission)&&Number.isSafeInteger(l.consignment.expiresDay)&&l.consignment.expiresDay>=1&&(l.consignment.agreedPrice===undefined||Number.isSafeInteger(l.consignment.agreedPrice)&&l.consignment.agreedPrice>=1&&l.consignment.agreedPrice<=1_000_000&&l.price>=l.consignment.agreedPrice)) && (l.kind === 'product' ? !!s.stock[l.productId!] : l.kind === 'card' && validCard(l.card!))) &&
    s.gradingJobs.every(j => j && validCard(j.card) && (j.missedDefectIds===undefined||j.estimate!==undefined&&validMissedMarks(j.card,j.missedDefectIds)) && Number.isSafeInteger(j.dueDay) && Number.isFinite(j.grade)&&j.grade>=1&&j.grade<=10 && (j.agency===undefined||!!agencyFor(j.agency)) && (j.fee===undefined||nonNegative(j.fee)) && (j.estimate===undefined||validSavedEstimate(j.estimate,j.agency)) && (j.rejected===undefined||typeof j.rejected==='boolean') && validGradingBalance(j,s.day)) &&
    s.history.every(h => h && nonNegative(h.revenue) && nonNegative(h.units) && nonNegative(h.customers)) &&
    s.ledger.every(l => l && typeof l.text === 'string' && typeof l.amount === 'number' && Number.isFinite(l.amount)) &&
    s.processed.every(id => typeof id === 'string') &&
    (s.cabinetLayout === undefined || isCabinetLayout(s.listings, shopTier(s).cabinet, s.cabinetLayout))
}

// A damaged display arrangement can be rebuilt from stock without resetting the shop.
function decodeSave(raw: string) {
  const data: unknown = JSON.parse(raw)
  if (validateSave(data)) return data
  if (data && typeof data === 'object' && 'cabinetLayout' in data) {
    const { cabinetLayout: _layout, ...shop } = data
    if (validateSave(shop)) return shop
  }
}

// Transfer unfinished legacy cashier baskets without charging wages or settling a second time.
function retireEmployees(state:GameState):GameState {
  const {staff,appraisalLessonDay: _lesson,...shop}=state
  if(shop.owner){
    const {repairXp,forgeryXp,craftDay,...owner}=shop.owner
    shop.owner=owner
  }
  const r=shop.reception
  if(r&&(r.retail||r.retailQueue?.length||r.retailCompleted?.length)){
    const {retail,retailQueue=[],retailCompleted=[],...desk}=r
    const pending=retail&&(retail.stage!=='resolved'||retail.items?.some(i=>i.status==='pending'))
    const held=pending?[{...retail,basketReady:true,autoHandled:false}]:[]
    shop.reception={...desk,queue:[...held,...desk.queue,...retailQueue],
      completed:[...desk.completed,...retailCompleted,...(retail&&!pending?[retail]:[])]}
  }
  if(shop.resident)shop.resident={...shop.resident,visits:shop.resident.visits.filter(v=>v.kind!=='appraisal')}
  if(staff){
    shop.shelfThreshold??=staff.highPriceThreshold
    shop.shelves??=staff.shelves
  }
  return shop
}

function migrateSave(parsed:GameState):{state:GameState;warning?:string} {
      if(parsed.pickup){
        const legacy=parsed.pickup
        parsed={...parsed,pickup:undefined,collectorBoard:{
          ...(parsed.collectorBoard??{daily:[],weekly:[],pending:[]}),
          pending:[...(parsed.collectorBoard?.pending??[]),{offerId:'legacy-'+legacy.card.uid,card:legacy.card,
            collector:legacy.customer,price:legacy.price,day:legacy.day,kind:'daily',submittedDay:legacy.day-1,deadline:legacy.day-1}],
        }}
      }
      const legacy = retireBank(parsed)
      parsed = retireEmployees(migrateWeeklyAuction(legacy.shop))
      let migrated = false
      const restore = (card: OwnedCard): OwnedCard => {
        card=confirmOwnedCard(card)
        if (card.condition) return card
        migrated = true
        return { ...card, condition: conditionOf(card) }
      }
      // Freeze the old XP entitlement once. Subsequent sales can only qualify the shop for a move.
      const legacyUnlockLevel = parsed.legacyUnlockLevel ?? LEVEL_THRESHOLDS.filter(xp => parsed.xp >= xp).length
      const resident = parsed.resident && parsed.legacyUnlockLevel === undefined
        ? {...parsed.resident, visits: parsed.resident.visits.filter(v => v.kind !== 'upgrade' || v.level <= levelOf(parsed))}
        : parsed.resident
      const state: GameState = { ...parsed, legacyUnlockLevel, resident, owner:parsed.owner??newOwner(), packProgression: packProgressionOf(parsed),
        cards: parsed.cards.map(restore),
        listings: parsed.listings.map(l => ({...l,...(l.card?{card:restore(l.card)}:{}),...(l.consignment?{consignment:{...l.consignment,agreedPrice:consignmentBasePrice(l)}}:{})})),
        gradingJobs: parsed.gradingJobs.map(j => ({ ...j, card:restore(j.card) })),
      }
      const retired=retireMerchandise(registerPrints(state,[
        ...state.cards,...state.listings.flatMap(l=>l.card&&!l.consignment?[l.card]:[]),
        ...(state.commissions?.jobs.map(j=>j.card)??[]),...state.gradingJobs.map(j=>j.card),...(state.collectorBoard?.pending.map(p=>p.card)??[]),
        ...(state.weeklyAuction?.lots.filter(l=>l.status==='queued'||l.status==='active').map(l=>l.card)??[])
      ]))
      const packs=repricePackStock(retired)
      const repriced=repriceSave(packs.state)
      if(repriced.state.blindPool)repriced.state={...repriced.state,blindPool:repairBlindTier(repriced.state.blindPool)}
      const warning=[...(legacy.retired?['旧投资本金已退回，旧贷款余额已免除。']:[]),...(migrated?['已为旧收藏建立固定品相；已完成的历史评级保持原结果。']:[]),...(repriced.changed?['已更新单卡稀有度与人气定价、卡面倍率、系列加成和评级溢价。现金、成交记录与已约定售价保留。']:[]),...(packs.changed?['卡包进货价已更新，原有库存和历史收支保留。']:[]),...(state.listings.some(l=>l.kind==='product'&&state.stock[l.productId!]?.kind==='pack')?['在售卡包已退回开包库存。']:[]),...(Object.values(state.stock).some(p=>p.kind!=='pack')?['周边售卖已取消，库存与在架周边已按进货价退回资金，不计营业额或经验。']:[])].join(' ')
      const shop=syncFinance(syncResidentVisits(repriced.state,repriced.state))
      const prepared=ensureCollectorOrders(shop)
      return { state:restoreAchievements(assignTrainerRoster(refreshShoppingReception(migrateCustomerPsychology(prepared)))), ...(warning?{warning}:{}) }
}

/** Validate and migrate an uploaded save before touching the current shop. */
export function parseSave(raw:string) {
  const parsed = decodeSave(raw)
  if(!parsed)throw new Error('存档格式不兼容或数据不完整，当前小店未改变。')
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
    const parsed = decodeSave(raw)
    if (parsed) return migrateSave(parsed)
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
