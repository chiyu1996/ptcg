import { recordFinance } from './accounting'
import { confirmOwnedCard, fakeSlabFor } from './authenticity'
import { COMMISSION_RATES, FAKE_SLAB_GRADE, commissionCapacity, commissionDays, commissionFee, commissionTargetPrice } from './commission-rates'
import { assessCondition, conditionOf, reduceWear } from './condition'
import { addCardCost } from './cost-basis'
import { validAgencyScore } from './grading-instrument'
import { revokeCertificate } from './industry'
import { unlockLevel } from './progression'
import { gameRandom } from './random'
import { scoring } from './scoring'
import { cardValue } from './valuation'
import type { AgencyId, CommissionKind, CommissionTier, FakeSlab, GameAction, GameState, LedgerEntry, OwnedCard, RestorationRecord } from './types'
export * from './commission-rates'

export interface CommissionRequest {
  kind: CommissionKind
  tier: CommissionTier
  uids: string[]
  agency?: AgencyId
  grade?: number
}
export interface CommissionAction extends CommissionRequest {type:'COMMISSION'; id:string; total:number}
export interface CommissionRecord {
  id:string; kind:CommissionKind; tier:CommissionTier; day:number; dueDay:number
  uid:string; name:string; fee:number; result:string
  crackDamage?:boolean
  repair?:RestorationRecord['outcome']
}
export interface CommissionJob extends CommissionRecord {
  card:OwnedCard
  label?:FakeSlab
}
export interface CommissionState { jobs:CommissionJob[]; history:CommissionRecord[] }

const names = {repair:'修复',crack:'拆壳',crackRepair:'拆壳并修复',disguise:'假卡伪装',fakeSlab:'虚假评级'} as const
const historyLimit=500
const cracks=(kind:CommissionKind)=>kind==='crack'||kind==='crackRepair'
const repairs=(kind:CommissionKind)=>kind==='repair'||kind==='crackRepair'
const forges=(kind:CommissionKind)=>kind==='disguise'||kind==='fakeSlab'
const repairable=(id:string)=>id!=='factory-line'
const validTarget=(agency:AgencyId,grade:number)=>typeof agency==='string'&&Object.hasOwn(scoring.agencies,agency)&&validAgencyScore(grade,agency)
const validSelection=(kind:CommissionKind,tier:CommissionTier)=>typeof kind==='string'&&typeof tier==='string'&&
  Object.hasOwn(names,kind)&&Object.hasOwn(COMMISSION_RATES,tier)
const unlocked=(state:GameState,kind:CommissionKind)=>unlockLevel(state)>=(forges(kind)?5:4)

/** Jobs and receipts are mutually exclusive. Immediate work still uses today's capacity. */
export function commissionRemaining(state:GameState,kind:CommissionKind,tier:CommissionTier) {
  const {jobs,history}=state.commissions??{jobs:[],history:[]}
  const today=[...jobs,...history].filter(r=>r.day===state.day&&r.tier===tier)
  const left=(service:CommissionKind,uses:(kind:CommissionKind)=>boolean)=>
    commissionCapacity(service,tier)-today.filter(r=>uses(r.kind)).length
  if(forges(kind))return left(kind,forges)
  const crack=left('crack',cracks),repair=left('repair',repairs)
  return kind==='crackRepair'?Math.min(crack,repair):kind==='crack'?crack:repair
}

export function commissionProblem(state:GameState,card:OwnedCard,kind:CommissionKind):string {
  if(!unlocked(state,kind))return '需店铺 Lv.'+(forges(kind)?5:4)
  if(state.gradingReview&&state.gradingReview!=='seen'&&state.gradingReview.uid===card.uid)return '请先完成评级复盘'
  return cardProblem(card,kind)
}

function cardProblem(card:OwnedCard,kind:CommissionKind):string {
  const slab=!!(card.fakeSlab||card.grade)
  if(kind==='fakeSlab')return card.fakeSlab?'已有虚假评级标签':''
  if(cracks(kind)&&!slab)return '请选择评级卡'
  if(!cracks(kind)&&slab)return '请先拆壳'
  if(repairs(kind)){
    if((card.restoration?.length??0)>=3)return '已达三次修复上限'
    if(!conditionOf(card).defects.some(d=>repairable(d.id)))return '没有可修复的损伤'
  }
  if(kind==='disguise'){
    const a=card.authenticity
    if(!a?.counterfeit||a.assessment!=='counterfeit')return '仅限已识破的假卡'
    if(a.forged)return '已经伪装过'
  }
  return ''
}

export function commissionQuote(state:GameState,request:CommissionRequest) {
  const {kind,tier,uids,agency='PSA',grade}=request
  const rows:{card:OwnedCard;fee:number;reason:string}[]=[]
  if(!validSelection(kind,tier)||!Array.isArray(uids))
    return {total:0,remaining:0,dueDay:state.day,reason:'委托选项无效',rows}
  const remaining=commissionRemaining(state,kind,tier),dueDay=state.day+commissionDays(kind,tier)
  const targetOK=kind!=='fakeSlab'||(grade===undefined||grade===FAKE_SLAB_GRADE)&&validTarget(agency,FAKE_SLAB_GRADE)
  let reason=!targetOK?'所选机构或分数无效':!uids.length?'请选择卡片':
    new Set(uids).size!==uids.length?'不能重复选择同一张卡':''
  const owned=new Map(uids.length?state.cards.map(c=>[c.uid,c] as const):[])
  for(const uid of uids){
    const card=owned.get(uid)
    if(!card){reason||='所选卡片已不在卡册中';continue}
    const problem=commissionProblem(state,card,kind)
    const fee=targetOK?commissionFee(commissionTargetPrice(card,kind,agency,grade),kind,tier):0
    rows.push({card,fee,reason:problem})
    if(problem)reason||=card.name+' · '+problem
  }
  const total=rows.reduce((n,row)=>n+row.fee,0)
  if(uids.length>remaining)reason||='今日剩余名额不足，仅余 '+remaining+' 张'
  if(state.cash<total)reason||='现金不足，还差 ¥'+(total-state.cash)
  const auction=state.business?.auction
  if(auction?.session&&auction.leader==='player'&&auction.session.calls<3&&state.cash-total<auction.currentBid)
    reason||='请预留拍卖出价所需现金'
  return {rows,total,remaining,dueDay,reason}
}

/** Freeze each independent draw on the physical card's attempt, never on the click or batch order. */
function makeJob(state:GameState,action:CommissionAction,card:OwnedCard,fee:number,dueDay:number,index:number):CommissionJob {
  const {kind,tier}=action,rate=COMMISSION_RATES[tier]
  const job:CommissionJob={id:action.id+'-'+index,kind,tier,day:state.day,dueDay,uid:card.uid,
    name:card.name,fee,card:addCardCost(card,fee),result:''}
  const results:string[]=[]
  if(cracks(kind)){
    job.crackDamage=gameRandom(state,'crack:'+card.uid+':'+(card.certificateVersion??0))()*100<rate.crackDamage
    results.push(job.crackDamage?'拆壳新增压痕':'拆壳完好')
  }
  if(repairs(kind)){
    const roll=gameRandom(state,'restore:'+card.uid+':'+(card.restoration?.length??0))()*100
    job.repair=roll<rate.improve?'improved':roll<rate.improve+rate.unchanged?'unchanged':'damaged'
    results.push({improved:'瑕疵改善',unchanged:'未见改善',damaged:'修复新增压痕'}[job.repair])
  }
  if(kind==='disguise')results.push('伪装完成')
  if(kind==='fakeSlab'){
    job.label=fakeSlabFor(card,action.agency??'PSA',FAKE_SLAB_GRADE,state)
    if(card.forgeTier)job.label.originalTier=card.forgeTier
    results.push('已加虚假标签 '+job.label.agency+' '+job.label.grade+' 分')
  }
  job.result=results.join(' · ')
  return job
}

function changeCondition(card:OwnedCard,outcome:RestorationRecord['outcome'],id:string):OwnedCard {
  const original=card.condition??conditionOf(card),defects=[...original.defects]
  if(outcome==='improved'){
    const deductions=assessCondition(original).deductions.filter(d=>repairable(d.defectId))
    if(!deductions.length)return card
    const worst=deductions.reduce((a,b)=>a.points>=b.points?a:b)
    const index=defects.findIndex(d=>d.id===worst.defectId),mark=reduceWear(defects[index])
    if(mark)defects[index]=mark
    else defects.splice(index,1)
  }else if(outcome==='damaged'){
    if(defects.length>=32)defects.splice(defects.findIndex(d=>repairable(d.id)),1)
    while(defects.some(d=>d.id===id))id+='-'
    defects.push({id,kind:'dent',face:'front',severity:3,x:36,y:42,size:4,angle:12})
  }
  return {...card,condition:{version:1,defects},
    inspectedDefectIds:card.inspectedDefectIds?.filter(found=>defects.some(d=>d.id===found))}
}

function finishCard(job:CommissionJob):OwnedCard {
  let card=job.card
  if(cracks(job.kind)){
    const auth=card.authenticity
    card={...card,cracked:true,grade:undefined,gradingAgency:undefined,gradingRule:undefined,
      certificateRevokesDay:undefined,certificateVersion:(card.certificateVersion??0)+1,
      forgeTier:card.fakeSlab?card.fakeSlab.originalTier:card.forgeTier,fakeSlab:undefined,slabExposed:undefined,
      authenticity:auth?.certified?{...auth,certified:undefined,assessment:'unverified'}:auth,
      value:cardValue(card)}
    if(job.crackDamage)card=changeCondition(card,'damaged','crack-'+job.id)
  }
  if(job.repair){
    const beforeGrade=assessCondition(conditionOf(card)).grade
    card=changeCondition(card,job.repair,'repair-'+job.id)
    const fee=job.fee-(job.kind==='crackRepair'?COMMISSION_RATES[job.tier].crackFee:0)
    const record={id:job.id,day:job.dueDay,fee,tier:job.tier,outcome:job.repair,
      beforeGrade,afterGrade:assessCondition(conditionOf(card)).grade}
    card={...card,restoration:[...(card.restoration??[]),record]}
  }
  if(job.kind==='disguise'){
    card={...card,forgeTier:job.tier,authenticity:{...card.authenticity!,quality:3,forged:true,
      assessment:'unverified',checkedLevel:undefined}}
  }
  if(job.label)card={...card,forgeTier:job.tier,fakeSlab:job.label,slabExposed:undefined}
  return card
}

/** Called on the advanced state. Immediate work follows the same path as overnight returns. */
export function returnCommissions(state:GameState):GameState {
  const queue=state.commissions
  if(!queue?.jobs.some(job=>job.dueDay<=state.day))return state
  let next=state
  const jobs:CommissionJob[]=[],receipts:CommissionRecord[]=[],cards:OwnedCard[]=[]
  for(const job of queue.jobs){
    if(job.dueDay>state.day){jobs.push(job);continue}
    if(cracks(job.kind)&&job.card.grade)next=revokeCertificate(next,job.card)
    cards.push(confirmOwnedCard(finishCard(job)))
    const {id,uid,kind,tier,day,dueDay,name,fee,result}=job
    receipts.push({id,uid,kind,tier,day,dueDay,name,fee,result,repair:job.repair,crackDamage:job.crackDamage})
  }
  return {...next,cards:[...next.cards,...cards],
    commissions:{jobs,history:[...receipts,...queue.history].slice(0,historyLimit)}}
}

export function commissionReducer(state:GameState,action:GameAction):GameState|undefined {
  if(action.type!=='COMMISSION')return
  if(!action.id||state.processed.includes(action.id))return state
  const {rows,reason,total,dueDay}=commissionQuote(state,action)
  if(reason||action.total!==total)return state
  const queue=state.commissions??{jobs:[],history:[]}
  const jobs=rows.map(({card,fee},i)=>makeJob(state,action,card,fee,dueDay,i))
  const known=new Set([...queue.jobs,...queue.history].map(r=>r.id))
  if(jobs.some(j=>known.has(j.id)))return state
  const uids=new Set(action.uids)
  const entry:LedgerEntry={id:action.id+'-0',kind:'commission',day:state.day,amount:-total,
    text:'工作室 · '+COMMISSION_RATES[action.tier].label+names[action.kind]+' '+rows.length+' 张'}
  return returnCommissions({...state,cash:state.cash-total,cards:state.cards.filter(c=>!uids.has(c.uid)),
    commissions:{jobs:[...queue.jobs,...jobs],history:queue.history},
    processed:[...state.processed,action.id].slice(-500),ledger:[entry,...state.ledger].slice(0,100),
    finance:recordFinance(state,[entry])})
}

/** The card and the frozen decisions are checked separately. Never re-price or re-roll an old job. */
export function validCommissions(state:GameState,validCard:(card:OwnedCard)=>boolean):boolean {
  const queue=state.commissions
  if(queue===undefined)return true
  if(!queue||!Array.isArray(queue.jobs)||!Array.isArray(queue.history)||queue.history.length>historyLimit)return false
  const ids=new Set<string>(),uids=new Set<string>(),counts=new Map<string,number>()
  function validRecord(r:CommissionRecord) {
    if(!r||typeof r.id!=='string'||!r.id||ids.has(r.id)||typeof r.name!=='string'||typeof r.uid!=='string'||
      typeof r.result!=='string'||!r.result||
      (r.crackDamage!==undefined&&typeof r.crackDamage!=='boolean')||
      (r.repair!==undefined&&!['improved','unchanged','damaged'].includes(r.repair))||!Number.isSafeInteger(r.day)||r.day<1||r.day>state.day||
      !Number.isSafeInteger(r.fee)||r.fee<=0||!validSelection(r.kind,r.tier)||
      !Number.isSafeInteger(r.dueDay)||r.dueDay!==r.day+commissionDays(r.kind,r.tier))return false
    ids.add(r.id)
    for(const service of ['repair','crack','disguise'] as const){
      const uses={repair:repairs,crack:cracks,disguise:forges}[service]
      if(!uses(r.kind))continue
      const key=[r.day,r.tier,service].join('-'),count=(counts.get(key)??0)+1
      if(count>commissionCapacity(service,r.tier))return false
      counts.set(key,count)
    }
    return true
  }
  if(!queue.history.every(r=>validRecord(r)&&r.dueDay<=state.day))return false
  return queue.jobs.every(j=>{
    if(!validRecord(j)||j.dueDay<=state.day||!j.card||!validCard(j.card)||j.uid!==j.card.uid||
      uids.has(j.uid)||cardProblem(j.card,j.kind))return false
    uids.add(j.uid)
    if(cracks(j.kind)?typeof j.crackDamage!=='boolean'||j.tier==='master'&&j.crackDamage:j.crackDamage!==undefined)return false
    if(repairs(j.kind)?!['improved','unchanged','damaged'].includes(j.repair!)||
      j.tier==='master'&&j.repair==='damaged':j.repair!==undefined)return false
    const label=j.label
    if(j.kind!=='fakeSlab')return label===undefined
    return !!label&&validTarget(label.agency,label.grade)&&typeof label.serial==='string'&&
      label.serial.startsWith(label.agency+'-')&&/^[A-Z]+-[A-Z0-9]{10}$/.test(label.serial)&&label.originalTier===j.card.forgeTier
  })
}
