import {displayName} from '../lib/locale'
import { recordFinance } from './accounting'
import { levelOf } from './progression'
import { gradedCardValue } from './valuation'
import { PRICING_REVISION } from './market-prices'
import { cardRarityLabel, classifyPullCard, PULL_TIERS, type PullTierId } from './pull-rates'
import { activityAvailable, recordNightVisit } from './after-hours-visit'
import type { AgencyId, BlindPool, BusinessState, Card, CounterCustomer, GameAction, GameState, LedgerEntry, OwnedCard } from './types'

const LEGACY_SIZE = 12
const GRID_SIZE = 100
const REGULAR_COPIES = 12
const REGULAR_TOTAL = 96
export const BLIND_CENTER = 4
const REGULAR_AGENCIES: AgencyId[] = ['CCIC', 'PCG', 'CGC', 'PSA']
export const BLIND_TIERS = PULL_TIERS.map((tier,index)=>({...tier, returnRate:[1,.9,.8,.7,.65,.6,.5][index]}))
export const blindTierOf = (pool:BlindPool) => BLIND_TIERS.find(t=>t.id===pool.tier)??BLIND_TIERS[Math.max(...pool.cards.map(c=>PULL_TIERS.findIndex(t=>t.id===classifyPullCard(c).tier)))]
export const blindPoolPrice = (cards:OwnedCard[],returnRate:number) => Math.max(10,Math.ceil(cards.reduce((sum,c)=>sum+c.value,0)/cards.length/returnRate/10)*10)
function matchesTier(card:Card,tier:PullTierId) {
  return classifyPullCard(card).tier===tier && BLIND_TIERS.find(t=>t.id===tier)!.codes.split(' / ').includes(cardRarityLabel(card).replace(/档$/,''))
}
export const blindPoolOptions = (cards:Card[]) => BLIND_TIERS.filter(t=>cards.some(c=>sourceOK(c)&&matchesTier(c,t.id)))
export const BLIND_DISMISSAL_RATE = .5
export const BLIND_DISMISSAL_MINIMUM = 100
export const blindDismissalFee = (pool: BlindPool) => Math.max(BLIND_DISMISSAL_MINIMUM, Math.round(pool.price * BLIND_DISMISSAL_RATE))
const clampRoll = (n: number) => Number.isFinite(n) ? Math.max(0, Math.min(.999999, n)) : .5
const sourceOK = (c: Card) => !!c && ['id', 'localId', 'name', 'setId', 'setName', 'source', 'image'].every(k => typeof c[k as keyof Card] === 'string' && !!c[k as keyof Card]) && ['ja', 'zh-tw'].includes(c.language)
const guestDone = (guest: CounterCustomer | undefined) => !guest || guest.stage === 'resolved' && (guest.items ?? []).every(item => item.status !== 'pending')

/** A resolved card is not a resolved visit while its batch still contains pending cards. */
export function afterHoursOpen(state: GameState): boolean {
  if(state.businessClosedDay!==state.day)return false
  const r = state.reception
  return !!r && r.day === state.day && r.queue.length === 0 && (r.retailQueue?.length ?? 0) === 0
    && guestDone(r.active) && guestDone(r.retail) && r.completed.every(guestDone) && (r.retailCompleted ?? []).every(guestDone)
}

const poolDay = (id: string) => {
  const match=id.match(/^blind-pool-([1-9]\d*)(?:-(common|rare|double|art|super|special|gold))?$/)
  if (!match) return
  const day = Number(match[1])
  return Number.isSafeInteger(day) ? day : undefined
}

const BLIND_SHOPS = ['星愿盲盒屋', '月光宝藏铺', '森林盲盒亭', '橙光收藏屋', '晴风幸运铺', '海风卡牌屋']
const shopIndexOf = (pool: BlindPool) => pool.shopIndex ?? ((poolDay(pool.id) ?? 1) - 1) % BLIND_SHOPS.length
export const blindShopName = (pool: BlindPool) => BLIND_SHOPS[shopIndexOf(pool)]
export const blindOpenedSlots = (pool:BlindPool):number[] => pool.openedSlots??pool.drawn.map((_,index)=>index)
export function blindPrizeCell(index:number) {
  if(index>=REGULAR_TOTAL) return BLIND_CENTER
  const group=Math.floor(index/REGULAR_COPIES)
  return group>=BLIND_CENTER ? group+1 : group
}

/** The source catalog supplies the actual pictures and metadata; all grading is a game simulation. */
export function prepareBlindPool(state: GameState, pool: Card[], rolls: number[], selected?:PullTierId): BlindPool | undefined {
  const previous = state.blindPool
  if (previous && !selected && ((!previous.closed && previous.drawn.length < previous.cards.length) || (previous.closed?.day ?? poolDay(previous.id) ?? state.day) >= state.day)) return
  if(selected&&(!previous||previous.drawn.length||previous.closed||!PULL_TIERS.some(t=>t.id===selected)))return
  const tier=blindPoolOptions(pool).find(t=>!selected||t.id===selected)
  if(!tier)return
  const sources = pool.filter(c=>sourceOK(c)&&matchesTier(c,tier.id))
  if (!sources.length) return
  const day=selected?poolDay(previous!.id)!:state.day,id = `blind-pool-${day}-${tier.id}`
  const seed=selected?(previous!.seed??day*7919):rolls.reduce((n,r)=>Math.imul(n^Math.floor(clampRoll(r)*0xffffffff),16777619)>>>0,2166136261)
  const random=(index:number)=>{let n=Math.imul(seed^(index+1)*2654435761,2246822519);n=Math.imul(n^(n>>>13),3266489917);return((n^(n>>>16))>>>0)/0x100000000}
  const shuffled=sources.map((card,i)=>({card,key:random(i)})).sort((a,b)=>a.key-b.key).map(entry=>entry.card)
  // Reserve room for four distinct, premium prints before selecting the eight regular groups.
  // Sparse legacy catalogs can still fall back to separate copies of the same print.
  const leaders=prizeSources(shuffled,0)
  const cutoff=leaders.length===4?gradedCardValue(leaders[3],10,'BGS'):Infinity
  const eligible=shuffled.filter(card=>gradedCardValue(card,10,'PSA')<cutoff)
  const ordinary=eligible.length?eligible:shuffled
  const makeCard=(source:Card,agency:AgencyId,i:number):OwnedCard=>({
      ...source, uid:`${id}-${i}`, acquiredDay:state.day, value:gradedCardValue(source,10,agency), pricingRevision:PRICING_REVISION,
      grade:10, gradingAgency:agency, gradingRule:'condition-v1', condition:{version:1, defects:[]},
      authenticity:{counterfeit:false, quality:1, assessment:'genuine'} }
  )
  const cards=Array.from({length:REGULAR_TOTAL},(_,i)=>{
    const group=Math.floor(i/REGULAR_COPIES)
    return makeCard(ordinary[group%ordinary.length], REGULAR_AGENCIES[group%REGULAR_AGENCIES.length],i)
  })
  const ceiling=Math.max(...cards.map(c=>c.value))
  // The most valuable regular always has a higher BGS 10 quote in the same pool.
  const jackpot=leaders.filter(c=>gradedCardValue(c,10,'BGS')>ceiling)
  if(!jackpot.length)return
  for(let i=0;i<4;i++)cards.push(makeCard(jackpot[i%jackpot.length],'BGS',REGULAR_TOTAL+i))
  const shopIndex = selected?shopIndexOf(previous!):previous ? (shopIndexOf(previous) + 1) % BLIND_SHOPS.length : (state.day - 1) % BLIND_SHOPS.length
  return { id, layout:'nine', cards, drawn:[], shopIndex, tier:tier.id,seed,pricingVersion:2,rarityVersion:3,price:blindPoolPrice(cards,tier.returnRate) }
}

function prizeSources<T extends Card>(cards:T[],ceiling:number){
  const unique=new Map(cards.map(c=>[c.language+':'+c.id,c]))
  return [...unique.values()].map(card=>({card,value:gradedCardValue(card,10,'BGS')}))
    .filter(entry=>entry.value>ceiling).sort((a,b)=>b.value-a.value).slice(0,4).map(entry=>entry.card)
}

/** Replace only mismatched, unsold prizes. Already collected copies keep their serials and values. */
export function repairBlindTier(pool:BlindPool) {
  if(pool.layout!=='nine'||!pool.tier||pool.rarityVersion===3||pool.closed)return pool
  const tier=pool.tier
  const regular=pool.cards.slice(0,REGULAR_TOTAL)
  if(!regular.every(c=>matchesTier(c,tier)))return pool
  const prizes=prizeSources(regular,Math.max(...regular.map(c=>c.value)))
  if(!prizes.length)return pool
  let replacements=0
  const cards=pool.cards.map((c,i)=>{
    if(i<REGULAR_TOTAL||pool.drawn.includes(c.uid)||matchesTier(c,tier))return c
    const source=prizes[replacements++%prizes.length]
    return {...source,uid:c.uid,acquiredDay:c.acquiredDay,gradingAgency:'BGS' as const,value:gradedCardValue(source,10,'BGS')}
  })
  if(!replacements)return pool
  return {...pool,cards,rarityVersion:3 as const,price:blindPoolPrice(cards,blindTierOf(pool).returnRate)}
}

function matchesPoolTiers(pool: BlindPool, catalog: 'current' | 'pre-index') {
  return pool.cards.every((card, index) => {
    const tier = classifyPullCard(card, catalog).tier
    if(pool.rarityVersion===3&&pool.tier&&!pool.drawn.includes(card.uid))return matchesTier(card,pool.tier)
    return tier === pool.tier || index>=REGULAR_TOTAL && ['super', 'special', 'gold'].includes(tier)
  })
}

export function validBlindPool(pool: BlindPool, validCard: (card: OwnedCard) => boolean, currentDay?: number): boolean {
  const nine=pool?.layout==='nine',size=nine?GRID_SIZE:LEGACY_SIZE
  if (!pool || typeof pool.id !== 'string' || !poolDay(pool.id) || !Number.isSafeInteger(pool.price) || pool.price < 10 || pool.price > 1_000_000
    || pool.layout!==undefined&&!nine || !Array.isArray(pool.cards) || pool.cards.length !== size || !Array.isArray(pool.drawn) || pool.drawn.length > size) return false
  const createdDay = poolDay(pool.id)!
  if(pool.pricingVersion!==undefined&&pool.pricingVersion!==2||pool.seed!==undefined&&(!Number.isSafeInteger(pool.seed)||pool.seed<0||pool.seed>0xffffffff))return false
  if(nine&&(!pool.tier||pool.openedSlots!==undefined))return false
  const regular=nine?pool.cards.slice(0,REGULAR_TOTAL):pool.cards
  if(pool.rarityVersion!==undefined && pool.rarityVersion!==2 && pool.rarityVersion!==3)return false
  if(pool.tier!==undefined&&(!BLIND_TIERS.some(t=>t.id===pool.tier)||pool.pricingVersion!==2))return false
  if (currentDay !== undefined && createdDay > currentDay) return false
  if(pool.openedSlots!==undefined&&(!Array.isArray(pool.openedSlots)||pool.openedSlots.length!==pool.drawn.length||new Set(pool.openedSlots).size!==pool.openedSlots.length||!pool.openedSlots.every(slot=>Number.isSafeInteger(slot)&&slot>=0&&slot<size)))return false
  if (pool.shopIndex !== undefined && (!Number.isSafeInteger(pool.shopIndex) || pool.shopIndex < 0 || pool.shopIndex >= BLIND_SHOPS.length)) return false
  if (pool.closed !== undefined && (!pool.closed || !Number.isSafeInteger(pool.closed.day) || pool.closed.day < createdDay
    || currentDay !== undefined && pool.closed.day > currentDay
    || !['dismissed', 'sold-out'].includes(pool.closed.reason)
    || (pool.closed.reason === 'sold-out' ? pool.drawn.length !== size : pool.drawn.length === size))) return false
  if (!pool.cards.every(c => c && validCard(c) && typeof c.uid === 'string' && !!c.uid && Number.isSafeInteger(c.value) && c.value > 0
    && c.grade === 10 && (nine ? !!c.gradingAgency&&[...REGULAR_AGENCIES,'BGS'].includes(c.gradingAgency) : c.gradingAgency === 'PSA') && c.gradingRule === 'condition-v1' && c.condition?.version === 1
    && Array.isArray(c.condition.defects) && c.condition.defects.length === 0
    && c.authenticity?.counterfeit === false && c.authenticity.assessment === 'genuine')) return false
  // A saved shop must match one whole catalog, even if a later print index filled missing codes.
  if (pool.tier && !matchesPoolTiers(pool, 'current')
    && (pool.rarityVersion !== undefined || !matchesPoolTiers(pool, 'pre-index'))) return false
  if(nine){
    const ceiling=Math.max(...regular.map(c=>c.value))
    if(pool.cards.slice(REGULAR_TOTAL).some(c=>c.value<=ceiling))return false
  }
  const ids = new Set(pool.cards.map(c => c.uid))
  return ids.size === size && new Set(pool.drawn).size === pool.drawn.length && pool.drawn.every(uid => typeof uid === 'string' && ids.has(uid))
    && pool.price === (pool.pricingVersion===2?blindPoolPrice(pool.cards,blindTierOf(pool).returnRate):Math.max(100, Math.round(pool.cards.reduce((n, c) => n + c.value, 0) / size * .65)))
}

function finish(state: GameState, id: string, entries: Omit<LedgerEntry, 'id' | 'day'>[] = []): GameState {
  const added = entries.map((entry, i) => ({...entry, id:`${id}-${i}`, day:state.day}))
  return {...state, finance:recordFinance(state, added), processed:[...state.processed, id].slice(-500), ledger:[...added, ...state.ledger].slice(0,100)}
}

export function afterHoursReducer(state: GameState, action: GameAction): GameState | undefined {
  if (!['PREPARE_BLIND_POOL','SELECT_BLIND_TIER','ENTER_AFTER_HOURS','DRAW_BLIND_BOX','DISMISS_BLIND_SHOP'].includes(action.type)) return undefined
  if (!('id' in action) || !action.id || state.processed.includes(action.id)) return state
  if(action.type==='ENTER_AFTER_HOURS'){
    if(!afterHoursOpen(state)||levelOf(state.xp)<2||!['auction','blind'].includes(action.activity)||!activityAvailable(state,action.activity))return state
    return finish(recordNightVisit(state,action.activity),action.id)
  }
  if (action.type === 'PREPARE_BLIND_POOL') {
    const blindPool = prepareBlindPool(state, action.pool, action.rolls)
    return blindPool ? finish({...state, blindPool}, action.id) : state
  }
  let pool = state.blindPool
  if (!afterHoursOpen(state) || levelOf(state.xp) < 2 || !activityAvailable(state,'blind') || !pool || !validBlindPool(pool, sourceOK, state.day) || pool.closed) return state
  if(action.type==='SELECT_BLIND_TIER'){
    if(action.poolId!==pool.id||pool.tier===action.tier)return state
    const next=prepareBlindPool(state,action.pool,[],action.tier)
    return next?finish({...state,blindPool:next},action.id):state
  }
  if(action.type!=='DRAW_BLIND_BOX'&&action.type!=='DISMISS_BLIND_SHOP')return state
  if(pool.pricingVersion!==2)pool={...pool,pricingVersion:2,price:blindPoolPrice(pool.cards,blindTierOf(pool).returnRate)}
  const drawn = new Set(pool.drawn), remaining = pool.cards.filter(c => !drawn.has(c.uid))
  if (!remaining.length) return state
  if (action.type === 'DISMISS_BLIND_SHOP') {
    const fee = blindDismissalFee(pool)
    if (action.poolId !== pool.id || state.cash < fee) return state
    return finish({...recordNightVisit(state,'blind'), cash:state.cash - fee, blindPool:{...pool, closed:{day:state.day, reason:'dismissed'}}}, action.id,
      [{kind:'dismissal', amount:-fee, text:`盲盒换店费 · 送走${blindShopName(pool)}摊主，放弃 ${remaining.length} 张剩余奖品；第 ${state.day + 1} 天可去新店`}])
  }
  if (action.expectedDrawCount !== undefined && action.expectedDrawCount !== pool.drawn.length) return state
  if (state.cash < pool.price || !Number.isFinite(action.roll)) return state
  const openedSlots=blindOpenedSlots(pool)
  const slot=action.slot??Array.from({length:LEGACY_SIZE},(_,index)=>index).find(index=>!openedSlots.includes(index))!
  if(action.poolId!==undefined&&action.poolId!==pool.id)return state
  if(pool.layout==='nine'?action.slot!==undefined:!Number.isSafeInteger(slot)||slot<0||slot>=LEGACY_SIZE||openedSlots.includes(slot))return state
  const card = remaining[Math.floor(clampRoll(action.roll) * remaining.length)]
  if (state.cards.some(c => c.uid === card.uid) || state.listings.some(l => l.card?.uid === card.uid) || state.gradingJobs.some(j => j.card.uid === card.uid)) return state
  return finish({...recordNightVisit(state,'blind'), cash:state.cash - pool.price, cards:[...state.cards, {...card,acquiredDay:state.day,costBasis:pool.price}], blindPool:{...pool, drawn:[...pool.drawn, card.uid], ...(pool.layout==='nine'?{}:{openedSlots:[...openedSlots,slot]}), ...(remaining.length === 1 ? {closed:{day:state.day, reason:'sold-out' as const}} : {})}}, action.id,
    [{kind:'purchase', amount:-pool.price, text:`10分盲盒 · 获得 ${displayName(card.name)} · 奖池剩余 ${remaining.length - 1}/${pool.cards.length}`}])
}

/** Call only for a newly generated business day; old saved auctions retain their original contents. */
export function normalizeTrueAuction(business: BusinessState): BusinessState {
  const a = business.auction
  return {...business, auction:{...a, title:`第 ${business.day} 天 · 真品卡牌拍卖`,
    clue:`${a.cards.length} 张真品卡牌公开展示，品相与参考价可逐张查看。所有卡牌及对手预算开场后固定。`,
    cards:a.cards.map(card => ({...card, authenticity:{counterfeit:false, quality:1, assessment:'genuine'}})),
    log:['拍卖师：本场为公开真品拍卖，卡牌内容与对手预算不会因刷新改变。']}}
}
