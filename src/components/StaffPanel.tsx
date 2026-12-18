import { useState } from 'react'
import { useWindowBack } from '../hooks/useWindow'
import { CircleDollarSign, Handshake, ScanSearch, Sparkles, UsersRound, Wrench } from './PixelIcons'
import { money } from '../game/catalog'
import { appraisalRequiredLevel, APPRAISAL_COST, ownerCraftRemaining, ownerOf, skillLevel } from '../game/owner'
import { unlockLevel } from '../game/progression'
import { activeStaff, appraisalOption, APPRAISER_MAX_STAMINA, appraiserStamina, repairRemaining, STAFF_ROLES, staffAppraisalLevel, staffOf, staffOffer } from '../game/staff'
import { residentVisit } from '../game/resident'
import type { GameAction, GameState, OwnedCard, StaffRole } from '../game/types'
import { newId } from '../lib/crypto-random'
import { displayName } from '../lib/locale'
import '../styles/components/staff.css'
import { TrainerSpriteImage } from './TrainerSpriteImage'
import { ShelfAutomation } from './ShelfAutomation'
import { featureUnlocked } from '../game/unlocks'

export interface StaffPanelProps {
  state: GameState
  act: (action: GameAction, message: string) => boolean
  detail: (card: OwnedCard) => void
  returnToCounter: () => void
}
const ROLE_ICONS = { guide:Handshake, cashier:CircleDollarSign, appraiser:ScanSearch, restorer:Wrench, forger:Sparkles }
const remaining = (state:GameState,role:StaffRole,limit:number) => activeStaff(state,role)?Math.max(0,limit-(state.staff?.day===state.day?state.staff.uses[role]??0:0)):0

function HireButton({state,act,role}:Pick<StaffPanelProps,'state'|'act'>&{role:StaffRole}) {
  const {job,working,member,cost,shortfall,canHire}=staffOffer(state,role)
  if(working)return null
  const action=member?'补付工资':'招募'
  return <button className="button primary staff-hire" disabled={!canHire}
    onClick={()=>act({type:'HIRE_STAFF',role,id:newId()},'')}>
    {shortfall?`${job.label} · 还差 ${money(shortfall)}`:`${action}${job.label} · ${money(cost)}`}
  </button>
}

export function StaffPanel({state,act,detail,returnToCounter}:StaffPanelProps) {
  const staff=staffOf(state),level=unlockLevel(state)
  const availableRoles=STAFF_ROLES.filter(r=>r.level<=level)
  const lesson=residentVisit(state)?.kind==='appraisal'
  if(lesson)availableRoles.sort((a,b)=>Number(b.role==='appraiser')-Number(a.role==='appraiser'))
  const [threshold,setThreshold]=useState(String(staff.highPriceThreshold))
  const [service,setService]=useState<'crew'|'cashier'|'appraiser'|'forger'>('crew')
  const [dismiss,setDismiss]=useState<StaffRole>()
  useWindowBack(dismiss ? ()=>setDismiss(undefined) : undefined)
  const [appraisalId,setAppraisalId]=useState(''),[disguiseId,setDisguiseId]=useState('')
  const [operator,setOperator]=useState<'owner'|'staff'>('owner')
  const thresholdValue=Number(threshold),validThreshold=Number.isSafeInteger(thresholdValue)&&thresholdValue>0&&thresholdValue<=1_000_000
  const appraiserLevel=staffAppraisalLevel(state)
  const professional=!!activeStaff(state,'appraiser'),selectedOperator=professional?operator:'owner',owner=ownerOf(state)
  const appraisable=[...state.cards,...state.listings.flatMap(l=>l.card&&!l.consignment?[l.card]:[])].filter(c=>!c.grade&&c.authenticity?.assessment!=='genuine'&&c.authenticity?.assessment!=='counterfeit')
  const disguised=state.cards.filter(c=>c.grade===undefined&&c.authenticity?.assessment==='counterfeit'&&!c.authenticity.forged&&!c.authenticity.certified)
  const appraisal=appraisable.find(c=>c.uid===appraisalId)??appraisable[0],disguise=disguised.find(c=>c.uid===disguiseId)??disguised[0]
  const option=appraisal&&appraisalOption(state,appraisal,selectedOperator)
  const appraisalLeft=remaining(state,'appraiser',6),disguiseLeft=remaining(state,'forger',2)
  const dailyWages=staff.members.reduce((sum,m)=>sum+(STAFF_ROLES.find(r=>r.role===m.role)?.wage??0),0)
  return <section className="staff-panel" aria-labelledby="staff-title">
    <div className="staff-heading"><h2 id="staff-title"><UsersRound size={22}/>员工名册</h2><div className="staff-headcount"><strong>{staff.members.length}<small> / {availableRoles.length} 人</small></strong><span>每日工资 {money(dailyWages)}</span></div></div>
    <nav className="staff-service-tabs" aria-label="伙伴工作指令">{[{id:'crew',label:'招募'},{id:'cashier',label:'收银'},{id:'appraiser',label:'鉴定'},{id:'forger',label:'伪装'}].filter(t=>t.id==='crew'||featureUnlocked(state,t.id as 'cashier'|'appraiser'|'forger')).map(t=><button key={t.id} className="button secondary" aria-pressed={service===t.id} onClick={()=>{setDismiss(undefined);setService(t.id as typeof service)}}>{t.label}</button>)}</nav>
    <div className="staff-roster" hidden={service!=='crew'}>{availableRoles.map(role=>{
      const {member,working}=staffOffer(state,role.role),Icon=ROLE_ICONS[role.role]
      const guided=lesson&&role.role==='appraiser'
      const dailyLimit = role.role==='restorer' ? 3 : role.role==='appraiser' ? 6 : role.role==='forger' ? 2 : 0
      const dailyLeft = role.role==='restorer' ? repairRemaining(state) : role.role==='appraiser' ? appraisalLeft : disguiseLeft
      const capacity = role.role==='appraiser' ? `鉴定 Lv.${appraiserLevel} · ${working?`体力 ${appraiserStamina(state)} / ${APPRAISER_MAX_STAMINA}`:`每日体力 ${APPRAISER_MAX_STAMINA}`}` : dailyLimit
        ? (working ? `今日剩余 ${dailyLeft} / ${dailyLimit} 次` : `每日 ${dailyLimit} 次`)
        : role.role==='guide' ? `魅力 ${role.charm} · 次日来客 +${role.charm}` : `零售阈值 ${money(staff.highPriceThreshold)}`
      return <article className={`staff-member ${working?'is-working':''}`} data-guided={guided} key={role.role}>
        <TrainerSpriteImage visitorId={`staff-room-${role.role}`} className="staff-trainer-portrait"/>
        <div className="staff-member-top"><span className="staff-role-icon"><Icon size={23} strokeWidth={1.6}/></span><span className={`staff-status ${working?'is-working':''}`}>{member?working?'在岗':'待付工资':'可招募'}</span></div>
        <h3>{role.label}{member&&role.role!=='appraiser'?<span>Lv.{skillLevel(member.skillXp??0)}</span>:null}</h3><p className="staff-capacity">{capacity}</p>
        <dl className="staff-costs"><div><dt>招募费</dt><dd>{money(role.hireFee)}</dd></div><div><dt>每日工资</dt><dd>{money(role.wage)}</dd></div></dl>
        <div className="staff-member-actions">
          <HireButton state={state} act={act} role={role.role}/>
          {guided&&working?<button className="button primary" onClick={returnToCounter}>回去找周叔</button>:member&&(
            dismiss===role.role?<div className="staff-decision">
              <button className="button secondary" onClick={()=>setDismiss(undefined)}>留任</button>
              <button className="text-button staff-fire" onClick={()=>{
                act({type:'FIRE_STAFF',role:role.role,id:newId()},`${role.label}已离职。`)
                setDismiss(undefined)
              }}>确认解雇</button>
            </div>:<button className="text-button staff-fire" onClick={()=>setDismiss(role.role)}>解雇</button>
          )}
        </div>
      </article>
    })}</div>
    <div className="staff-workbench" hidden={service==='crew'}>
      {service!=='crew'?<div className="staff-work-portrait" aria-hidden="true"><TrainerSpriteImage visitorId={`staff-room-${service}`}/></div>:null}
      {service!=='crew'&&!activeStaff(state,service)?<div className="staff-work-hire"><HireButton state={state} act={act} role={service}/></div>:null}
      <form className="staff-service staff-cashier" hidden={service!=='cashier'} onSubmit={e=>{e.preventDefault();if(validThreshold)act({type:'SET_STAFF_THRESHOLD',amount:thresholdValue,id:newId()},'收银员零售阈值已更新。')}}>
        <span className="staff-service-label"><CircleDollarSign size={17}/>收银员设置</span>
        <label htmlFor="staff-threshold">店长接手金额（含）</label><div className="staff-threshold-row"><span>¥</span><input id="staff-threshold" type="number" min="1" max="1000000" step="1" inputMode="numeric" value={threshold} onChange={e=>setThreshold(e.target.value)}/><button className="button secondary" type="submit" disabled={!validThreshold||thresholdValue===staff.highPriceThreshold}>保存</button></div><small>当前阈值 {money(staff.highPriceThreshold)} · 收银员{activeStaff(state,'cashier')?'在岗':'尚未在岗'}</small>
      </form>
      {service==='cashier'&&featureUnlocked(state,'shelfAutomation')?<ShelfAutomation key={JSON.stringify(staff.shelves)} state={state} act={act}/>:null}
      <div className="staff-service" hidden={service!=='appraiser'}><span className="staff-service-label"><ScanSearch size={17}/>鉴定工作台</span>
        <div className="artisan-switch" aria-label="鉴定操作员"><button aria-pressed={selectedOperator==='owner'} onClick={()=>setOperator('owner')}>店长 Lv.{skillLevel(owner.appraisalXp)} · 体力 {owner.stamina} / 100</button>{professional&&<button aria-pressed={selectedOperator==='staff'} onClick={()=>setOperator('staff')}>鉴定师 Lv.{appraiserLevel} · 体力 {appraiserStamina(state)} / {APPRAISER_MAX_STAMINA}</button>}</div>
        <label htmlFor="staff-appraisal">选择鉴定卡牌</label><select id="staff-appraisal" value={appraisal?.uid??''} onChange={e=>setAppraisalId(e.target.value)}>{appraisable.length?appraisable.map(c=><option key={c.uid} value={c.uid}>{displayName(c.name,c.language)} · #{c.localId} · 需 Lv.{appraisalRequiredLevel(c)}</option>):<option value="">暂无可鉴定卡牌</option>}</select>
        <div className="staff-service-actions"><button className="button primary" disabled={!option?.available} onClick={()=>{if(appraisal)act({type:selectedOperator==='staff'?'STAFF_APPRAISE':'APPRAISE_CARD',uid:appraisal.uid,id:newId()},'')}}>{option?.reason||`鉴定 · −${APPRAISAL_COST} 体力`}</button>{appraisal?<button className="text-button" onClick={()=>detail(appraisal)}>查看卡牌</button>:null}</div>
      </div>
      <div className="staff-service" hidden={service!=='forger'}><span className="staff-service-label"><Sparkles size={17}/>制假员工作台</span>
        <label htmlFor="staff-disguise">选择已识别假卡</label><select id="staff-disguise" value={disguise?.uid??''} onChange={e=>setDisguiseId(e.target.value)}>{disguised.length?disguised.map(c=><option key={c.uid} value={c.uid}>{displayName(c.name,c.language)} · #{c.localId}</option>):<option value="">暂无可处理的已识别假卡</option>}</select>
        <div className="staff-service-actions"><button className="button primary" disabled={!disguise||!ownerCraftRemaining(state,'forge')||state.cash<200}
          onClick={()=>{if(disguise)act({type:'FORGE_CARD',operator:'owner',uid:disguise.uid,id:newId()},'')}}>店长伪装 · ¥200 · 剩余 {ownerCraftRemaining(state,'forge')} 次</button>
          {activeStaff(state,'forger')?<button className="button secondary" disabled={!disguise||!disguiseLeft||state.cash<200} onClick={()=>{if(disguise)act({type:'FORGE_CARD',uid:disguise.uid,id:newId()},'游戏内伪装已完成，卡牌真实来源与瑕疵保留。')}}>委托制假员 · ¥200 · 剩余 {disguiseLeft} 次</button>:null}{disguise?<button className="text-button" onClick={()=>detail(disguise)}>查看卡牌</button>:null}</div>
      </div>
    </div>
  </section>
}
