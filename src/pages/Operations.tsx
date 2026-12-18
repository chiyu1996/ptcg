import { useState } from 'react'
import { Users, Wrench, ShieldAlert } from '../components/PixelIcons'
import { AGENCIES, repairChances, restorationFee } from '../game/business'
import { conditionOf } from '../game/condition'
import { money } from '../game/catalog'
import { activeStaff, repairRemaining } from '../game/staff'
import { newId, randomRoll } from '../lib/crypto-random'
import { displayName } from '../lib/locale'
import { ConditionCard } from '../components/ConditionCard'
import { StaffPanel } from '../components/StaffPanel'
import { Modal } from '../components/Modal'
import type { ViewProps } from '../ui-types'
import { featureUnlocked } from '../game/unlocks'
import { unlockLevel } from '../game/progression'
import { ownerCraftCapacity, ownerCraftRemaining, ownerOf } from '../game/owner'

export default function Operations(p: ViewProps) {
  const [tab,setTab]=useState<'staff'|'restore'>('staff')
  const [repairId,setRepairId]=useState(''),[confirm,setConfirm]=useState(false)
  const repairable=p.state.cards.filter(c=>!c.grade&&conditionOf(c).defects.length&&(c.restoration?.length??0)<3)
  const selected=repairable.find(c=>c.uid===repairId)??repairable[0]
  const [operator,setOperator]=useState<'owner'|'staff'>('owner')
  const employee=activeStaff(p.state,'restorer'),manual=operator==='owner'||!employee,owner=ownerOf(p.state)
  const remaining=manual?ownerCraftRemaining(p.state,'repair'):repairRemaining(p.state)
  const capacity=manual?ownerCraftCapacity(owner,'repair'):3,chance=repairChances(p.state,manual)
  return <div className="page-enter business-page backstreet-room" data-room={tab}>
    <div className="business-tabs workshop-tabs" aria-label="后台工作室">{[{id:'staff',name:'雇佣员工',icon:Users,feature:'staff'},{id:'restore',name:'修复工作台',icon:Wrench,feature:'restoration'}].map(t=>featureUnlocked(p.state,t.feature as 'staff'|'restoration')?<button key={t.id} className={tab===t.id?'active':''} aria-pressed={tab===t.id} onClick={()=>setTab(t.id as typeof tab)}><t.icon size={16}/>{t.name}</button>:<span key={t.id} className="workshop-reserved" aria-hidden="true"/>)}<span className="workshop-reserved" aria-hidden="true"/></div>
    {tab==='staff'?<StaffPanel state={p.state} act={p.act} detail={p.detail} returnToCounter={()=>p.navigate('shop')}/>:null}
    {tab==='restore'&&featureUnlocked(p.state,'restoration')?<>
      
      <section className="restoration-layout panel"><div className="restoration-card">{selected?<button className="card-art-button" onClick={()=>p.detail(selected)}><ConditionCard card={selected}/></button>:<Wrench size={68} strokeWidth={1}/>}</div><div className="restoration-desk">
        <header className="repair-work-heading"><h2>修复委托</h2><span>今日剩余 {remaining} / {capacity} 次</span></header>
        <div className="artisan-switch" aria-label="修复操作员"><button aria-pressed={manual} onClick={()=>setOperator('owner')}>店长亲修</button>{employee?<button aria-pressed={!manual} onClick={()=>setOperator('staff')}>委托修复员</button>:null}</div>
        <label className="restoration-select">选择修复卡牌<select aria-label="选择修复卡牌" value={selected?.uid??''} onChange={e=>setRepairId(e.target.value)}>{repairable.length?repairable.map(c=><option key={c.uid} value={c.uid}>{displayName(c.name,c.language)} · #{c.localId}</option>):<option value="">暂无可修复卡牌</option>}</select></label>
        <div className="repair-odds"><span><b>{chance.improve}%</b>改善</span><span><b>{chance.unchanged}%</b>无变化</span><span><b>{chance.damage}%</b>新增压痕</span></div>
        {selected?<div className="repair-summary"><span>已发现瑕疵<b>{selected.inspectedDefectIds?.length??0} 处</b></span><span>已修复<b>{selected.restoration?.length??0} / 3 次</b></span><span>材料费<b>{money(restorationFee(selected))}</b></span></div>:null}
        <button className="button primary" disabled={!selected||remaining<=0||p.state.cash<restorationFee(selected)} onClick={()=>setConfirm(true)}><Wrench size={16}/>{!remaining?'今日次数已用完':'修复卡牌'}</button>
      </div></section>
    </>:null}
    {confirm&&selected?<Modal title="确认承担修复风险" onClose={()=>setConfirm(false)}><div className="repair-confirm"><ShieldAlert size={28}/><h3>{displayName(selected.name,selected.language)}</h3><p>消耗 1 次{manual?'店长':'修复员'}额度，{chance.damage}% 可能新增压痕。修复痕迹永久保留，送评被拒时评级费不退。</p><details><summary>各机构首次识别率</summary><p>{AGENCIES.filter(a=>a.level<=unlockLevel(p.state)).map(a=>`${a.id} ${Math.round(a.detection*100)}%`).join(' / ')}</p><p>每次追加修复 +5 个百分点，上限 98%。</p></details><button className="button primary modal-action" onClick={()=>{if(p.act({type:'RESTORE_CARD',operator:manual?'owner':'staff',uid:selected.uid,roll:randomRoll(),id:newId()},'修复完成，瑕疵与今日次数已保存。'))setConfirm(false)}}>支付 {money(restorationFee(selected))} 并修复</button></div></Modal>:null}
  </div>
}
