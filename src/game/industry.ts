import { gameRandom } from './random'
import { serialFor } from './authenticity'
import { ownerOf } from './owner'
import { market } from '../data/balance/market.json'
import { curatedPack } from './pack-catalog'
import { PULL_TIERS } from './pull-rates'
import { backlogNews, gradedLabel, gradingPauseNotice, museumMarketTitle, museumNews, pokemonLabel, rarityLabel, specialReports, theftNews } from './story/news'
import type { AgencyId, CertificateRecord, GameState, LedgerEntry, MarketEvent, MarketTarget, OwnedCard } from './types'

const TOPICS = ['theft', 'backlog', 'museum'] as const
type Topic = typeof TOPICS[number] | 'special'
type IndustryStory = { topic:Topic; start:number; end:number; title:string; bulletin:string; agency?:AgencyId; event?:MarketEvent }
type Report = keyof typeof market.specials
const reports = Object.keys(market.specials) as Report[]

function weeklyPick<T>(state: GameState, week: number, domain: string, choices: readonly T[]) {
  const random = gameRandom(state, `industry:${domain}:${Math.floor(week / choices.length)}`)
  const topics = [...choices]
  for(let i=topics.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1))
    ;[topics[i],topics[j]]=[topics[j],topics[i]]
  }
  return topics[week % topics.length]
}

function reportTarget({ kind, key }: typeof market.specials[Report]): MarketTarget {
  if (kind === 'pokemon') return { kind, key, label: pokemonLabel(key) }
  if (kind === 'graded') return { kind, key, label: gradedLabel }
  if (kind === 'set') {
    const pack = curatedPack(key)
    if (pack) return { kind, key, label: pack.name }
  }
  if (kind === 'rarity') {
    const tier = PULL_TIERS.find(item => item.id === key)
    if (tier) return { kind, key, label: rarityLabel(tier.codes, tier.label) }
  }
  throw new Error(`未知行情对象 ${kind} / ${key}`)
}

/** Specials occupy the two free days before the original three-day story. */
export function industryStory(state:GameState):IndustryStory|undefined {
  const week = Math.floor((state.day-1)/6)
  if (state.day <= week * 6 + 2) {
    const start = week * 6 + 1, end = start + 1
    const key = weeklyPick(state, week, 'special', reports)
    const rule = market.specials[key]
    const { title, description } = specialReports[key]
    const event = { id: `special-${start}`, title, description, target: reportTarget(rule), multiplier: rule.multiplier, startDay: start, endDay: end }
    return { topic: 'special', start, end, title, bulletin: description, event }
  }
  const timing=gameRandom(state,`industry:week:${week}`)
  const start=week*6+3+Math.floor(timing()*2),end=start+2
  if(state.day<start||state.day>end)return
  const topic=weeklyPick(state, week, 'cycle', TOPICS)
  if(topic==='theft')return {topic,start,end,...theftNews(state.day===end)}
  if(topic==='museum')return {topic,start,end,...museumNews,event:{
    id:`museum-${start}`,title:museumMarketTitle,description:museumNews.bulletin,target:{kind:'pokemon',key:'皮卡丘',label:'皮卡丘'},
    multiplier:market.museumMultiplier,startDay:start,endDay:end,
  }}
  const agencies:AgencyId[]=['CCIC','PCG','PSA']
  const agency=agencies[Math.floor(timing()*agencies.length)]
  return {topic,start,end,agency,...backlogNews(agency,end+1)}
}

export function gradingPause(state:GameState,agency:AgencyId) {
  const story=industryStory(state)
  return story?.topic==='backlog'&&story.agency===agency?gradingPauseNotice(story.end+1):undefined
}

function registeredNumber(card:OwnedCard) {
  if(!card.grade)return
  const key=card.certificateVersion ? card.uid+':issue:'+card.certificateVersion : card.uid
  return serialFor(card.gradingAgency??'CCIC',key)
}

export const certificateNumber=(card:OwnedCard)=>card.fakeSlab?.serial??registeredNumber(card)

function certificateDetails(card:OwnedCard):CertificateRecord['details'] {
  const {id,name,image,language,localId,number,setId,setName,source,grade,gradingAgency}=card
  if(!grade)return
  return {id,name,image,language,localId,number,setId,setName,source,grade,agency:gradingAgency??'CCIC'}
}

export function certificateRecord(state:GameState,input:string):CertificateRecord|undefined {
  const normalized=input.trim().toUpperCase()
  if(!normalized)return
  const record=state.certificateArchive?.find(r=>r.serial===normalized)
  if(record?.details)return record
  const cards=[...state.cards,...(state.commissions?.jobs.map(j=>j.card)??[]),...state.gradingJobs.filter(j=>j.balanceDue).map(j=>j.card),...state.listings.flatMap(l=>l.card?[l.card]:[]),...(state.business?.offers.map(o=>o.card)??[]),...(state.weeklyAuction?.lots.map(l=>l.card)??[]),
    ...(state.business?.auction.cards??[]),...(state.blindPool?.cards.filter(c=>!state.blindPool!.drawn.includes(c.uid))??[]),
    ...Object.values(state.blindPools??{}).flatMap(pool=>pool.cards.filter(c=>!pool.drawn.includes(c.uid)))]
  const card=cards.find(c=>registeredNumber(c)===normalized)
  if(!card)return record
  return {serial:normalized,revokesDay:card.certificateRevokesDay,...record,details:certificateDetails(card)}
}

export function queryCertificate(state:GameState,input:string):'有效'|'已注销'|'无记录' {
  const record=certificateRecord(state,input)
  if(!record)return '无记录'
  return record.revokesDay!==undefined&&record.revokesDay<=state.day?'已注销':'有效'
}

function remember(state:GameState,card:OwnedCard,soldDay?:number,revoke=false):GameState {
  const serial=registeredNumber(card)
  if(!serial)return state
  const archive=state.certificateArchive??[]
  const previous=archive.find(r=>r.serial===serial)
  if(!revoke&&previous?.details&&(soldDay===undefined||previous.soldDay!==undefined))return state
  const record:CertificateRecord={serial,details:certificateDetails(card),...previous}
  if(revoke)record.revokesDay=Math.min(previous?.revokesDay??state.day,state.day)
  else if(card.certificateRevokesDay!==undefined)record.revokesDay??=card.certificateRevokesDay
  if(soldDay!==undefined&&!card.fakeSlab)record.soldDay??=soldDay
  return {...state,certificateArchive:previous?archive.map(r=>r.serial===serial?record:r):[...archive,record]}
}

// An imitation label must never revoke the certificate it borrowed.
export const revokeCertificate=(state:GameState,card:OwnedCard)=>remember(state,card,undefined,true)

/** Only completed sales generate a possible later complaint, including automatic and auction sales. */
export function syncCertificates(previous:GameState,updated:GameState):GameState {
  let state=updated
  const business=state.business
  if(business&&previous.business?.day!==business.day){
    for(const offer of business.offers)if(offer.card.grade)state=remember(state,offer.card)
    for(const card of business.auction.cards)if(card.grade)state=remember(state,card)
  }
  if(state.customerVisits!==previous.customerVisits&&state.day===previous.day){
    for(const visit of (state.customerVisits??[]).slice(previous.customerVisits?.length??0)){
      const card=visit.purchased?previous.listings.find(l=>l.id===visit.listingId)?.card:undefined
      if(card)state=remember(state,card,previous.day)
    }
  }
  if(state.weeklyAuction&&state.weeklyAuction!==previous.weeklyAuction){
    const oldLots=previous.weeklyAuction?.lots
    for(const lot of state.weeklyAuction.lots){
      if(lot.status==='sold'&&!oldLots?.some(l=>l.card.uid===lot.card.uid&&l.status==='sold'))state=remember(state,lot.card,previous.day)
    }
  }
  if(state.day!==previous.day+1||!state.certificateArchive?.some(r=>r.revokesDay!==undefined&&r.revokesDay<=state.day&&r.soldDay!==undefined&&r.soldDay<state.day&&r.reviewedDay===undefined))return state
  const owner=ownerOf(state),entries:LedgerEntry[]=[]
  let reputation=owner.reputation
  const archive=state.certificateArchive.map(record=>{
    if(record.revokesDay===undefined||record.revokesDay>state.day||record.soldDay===undefined||record.soldDay>=state.day||record.reviewedDay!==undefined)return record
    if(gameRandom(state,`certificate-complaint:${record.serial}`)()<.70){
      const loss=Math.min(8,reputation)
      reputation-=loss
      entries.push({id:`certificate-claim-${record.serial}`,day:state.day,kind:'incident',amount:0,text:`买家投诉：售出的 ${record.serial} 已被注销，店铺声望 −${loss}。`})
    }
    return {...record,reviewedDay:state.day}
  })
  return {...state,certificateArchive:archive,owner:{...owner,reputation},ledger:[...entries,...state.ledger].slice(0,100)}
}

export function validCertificates(archive:CertificateRecord[],day:number) {
  const positive=(v:number)=>Number.isSafeInteger(v)&&v>=1
  const validDetails=({details:d,serial}:CertificateRecord)=>d===undefined||!!d&&
    ['PSA','BGS','CGC','PCG','CCIC'].includes(d.agency)&&serial.startsWith(d.agency+'-')&&
    Number.isFinite(d.grade)&&d.grade>=1&&d.grade<=10&&['ja','zh-tw'].includes(d.language)&&
    [d.id,d.name,d.localId,d.image,d.setId,d.setName,d.source].every(v=>typeof v==='string')&&
    (d.number===undefined||typeof d.number==='string')
  return Array.isArray(archive)&&new Set(archive.map(r=>r?.serial)).size===archive.length&&archive.every(r=>
    r&&typeof r.serial==='string'&&/^(PSA|BGS|CGC|PCG|CCIC)-[A-Z0-9]{10}$/.test(r.serial)&&validDetails(r)&&
    (r.revokesDay===undefined||positive(r.revokesDay))&&(r.soldDay===undefined||positive(r.soldDay)&&r.soldDay<=day)&&
    (r.reviewedDay===undefined||positive(r.reviewedDay)&&r.soldDay!==undefined&&r.reviewedDay>r.soldDay&&r.revokesDay!==undefined&&r.reviewedDay>=r.revokesDay&&r.reviewedDay<=day))
}
