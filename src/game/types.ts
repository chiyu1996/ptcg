import type { CabinetPosition } from './cabinet-layout'
import type { AccusationReason } from './authenticity'

export type Language = 'ja' | 'zh-tw'
export type Page = 'shop' | 'packs' | 'inventory' | 'catalog' | 'grading' | 'business' | 'operations' | 'workshop' | 'collectors' | 'skills' | 'journey'

export interface Card {
  id: string
  localId: string
  name: string
  image: string
  setId: string
  setName: string
  language: Language
  rarity?: string
  number?: string
  source: string
}

export interface CatalogSet {
  id: string
  name: string
  language: Language
  cardCount: number
  releaseDate?: string
  image?: string
  logo?: string
  source: string
}

export interface SetResponse {
  set: CatalogSet
  cards: Card[]
  source: string
  partial?: boolean
  warning?: string
}

export type ProductKind = 'pack' | 'sleeves' | 'box' | 'mat'
export interface Product {
  id: string
  name: string
  kind: ProductKind
  cost: number
  basePrice: number
  image?: string
  language?: Language
  setId?: string
}
export interface Stock extends Product { freePacks?: number; quantity: number; unitCost?: number }
export type CommissionTier = 'normal'|'pro'|'master'
export type CommissionKind = 'repair'|'crack'|'crackRepair'|'disguise'|'fakeSlab'
export interface FakeSlab {originalTier?:CommissionTier;agency:AgencyId; grade:number; serial:string}
export interface OwnedCard extends Card {
  fakeSlab?: FakeSlab
  slabExposed?: boolean
  forgeTier?: CommissionTier
  cracked?: boolean
  certificateVersion?: number
  uid: string
  value: number
  pricingRevision?: string
  grade?: number
  acquiredDay: number
  /** Cumulative pack count at the end of the opening that produced this copy. */
  openingBatch?: number
  inspectedDefectIds?: string[]
  /** Actual acquisition cost plus paid improvements, in CNY. Missing on legacy stock. */
  costBasis?: number
  condition?: CardCondition
  gradingRule?: 'condition-v1'
  gradingAgency?: AgencyId
  certificateRevokesDay?: number
  restoration?: RestorationRecord[]
  gradingHistory?: GradingRecord[]
  priceHistory?: PricePoint[]
  authenticity?: CardAuthenticity
}

export interface CardAuthenticity { counterfeit: boolean; quality: 1 | 2 | 3; assessment: 'unverified' | 'uncertain' | 'genuine' | 'counterfeit'; checkedLevel?: number; forged?: boolean; certified?: boolean }
export type OwnerCraft = 'repair' | 'forge'
export interface ShopOwner {
  appraisalXp?: number; conversationXp: number; stamina: number; reputation: number; rests: number
  repairXp?: number; forgeryXp?: number; charmXp?: number
  craftDay?: { day: number; repair: number; forge: number }
}
export interface CounterItem { id: string; listingId?: string; offerId?: string; card?: OwnedCard; status: 'pending' | 'bought' | 'sold' | 'consigned' | 'declined' | 'exposed' | 'reported' | 'empty'; amount?: number }
export interface CustomerPsychology { version: 1; greed: number; impatient: boolean; favorite?: string }
export interface QueuedCustomer { taste?:number; requestsAdvice?:boolean; wish?:{kind:"rarity"|"set"|"score"|"pokemon"; key:string; label:string}; id: string; kind: 'buy' | 'sell' | 'consign'; customer: number; insight: number; scrutiny: number; offerId?: string; wallet?: number; items?: CounterItem[]; basketReady?: boolean; trainerSprite?: string; psychology?: CustomerPsychology }
export interface CounterCustomer extends QueuedCustomer { stage: 'arriving' | 'negotiating' | 'resolved'; listingId?: string; attempts: number; rapport: number; chatted: boolean; offer: number; playerOffer?: number; finalOffer?: boolean; message: string; result?: 'bought' | 'sold' | 'consigned' | 'declined' | 'exposed' | 'reported' | 'empty'; amount?: number; itemIndex?: number; autoHandled?: boolean }
export interface OpeningTraffic { tier: number; reputation: number; diminishingBonus?: boolean; charmLevel: number; sellers: number; consignors: number }
export interface ReceptionState { day: number; queue: QueuedCustomer[]; active?: CounterCustomer; completed: CounterCustomer[]; retailQueue?: QueuedCustomer[]; retail?: CounterCustomer; retailCompleted?: CounterCustomer[]; openingTraffic?: OpeningTraffic }
export type StaffRole = 'guide' | 'cashier' | 'restorer' | 'forger' | 'appraiser'
export interface StaffMember { role: StaffRole; name: string; hiredDay: number; paidDay: number; skillXp?: number }
export interface ShelfAutomation { autoRestock: boolean; autoPrice: boolean; cardTarget: number; packTarget?: number }
export interface StaffState { members: StaffMember[]; highPriceThreshold: number; day: number; uses: Partial<Record<StaffRole, number>>; shelves?: ShelfAutomation }

export type CardFace = 'front' | 'back'
export type DefectKind = 'corner' | 'edge' | 'scratch' | 'stain' | 'dent'
export interface CardDefect {
  id: string
  kind: DefectKind
  face: CardFace
  severity: 1 | 2 | 3
  x: number
  y: number
  size: number
  angle: number
}
export interface CardCondition { version: 1; defects: CardDefect[] }
export interface Listing {
  id: string
  kind: 'product' | 'card'
  /** Owned graded cards only. Older saves have no explicit pricing choice. */
  priceMode?: 'auto' | 'manual'
  /** Explicit owner relisting only. A buyer exposing the card clears this consent. */
  counterfeitRiskAccepted?: true
  productId?: string
  card?: OwnedCard
  name: string
  quantity: number
  price: number
  basePrice: number
  unitCost?: number
  image?: string
  consignment?: { owner: string; commission: number; expiresDay: number; agreedPrice?: number }
}
export type AgencyId = 'CCIC' | 'PCG' | 'CGC' | 'BGS' | 'PSA'
export interface RestorationRecord { tier?:CommissionTier; id: string; day: number; fee: number; outcome: 'improved' | 'unchanged' | 'damaged'; beforeGrade: number; afterGrade: number }
export type GradingAssessment = { method: 'manual'; inspectedFaces: CardFace[] } | { method: 'instrument' }
export interface GradingRecord { agency: AgencyId; day: number; fee: number; status: 'graded' | 'rejected'; grade?: number; estimate?: number; reason?: 'restored' | 'counterfeit' }
export interface GradingJob {
  id: string; card: OwnedCard; dueDay: number; grade: number; agency?: AgencyId; rejected?: boolean
  fee?: number; estimate?: number; missedDefectIds?: string[]
  /** Old commissions were sold at an all-inclusive price. */
  tieredFee?: true
  /** Present only while a completed card is held for payment. */
  balanceDue?: number
  returnValue?: number
}
export interface MarketTarget { kind: 'set' | 'language' | 'rare' | 'graded' | 'name' | 'rarity' | 'pokemon' | 'cardName'; key: string; label: string }
export interface MarketEvent { id: string; title: string; description: string; target: MarketTarget; multiplier: number; startDay: number; endDay: number }
export interface VisitorOffer { accusation?: 'correct'|'mistake'; id: string; seller: string; kind: 'sell' | 'consign'; card: OwnedCard; asking: number; minimum: number; status: 'open' | 'accepted' | 'declined'; attempts: number; expiresDay: number; visitId?: string; counterfeitPrice?: number }
export interface AuctionBidder { name: string; ceiling: number; tell: string }
export interface AuctionLot {
  uid: string; estimate: number; opening: number; increment: number; limits: number[]
  status: 'active' | 'queued' | 'sold' | 'unsold'; price?: number; winner?: string
}
export interface AuctionEvent {
  kind: 'bid' | 'call' | 'sold' | 'unsold' | 'fold'; name: string; price: number; call?: number
}
export interface AuctionSession {
  lots: AuctionLot[]; index: number; step: number; calls: number
  remaining: number[]; folded: boolean; history: AuctionEvent[]
}
export interface BlindAuction { id: string; title: string; clue: string; cards: OwnedCard[]; bidders: AuctionBidder[]; currentBid: number; increment: number; leader: string; round: number; status: 'active' | 'won' | 'lost'; log: string[]; session?: AuctionSession; started?: true }
export interface BusinessState { day: number; events: MarketEvent[]; offers: VisitorOffer[]; auction: BlindAuction }
export interface LedgerEntry { id: string; day: number; text: string; amount: number; kind: 'sale' | 'purchase' | 'grading' | 'open' | 'restoration' | 'commission' | 'auction' | 'auction-sale' | 'auction-fee' | 'consignment' | 'collector-review' | 'refund' | 'rest' | 'incident' | 'unlock' | 'support' | 'dismissal' | 'rent' | 'relocation' | 'bank' }
export interface ShopPremises { tier:number; movedDay:number; completedDay?:number }
export type ResidentVisit = {id:string;kind:'opening';day:number}|{id:string;kind:'finance';day:number}|{id:string;kind:'appraisal';day:number}|{id:string;kind:'appraisalReview';day:number;accepted:boolean;cardUid?:string}|{id:string;kind:'rent';day:number}|{id:string;kind:'upgrade';day:number;fromLevel:number;level:number}
export interface ResidentState { lastRentDay:number; introducedLevel:number; debt:number; visits:ResidentVisit[] }
export interface DayReport { day: number; revenue: number; units: number; customers: number; graded: number; expenses: number; rejected?: number }
export interface CustomerVisit { id: string; listingId: string; customer: number; name: string; purchased: boolean; amount: number; limit: number }
export interface PricePoint { day: number; value: number }
export interface FinanceDay { day: number; income: number; expenses: number; cash?: number; assets?: number; entries: LedgerEntry[]; partial: boolean }
export interface FinanceArchive { throughDay: number; days: number; income: number; expenses: number; groups: Record<string, number>; partial: boolean }
export interface FinanceState { days: FinanceDay[]; archive?: FinanceArchive }
export interface PackProgression { unlocked: number; legacyStock?: string[] }
export type BlindRank = 1 | 2 | 3 | 4 | 5 | 6 | 7
export interface BlindDraw { card:OwnedCard; day?:number; price?:number; jackpot:boolean; rank:BlindRank }
export interface BlindPool {
  id: string
  cards: OwnedCard[]
  drawn: string[]
  layout?: 'nine' | 'agency'
  /** Absent in pre-value pools. Version 1 preserves the issue price for the batch. */
  rankVersion?: 1
  restockRequestedDay?: number
  /** Current batch references cards by drawn UID. Only past batches need snapshots. */
  drawLog?: { day:number; price:number }[]
  previousDraws?: BlindDraw[]
  openedSlots?: number[]
  price: number
  shopIndex?: number
  pricingVersion?: 2
  rarityVersion?: 2 | 3
  agency?: AgencyId
  /** Draws made before a mixed-agency stall was upgraded. Their certificates stay valid. */
  legacyDrawCount?: number
  tier?: import('./pull-rates').PullTierId
  seed?: number
  closed?: { day: number; reason: 'dismissed' | 'sold-out' }
}
export interface WeeklyLot {
  card: OwnedCard
  reserve: number
  estimate: number
  status: 'queued' | 'active' | 'sold' | 'unsold'
  ceilings: number[]
  currentBid: number
  bidder?: number
  bids: number
  calls: number
  cursor: number
  gross?: number
  fee?: number
  net?: number
}
export interface WeeklyAuction {
  bidderNames?: string[]
  week: number
  day: number
  phase: 'registering' | 'running' | 'finished'
  lots: WeeklyLot[]
  step: number
  log: string[]
}
export type CollectorOrderKind = 'daily' | 'weekly'
export interface CollectorOffer {
  id: string
  kind: CollectorOrderKind
  collector: number
  request: number
  premiumPercent: number
  deadline: number
  claimedDay?: number
}
export interface CollectorPayment {
  offerId: string
  card: OwnedCard
  collector: number
  price: number
  day: number
  kind: CollectorOrderKind
  submittedDay: number
  deadline: number
}
export interface CollectorAudit {
  id: string
  offerId: string
  kind: CollectorOrderKind
  collector: number
  cardName: string
  language: 'ja' | 'zh-tw'
  reviewDay: number
  reportedScore: number
  actualScore: number
  paid: number
  corrected: number
  clawback: number
  reputationPenalty: number
  reputationReward: number
}
export interface CollectorBoard {
  dailyDay?: number
  weeklyWeek?: number
  daily: CollectorOffer[]
  weekly: CollectorOffer[]
  pending: CollectorPayment[]
  audits?: CollectorAudit[]
  debt?: number
}
export interface GameState {
  supply?: {introduced:boolean; ordered:number; orders:{setId:string;boxes:number;total:number}[]; peer?:import('./peer-supply').PeerOffer; delivered?:number}
  discoveries?: string[]
  collectorBoard?: CollectorBoard
  /** Legacy single-card reservation, converted to collectorBoard.pending on load. */
  pickup?: {card:OwnedCard; day:number; price:number; customer:number}
  dailyBulkSales?:{units:number;revenue:number}
  bankrupt?:true
  emergencyLoans?:import('./emergency-loan').EmergencyLoan[]
  certificateArchive?: CertificateRecord[]
  version: 1
  cash: number
  day: number
  randomSeed?: string
  appraisalLessonDay?: number
  /** Per-save onboarding choice. Missing values belong to older saves and retain their existing flow. */
  beginnerGuide?: 'pending' | 'enabled' | 'disabled' | 'active' | 'completed'
  /** Newly unlocked feature guides waiting for their normal in-game entry to appear. */
  pendingUnlockGuides?: UnlockGuideId[]
  /** The first counterfeit-accusation entry guide is shown once per save. */
  accusationGuideSeen?: boolean
  /** The three-storefront after-hours tour is completed once per save. */
  afterHoursTourSeen?: boolean
  businessClosedDay?: number
  xp: number
  /** Preserves previously earned feature access when importing a pre-relocation-level save. */
  legacyUnlockLevel?: number
  businessOpenedDay?: number
  pendingDayReport?: number
  revenue: number
  packsOpened: number
  achievements?: import('./achievements').Achievements
  trainerCursor?: number
  stock: Record<string, Stock>
  cards: OwnedCard[]
  listings: Listing[]
  /** Display only. Keep the stock order stable for baskets and reservations. */
  cabinetLayout?: CabinetPosition[]
  gradingJobs: GradingJob[]
  gradingInstrument?: boolean
  gradingReview?: 'seen' | {uid:string; missedDefectIds:string[]}
  ledger: LedgerEntry[]
  history: DayReport[]
  processed: string[]
  customerVisits?: CustomerVisit[]
  business?: BusinessState
  finance?: FinanceState
  owner?: ShopOwner
  reception?: ReceptionState
  packProgression?: PackProgression
  commissions?: import('./commissions').CommissionState
  shelfThreshold?: number
  shelves?: ShelfAutomation
  /** v1 import only */
  staff?: StaffState
  blindPool?: BlindPool
  /** Previously visited stalls, excluding the active blindPool. */
  blindPools?: Partial<Record<AgencyId,BlindPool>>
  afterHoursVisit?: { day: number; activity: 'auction' | 'weekly' | 'blind'; closed?: boolean }
  weeklyAuction?: WeeklyAuction
  resident?: ResidentState
  premises?: ShopPremises
  confiscated?: { uid: string; name: string; agency: AgencyId; day: number }[]
}

export interface CertificateRecord {
  details?: Card & {grade:number;agency:AgencyId}
  serial: string
  revokesDay?: number
  soldDay?: number
  reviewedDay?: number
}

export type UnlockGuideId = 'afterHours'|'packInspection'|'instantBox'|'grading'|'restoration'|'shelfAutomation'|'forger'|'collectors'

export type ReceptionAction = { expectedTrade?: string } & (
  | { type:'ACCUSE_SELLER'; uid:string; reasons:AccusationReason[]; id:string }
  | { type:'ACCUSE_SELLER'; uid:string; reason:AccusationReason; id:string }
  | { type: 'PREPARE_RECEPTION'; id: string }
  | { type:'RECOMMEND_CARD'; listingId:string; guestId:string; id:string }
  | { type: 'NEXT_CUSTOMER'; id: string }
  | { type: 'SEAT_CUSTOMER'; id: string }
  | { type: 'CHAT_CUSTOMER'; id: string }
  | { type: 'APPRAISE_CARD'; uid: string; id: string }
  | { type: 'CONFRONT_SELLER'; id: string }
  | { type: 'REPORT_SELLER'; id: string }
  | { type: 'COUNTER_OFFER'; price: number; id: string }
  | { type: 'COUNTER_ACCEPT'; id: string }
  | { type: 'DISMISS_CUSTOMER'; id: string }
  | { type: 'OWNER_REST'; id: string }
  | { type: 'NEXT_CARD'; id: string }
  | { type: 'DECLINE_CARD'; id: string }
  | { type: 'STAFF_CHECKOUT'; id: string }
  | { type: 'RETAIL_TICK'; id: string }
)

export type StaffAction =
  | { type: 'HIRE_STAFF'; role: StaffRole; id: string }
  | { type: 'FIRE_STAFF'; role: StaffRole; id: string }
  | { type: 'SET_STAFF_THRESHOLD'; amount: number; id: string }
  | { type: 'FORGE_CARD'; uid: string; operator?: 'owner' | 'staff'; id: string }
  | { type: 'STAFF_APPRAISE'; uid: string; id: string }
  | { type: 'SET_SHELF_AUTOMATION'; settings: ShelfAutomation; id: string }
  | { type: 'STAFF_STOCK_SHELVES'; id: string }

export type BusinessAction =
  | { type: 'PREPARE_BUSINESS'; pool: Card[]; rolls: number[]; id: string }
  | { type: 'BUY_VISITOR_CARD'; offerId: string; price: number; id: string }
  | { type: 'ACCEPT_CONSIGNMENT'; offerId: string; id: string }
  | { type: 'DECLINE_OFFER'; offerId: string; id: string }
  | { type: 'AUCTION_START'; auctionId: string; id: string }
  | { type: 'AUCTION_BID' | 'AUCTION_FOLD'; auctionId?: string; round?: number; step?: number; id: string }
  | { type: 'AUCTION_TICK' | 'AUCTION_NEXT'; auctionId: string; step: number; id: string }
  | { type: 'RESTORE_CARD'; uid: string; operator?: 'owner' | 'staff'; roll: number; id: string }

export type GameAction =
  | import('./peer-supply').PeerAction
  | {type:'MEET_SUPPLIER';id:string}
  | {type:'ORDER_BOXES';setId:string;boxes:number;id:string}
  | { type:'CHECKOUT_BASKET'; expectedTrade:string; total:number; id:string }
  | { type:'BOOK_PICKUP'; offerId:string; uid:string; price:number; id:string }
  | { type:'CANCEL_PICKUP'; uid:string; id:string }
  | { type:'STOCK_CARDS'; uids:string[]; id:string }
  | { type:'SELL_LOW_CARDS'; limit:number; uids:string[]; includeUnchecked:boolean; total:number; id:string }
  | { type:'COVER_RENT';id:string }
  | { type:'COLLECT_LOAN';id:string }
  | { type: 'RECORD_CARD_DEFECTS'; uid: string; ids: string[]; id: string }
  | { type: 'INSPECT_PACK_CARDS'; uids: string[]; total: number; id: string }
  | { type:'UPGRADE_PREMISES'; fromTier:number; id:string }
  | { type:'SUBMIT_WEEKLY_CARD'; week:number; uid:string; reserve:number; id:string }
  | { type:'WITHDRAW_WEEKLY_CARD'; week:number; uid:string; id:string }
  | { type:'START_WEEKLY_AUCTION'; week:number; id:string }
  | { type:'ADVANCE_WEEKLY_AUCTION'; week:number; step:number; id:string }
  | { type:'DISMISS_DAY_REPORT'; day:number; id:string }
  | { type:'START_BUSINESS'; id:string }
  | { type:'CLOSE_BUSINESS'; id:string }
  | { type:'PAY_RENT'; id:string }
  | { type:'DEFER_RENT'; visitId:string; id:string }
  | { type:'ACK_GUIDANCE'; visitId:string; id:string }
  | { type:'ANSWER_BEGINNER_GUIDE'; enabled:boolean; id:string }
  | { type:'START_BEGINNER_GUIDE'; id:string }
  | { type:'COMPLETE_BEGINNER_GUIDE'; id:string }
  | { type:'DISMISS_UNLOCK_GUIDE'; guide:UnlockGuideId; id:string }
  | { type:'COMPLETE_ACCUSATION_GUIDE'; id:string }
  | { type:'COMPLETE_AFTER_HOURS_TOUR'; id:string }
  | BusinessAction
  | ReceptionAction
  | StaffAction
  | import('./commissions').CommissionAction
  | { type: 'PREPARE_BLIND_POOL'; pool: Card[]; rolls: number[]; id: string }
  | { type: 'SELECT_BLIND_AGENCY'; pool: Card[]; agency: AgencyId; poolId: string; id: string }
  | { type: 'ENTER_AFTER_HOURS'; activity: NonNullable<GameState['afterHoursVisit']>['activity']; id: string }
  | { type: 'EXIT_AFTER_HOURS'; id: string }
  | { type: 'DRAW_BLIND_BOX'; roll: number; slot?: number; poolId?: string; expectedDrawCount?: number; id: string }
  | { type: 'REMIND_BLIND_RESTOCK'; poolId: string; id: string }
  | { type: 'RETIRE_MERCHANDISE'; id: string }
  | { type: 'UNLOCK_PACK'; setId: string; id: string }
  | { type: 'BUY'; product: Product; quantity: number; id: string }
  | { type: 'OPEN'; productId: string; packs: number; cards: Card[]; pool?:Card[]; treasurePacks?: number[]; id: string }
  | { type: 'LIST_PRODUCT'; productId: string; quantity: number; price: number; id: string }
  | { type: 'LIST_CARD'; uid: string; price: number; id: string }
  | { type: 'ARRANGE_CABINET'; positions: CabinetPosition[]; id: string }
  | { type: 'UNLIST'; listingId: string; id: string }
  | { type: 'REPRICE'; listingId: string; price: number; id: string }
  | { type: 'NEXT_DAY'; rolls: number[]; id: string }
  | { type: 'CUSTOMER_VISIT'; listingId: string; customer: number; roll: number; id: string }
  | { type: 'CLAIM_GRADE'; uid: string; id: string }
  | { type: 'BUY_GRADING_INSTRUMENT'; id: string }
  | { type: 'ACK_GRADING_REVIEW'; uid:string; id:string }
  | { type: 'GRADE'; speed?:import('./agency-pricing').MailSpeed; uid: string; agency?: AgencyId; assessment: GradingAssessment; roll?: number; id: string }
  | { type: 'RESET' }
