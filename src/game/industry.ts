import { gameRandom, seedHash } from './random'
import { ownerOf } from './owner'
import type { AgencyId, CertificateRecord, GameState, LedgerEntry, OwnedCard } from './types'

const TOPICS = ['theft', 'backlog', 'museum'] as const
type Topic = typeof TOPICS[number]
type IndustryStory = { topic:Topic; start:number; end:number; title:string; bulletin:string; agency?:AgencyId }

/** A save shuffles three headlines per 18 days. Reading the newspaper consumes no rolls. */
export function industryStory(state:GameState):IndustryStory|undefined {
  const week = Math.floor((state.day-1)/6)
  const cycle = Math.floor(week/3)
  const random = gameRandom(state,`industry:cycle:${cycle}`)
  const topics = [...TOPICS]
  for(let i=topics.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1))
    ;[topics[i],topics[j]]=[topics[j],topics[i]]
  }
  const timing=gameRandom(state,`industry:week:${week}`)
  const start=week*6+3+Math.floor(timing()*2),end=start+2
  if(state.day<start||state.day>end)return
  const topic=topics[week%3]
  if(topic==='theft')return {topic,start,end,title:'运送评级卡的货箱失窃',bulletin:state.day===end?'PSA 已注销核实失窃的评级卡编号。':'一批 PSA 封装卡在途中失窃。机构正在核对编号。'}
  if(topic==='museum')return {topic,start,end,title:'灰毡帽又排起长队',bulletin:'美术馆联名引发抢购，皮卡丘单卡需求上涨 30%。'}
  const agencies:AgencyId[]=['CCIC','PCG','PSA']
  const agency=agencies[Math.floor(timing()*agencies.length)]
  return {topic,start,end,agency,title:`${agency} 经济批次暂停收件`,bulletin:`积压订单挤满库房。第 ${end+1} 天恢复收件，已受理的委托照常返件。`}
}

export function gradingPause(state:GameState,agency:AgencyId) {
  const story=industryStory(state)
  return story?.topic==='backlog'&&story.agency===agency?`经济批次停收 · 第 ${story.end+1} 天恢复`:undefined
}

export function certificateNumber(card:OwnedCard) {
  if(!card.grade)return
  const agency=card.gradingAgency??'CCIC'
  const first=seedHash(`serial:a:${card.uid}`).toString(36).toUpperCase().padStart(7,'0')
  const last=seedHash(`serial:b:${card.uid}`).toString(36).toUpperCase().slice(-3).padStart(3,'0')
  return `${agency}-${first}${last}`
}

export function queryCertificate(state:GameState,input:string):'有效'|'已注销'|'无记录' {
  const normalized=input.trim().toUpperCase()
  if(!normalized)return '无记录'
  const record=state.certificateArchive?.find(r=>r.serial===normalized)
  if(record)return record.revokesDay!==undefined&&record.revokesDay<=state.day?'已注销':'有效'
  const cards=[...state.cards,...state.listings.flatMap(l=>l.card?[l.card]:[]),...(state.business?.offers.map(o=>o.card)??[]),...(state.weeklyAuction?.lots.map(l=>l.card)??[]),
    ...(state.business?.auction.cards??[]),...(state.blindPool?.cards.filter(c=>!state.blindPool!.drawn.includes(c.uid))??[])]
  const card=cards.find(c=>certificateNumber(c)===normalized)
  if(!card)return '无记录'
  return card.certificateRevokesDay!==undefined&&card.certificateRevokesDay<=state.day?'已注销':'有效'
}

function remember(state:GameState,card:OwnedCard,soldDay?:number):GameState {
  const serial=certificateNumber(card)
  if(!serial)return state
  const archive=state.certificateArchive??[]
  const previous=archive.find(r=>r.serial===serial)
  if(previous&&(soldDay===undefined||previous.soldDay!==undefined))return state
  const record:CertificateRecord={serial,...previous,...(card.certificateRevokesDay!==undefined?{revokesDay:card.certificateRevokesDay}:{}),...(soldDay!==undefined?{soldDay}:{})}
  return {...state,certificateArchive:previous?archive.map(r=>r.serial===serial?record:r):[...archive,record]}
}

/** Only completed sales generate a possible later complaint, including automatic and auction sales. */
export function syncCertificates(previous:GameState,updated:GameState):GameState {
  let state=updated
  if(state.business&&previous.business?.day!==state.business.day){
    for(const offer of state.business.offers)if(offer.card.grade)state=remember(state,offer.card)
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
  return Array.isArray(archive)&&new Set(archive.map(r=>r?.serial)).size===archive.length&&archive.every(r=>
    r&&typeof r.serial==='string'&&/^(PSA|BGS|CGC|PCG|CCIC)-[A-Z0-9]{10}$/.test(r.serial)&&
    (r.revokesDay===undefined||positive(r.revokesDay))&&(r.soldDay===undefined||positive(r.soldDay)&&r.soldDay<=day)&&
    (r.reviewedDay===undefined||positive(r.reviewedDay)&&r.soldDay!==undefined&&r.reviewedDay>r.soldDay&&r.revokesDay!==undefined&&r.reviewedDay>=r.revokesDay&&r.reviewedDay<=day))
}
