import {displayName} from '../lib/locale'
import { recordFinance } from './accounting'
import { addCardCost } from './cost-basis'
import { appraise, appraisalBlock, appraisalRequiredLevel, APPRAISAL_COST, completeOwnerCraft, ownerCraftRemaining, ownerOf, skillLevel } from './owner'
import { unlockLevel } from './progression'
import type { CounterCustomer, GameAction, GameState, LedgerEntry, OwnedCard, ShelfAutomation, StaffMember, StaffRole, StaffState } from './types'

interface StaffDefinition { role: StaffRole; label: string; level: number; hireFee: number; wage: number; charm?: number; description: string }
export const STAFF_ROLES: readonly StaffDefinition[] = [
  { role:'guide', label:'导购', level:2, hireFee:600, wage:80, charm:2, description:'魅力 2，每点魅力增加 1 位来客；从下一次生成营业日名单起生效。' },
  { role:'cashier', label:'收银员', level:3, hireFee:1000, wage:120, description:'独立接待低价零售；店铺 Lv.4 后可委托自动补货和定价。' },
  { role:'appraiser', label:'鉴定师', level:3, hireFee:1000, wage:120, description:'鉴定能力 Lv.2，每天鉴定 6 次，不消耗店主体力。' },
  { role:'restorer', label:'修复员', level:4, hireFee:1600, wage:180, description:'每天提供 3 次修复服务，材料费与修复风险另计。' },
  { role:'forger', label:'制假员', level:5, hireFee:2600, wage:260, description:'每天 2 次虚构卡片伪装，每次 ¥200；原有假卡来源与瑕疵保留。' },
]
const LIMITS: Partial<Record<StaffRole,number>> = { restorer:3, appraiser:6, forger:2 }
const definition = (role: StaffRole) => STAFF_ROLES.find(s=>s.role===role)
const positiveAmount = (n:number) => Number.isSafeInteger(n)&&n>=1&&n<=1_000_000

export function staffOf(state: GameState): StaffState {
  return state.staff ?? { members:[], highPriceThreshold:300, day:state.day, uses:{} }
}
export function activeStaff(state: GameState, role: StaffRole): StaffMember | undefined {
  return staffOf(state).members.find(m=>m.role===role&&m.paidDay===state.day)
}
export function staffOffer(state:GameState,role:StaffRole) {
  const job=definition(role)!
  const member=staffOf(state).members.find(m=>m.role===role)
  const working=member?.paidDay===state.day
  const cost=working?0:job.wage+(member?0:job.hireFee)
  const shortfall=Math.max(0,cost-state.cash)
  return {job,member,working,cost,shortfall,canHire:!working&&!shortfall&&(!!member||unlockLevel(state)>=job.level)}
}
const currentStaff = (state:GameState): StaffState => {
  const staff=staffOf(state)
  return staff.day===state.day?staff:{...staff,day:state.day,uses:{}}
}
function save(state:GameState,id:string,entries:Omit<LedgerEntry,'id'|'day'>[]=[]):GameState {
  const added=entries.map((entry,i)=>({...entry,id:`${id}-${i}`,day:state.day}))
  return {...state,processed:[...state.processed,id].slice(-500),ledger:[...added,...state.ledger].slice(0,100),finance:recordFinance(state,added)}
}

export function prepareStaffDay(state: GameState): GameState {
  if(!state.staff)return state
  let next:GameState=state.staff.day===state.day?state:{...state,staff:currentStaff(state)}
  for(const member of next.staff!.members){
    const role=definition(member.role)!
    if(member.paidDay===state.day||next.cash<role.wage)continue
    next=save({...next,cash:next.cash-role.wage,staff:{...next.staff!,members:next.staff!.members.map(m=>m.role===member.role?{...m,paidDay:state.day}:m)}},`staff-wage-${state.day}-${member.role}`,[{kind:'rest',amount:-role.wage,text:`${role.label} · 第 ${state.day} 天工资`}])
  }
  return next
}
export function creditStaffWork(state:GameState,role:StaffRole):GameState {
  const staff=currentStaff(state), member=activeStaff(state,role)
  if(!member)return state
  return {...state,staff:{...staff,members:staff.members.map(m=>m.role===role?{...m,skillXp:(m.skillXp??0)+12}:m)}}
}
export const staffAppraisalLevel=(state:GameState)=>Math.min(5,1+skillLevel(staffOf(state).members.find(person=>person.role==='appraiser')?.skillXp??0))
// A completed inspection already has a persisted daily-use entry in older saves.
// Express the same time budget as stamina without maintaining two mutable counters.
export const APPRAISER_MAX_STAMINA = LIMITS.appraiser! * APPRAISAL_COST
export function appraiserStamina(state:GameState) {
  if(!activeStaff(state,'appraiser'))return 0
  return Math.max(0,APPRAISER_MAX_STAMINA-(currentStaff(state).uses.appraiser??0)*APPRAISAL_COST)
}
export function isMentorAppraisal(state:GameState,card:OwnedCard) {
  const guest=state.reception?.active
  return state.day===1&&card.uid.startsWith('mentor-')&&guest?.kind==='sell'&&
    currentTradeCard(state,guest)?.uid===card.uid
}
export function appraisalOption(state:GameState,card:OwnedCard,operator:'owner'|'staff') {
  const owner=ownerOf(state),employee=operator==='staff'
  if(!employee&&isMentorAppraisal(state,card)){
    const level=5,reason=appraisalBlock(card,level)
    return {level,requiredLevel:appraisalRequiredLevel(card),stamina:owner.stamina,maxStamina:100,cost:0,available:!reason,reason}
  }
  const level=employee?staffAppraisalLevel(state):skillLevel(owner.appraisalXp)
  const stamina=employee?appraiserStamina(state):owner.stamina
  const reason=employee&&!activeStaff(state,'appraiser')?'鉴定师未在岗':
    appraisalBlock(card,level)||(stamina<APPRAISAL_COST?'体力不足':'')
  return {level,requiredLevel:appraisalRequiredLevel(card),stamina,maxStamina:employee?APPRAISER_MAX_STAMINA:100,cost:APPRAISAL_COST,available:!reason,reason}
}
export function guideBonus(state: GameState): number {
  const guide=activeStaff(state,'guide')
  const ownerCharm=Math.floor((skillLevel(ownerOf(state).charmXp??0)-1)/2)
  const staffCharm=guide?(definition('guide')?.charm??0)+Math.floor((skillLevel(guide.skillXp??0)-1)/2):0
  return ownerCharm+staffCharm
}
export function repairRemaining(state: GameState): number {
  return activeStaff(state,'restorer')?Math.max(0,3-(currentStaff(state).uses.restorer??0)):0
}
export function consumeStaffUse(state: GameState, role: StaffRole): GameState {
  const limit=LIMITS[role],staff=currentStaff(state),used=staff.uses[role]??0
  if(!limit||!activeStaff(state,role)||used>=limit)return state
  return creditStaffWork({...state,staff:{...staff,uses:{...staff.uses,[role]:used+1}}},role)
}

function currentTradeCard(state:GameState,guest:CounterCustomer|undefined):OwnedCard|undefined {
  if(state.reception?.day!==state.day||!guest||guest.stage!=='negotiating')return
  const item=guest.items?.[guest.itemIndex??0]
  if(guest.items&&(!item||item.status!=='pending'))return
  if(guest.kind==='buy'){
    const listingId=item?.listingId??guest.listingId
    return state.listings.find(listing=>listing.id===listingId)?.card
  }
  if(state.business?.day!==state.day)return
  const offerId=item?.offerId??guest.offerId
  return state.business.offers.find(o=>o.id===offerId&&o.status==='open'&&o.expiresDay>=state.day)?.card
}
export function appraisalCard(state:GameState,uid:string):OwnedCard|undefined {
  const own=state.cards.find(c=>c.uid===uid)??state.listings.find(l=>!l.consignment&&l.card?.uid===uid)?.card
  if(own)return own
  return [currentTradeCard(state,state.reception?.active),currentTradeCard(state,state.reception?.retail)].find(c=>c?.uid===uid)
}
export function replaceAppraised(state:GameState,checked:OwnedCard):GameState {
  const replace=(card:OwnedCard)=>card.uid===checked.uid?checked:card
  const guest=(g:CounterCustomer|undefined)=>g?{...g,items:g.items?.map(item=>item.card?{...item,card:replace(item.card)}:item)}:undefined
  return {...state,cards:state.cards.map(replace),listings:state.listings.map(l=>l.card?{...l,card:replace(l.card)}:l),
    business:state.business?{...state.business,offers:state.business.offers.map(o=>({...o,card:replace(o.card)}))}:undefined,
    reception:state.reception?{...state.reception,active:guest(state.reception.active),retail:guest(state.reception.retail)}:undefined}
}

export function staffReducer(state:GameState,action:GameAction):GameState|undefined {
  if(!['HIRE_STAFF','FIRE_STAFF','SET_STAFF_THRESHOLD','FORGE_CARD','STAFF_APPRAISE'].includes(action.type))return
  if(!('id' in action)||!action.id||state.processed.includes(action.id))return state
  const staff=currentStaff(state)
  if(action.type==='HIRE_STAFF'){
    const role=definition(action.role)
    if(!role)return state
    const {member:existing,cost:fee,canHire}=staffOffer(state,action.role)
    if(!canHire)return state
    const member:StaffMember=existing?{...existing,paidDay:state.day}:{role:role.role,name:role.label,hiredDay:state.day,paidDay:state.day}
    return save({...state,cash:state.cash-fee,staff:{...staff,members:existing?staff.members.map(m=>m.role===member.role?member:m):[...staff.members,member]}},action.id,[{kind:'rest',amount:-fee,text:existing?`${role.label} · 补付今日工资`:`招募${role.label} · 招募费 ¥${role.hireFee} + 今日工资 ¥${role.wage}`}])
  }
  if(action.type==='FIRE_STAFF'){
    if(!staff.members.some(m=>m.role===action.role))return state
    return save({...state,staff:{...staff,members:staff.members.filter(m=>m.role!==action.role)}},action.id)
  }
  if(action.type==='SET_STAFF_THRESHOLD'){
    if(!positiveAmount(action.amount)||staff.highPriceThreshold===action.amount)return state
    return save({...state,staff:{...staff,highPriceThreshold:action.amount}},action.id)
  }
  if(action.type==='STAFF_APPRAISE'){
    const card=appraisalCard(state,action.uid)
    if(!card)return state
    const option=appraisalOption(state,card,'staff')
    if(!option.available)return state
    const result=appraise(card,option.level)
    if(!result)return state
    const checked={...result,authenticity:{...card.authenticity,...result.authenticity!}}
    return save(consumeStaffUse(replaceAppraised(state,checked),'appraiser'),action.id)
  }
  if(action.type==='FORGE_CARD'){
    const manual=action.operator==='owner'
    if (state.cash<200 || (manual
      ? unlockLevel(state)<definition('forger')!.level||!ownerCraftRemaining(state,'forge')
      : !activeStaff(state,'forger')||(staff.uses.forger??0)>=2)) return state
    const card=state.cards.find(c=>c.uid===action.uid),a=card?.authenticity
    if(!card||card.grade!==undefined||!a?.counterfeit||a.certified||a.forged||manual&&a.assessment!=='counterfeit')return state
    const quality=manual?Math.max(a.quality,Math.min(3,skillLevel(ownerOf(state).forgeryXp??0))) as 1|2|3:3
    const changed:OwnedCard={...addCardCost(card,200),authenticity:{...a,quality,forged:true,assessment:'unverified',checkedLevel:undefined}}
    const worked={...state,cash:state.cash-200,cards:state.cards.map(c=>c.uid===card.uid?changed:c)}
    return save(manual?completeOwnerCraft(worked,'forge'):consumeStaffUse(worked,'forger'),action.id,[{kind:'rest',amount:-200,text:`${manual?'店长':'制假员'} · ${displayName(card.name)} 游戏内伪装处理`}])
  }
  return state
}

export function validStaff(staff:StaffState,currentDay:number):boolean {
  const integer=(n:unknown,min:number,max:number)=>Number.isSafeInteger(n)&&Number(n)>=min&&Number(n)<=max
  if(!staff||!integer(staff.day,1,currentDay)||!positiveAmount(staff.highPriceThreshold)||!Array.isArray(staff.members)||staff.members.length>5||!staff.uses||typeof staff.uses!=='object'||Array.isArray(staff.uses))return false
  if(!staff.members.every(m=>m&&!!definition(m.role)&&typeof m.name==='string'&&m.name.length>0&&m.name.length<=100&&integer(m.hiredDay,1,currentDay)&&integer(m.paidDay,m.hiredDay,currentDay)&&(m.skillXp===undefined||integer(m.skillXp,0,1_000_000_000))))return false
  if(new Set(staff.members.map(m=>m.role)).size!==staff.members.length)return false
  if(staff.shelves!==undefined&&!validShelfAutomation(staff.shelves))return false
  return Object.entries(staff.uses).every(([role,count])=>!!definition(role as StaffRole)&&integer(count,0,LIMITS[role as StaffRole]??0))
}

export function validShelfAutomation(settings: ShelfAutomation): boolean {
  return !!settings && typeof settings.autoRestock==='boolean' && typeof settings.autoPrice==='boolean'
    && Number.isSafeInteger(settings.cardTarget) && settings.cardTarget>=1 && settings.cardTarget<=12
    && (settings.packTarget===undefined||Number.isSafeInteger(settings.packTarget) && settings.packTarget>=1 && settings.packTarget<=30)
}
