import { postalRate } from '../game/agency-pricing'
import { useRef, useState } from 'react'
import { useWindowBack } from '../hooks/useWindow'
import { BadgeCheck, Clock3, LockKeyhole } from '../components/PixelIcons'
import { SceneNpc, BookPager } from '../components/SceneFurniture'
import { ConditionCard } from '../components/ConditionCard'

import { Modal } from '../components/Modal'
import { cardValue, gradingUnlocked, levelOf, unlockLevel, GRADING_JOB_LIMIT } from '../game/engine'
import { AGENCIES, agencyFor, detectionChance, marketValue } from '../game/business'
import { gradingPause } from '../game/industry'
import { CertificateLookup } from '../components/CertificateLookup'
import { money } from '../game/catalog'
import { displayName } from '../lib/locale'
import type { AgencyId, GradingJob } from '../game/types'
import type { ViewProps } from '../ui-types'
import { newId } from '../lib/crypto-random'
import { FeatureGuide } from '../components/FeatureGuide'

export function GradeClaim({job,cash,onPay,onClose}:{
  job:GradingJob
  cash:number
  onPay:()=>void
  onClose:()=>void
}) {
  const {card,agency,grade,fee=0,balanceDue,returnValue}=job
  if (!balanceDue || returnValue===undefined) return null
  const name=displayName(card.name,card.language)
  const rawValue=cardValue(card)
  const net=returnValue-rawValue-fee-balanceDue
  const shortfall=balanceDue-cash
  return <Modal title="评级返件 · 补差领取" onClose={onClose}>
    <section className="grading-claim">
      <header>
        <ConditionCard card={card}/>
        <div><small>{card.setId} · #{card.localId}</small><h3>{name}</h3><strong>{agency} {grade} 分</strong></div>
      </header>
      <dl>
        <div><dt>返件时市值</dt><dd>{money(returnValue)}</dd></div>
        <div><dt>裸卡参考价</dt><dd>{money(rawValue)}</dd></div>
        <div><dt>已付评级费</dt><dd>{money(fee)}</dd></div>
        <div><dt>高价值补差</dt><dd>{money(balanceDue)}</dd></div>
        <div><dt>预计净收益</dt><dd data-loss={net<0}>{net<0?'−':net>0?'+':''}{money(Math.abs(net))}</dd></div>
      </dl>
      <p>{shortfall>0&&<strong>现金不足，还差 ¥{shortfall.toLocaleString('zh-CN',{maximumFractionDigits:2})}。</strong>}可稍后补款，领取前仍占用一个委托名额。</p>
      <footer>
        <button className="button secondary" onClick={onClose}>稍后领取</button>
        <button className="button primary" disabled={shortfall>0} onClick={onPay}>支付 {money(balanceDue)} 并领取</button>
      </footer>
    </section>
  </Modal>
}

function GradingMailSlot({job, state, act}: Pick<ViewProps,'state'|'act'> & {job:GradingJob}) {
  const [open,setOpen]=useState(false)
  const {card,agency='CCIC',grade,balanceDue,returnValue}=job
  const name=displayName(card.name,card.language)
  if (job.dueDay>state.day || !balanceDue || returnValue===undefined) {
    return <div className="grading-mail-slot occupied">
      <ConditionCard card={card}/>
      <div className="grading-mail-summary"><b>{name}</b><span><Clock3 size={12}/>{agency} · 第 {job.dueDay} 天返回</span></div>
    </div>
  }

  const close=()=>setOpen(false)
  return <>
    <div className="grading-mail-slot occupied awaiting-claim">
      <ConditionCard card={card}/>
      <div className="grading-mail-summary"><b>{name}</b><span>{agency} {grade} 分 · 待补 {money(balanceDue)}</span></div>
      <button className="button primary" aria-haspopup="dialog" aria-label={`补差领取 ${name} · ${agency} ${grade} 分`} onClick={()=>setOpen(true)}>补差领取</button>
    </div>
    {open&&<GradeClaim job={job} cash={state.cash} onClose={close}
      onPay={()=>{if(act({type:'CLAIM_GRADE',uid:card.uid,id:newId()},`已领取 ${name} · ${agency} ${grade} 分`))close()}}/>}
  </>
}

function CertificateArchive({state}: Pick<ViewProps,'state'>) {
  const [open,setOpen]=useState(false)
  const summary=useRef<HTMLElement>(null)
  useWindowBack(open?()=>{
    setOpen(false)
    summary.current?.focus({preventScroll:true})
  }:undefined)
  return <details className="grading-archive" open={open} onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary ref={summary}>按证书编号查档</summary>
    <CertificateLookup state={state}/>
  </details>
}

export default function Grading(p: ViewProps & { grade: (uid: string, agency: AgencyId) => void; selectedAgency: AgencyId; selectAgency: (id: AgencyId) => void }) {
  const [showRecords,setShowRecords]=useState(false),[page,setPage]=useState(1)
  const guideTarget=useRef<HTMLElement>(null)
  const unlocked=gradingUnlocked(p.state),agency=agencyFor(p.selectedAgency)!,agencyUnlocked=unlocked&&unlockLevel(p.state)>=agency.level
  const pause=gradingPause(p.state,agency.id)
  const slow=postalRate(agency.id,'slow'),fast=postalRate(agency.id,'fast')
  const minimumFee=pause?fast.fee:Math.min(slow.fee,fast.fee)
  const [sort,setSort]=useState('value')
  const eligible=p.state.cards.filter(c=>!c.grade&&!c.fakeSlab)
  if(sort==='value')eligible.sort((a,b)=>b.value-a.value)
  else eligible.reverse()
  const pages=Math.max(1,Math.ceil(eligible.length/6)),current=Math.min(page,pages)
  const records = showRecords ? [...p.state.cards, ...p.state.listings.flatMap(listing=>listing.card?[listing.card]:[])]
    .flatMap(card=>(card.gradingHistory??[]).map((record,i)=>({card,record,id:card.uid+'-'+i})))
    .sort((a,b)=>b.record.day-a.record.day).slice(0,30) : []
  return <div className="grading-room page-enter">
    <section ref={guideTarget} className="grading-window" aria-label="评级接待窗口">
      <div className="grading-attendant"><SceneNpc id="grading-attendant" name="评级接待员">
        <p>{!agencyUnlocked?'升级店铺后就能送评。':p.state.gradingJobs.length>=GRADING_JOB_LIMIT?'委托已满，先看看返件吧。':!eligible.length?'带上未评级的单卡来找我吧。':'先点卡面检查品相，再决定送评。'}</p>
      </SceneNpc></div>
      <div className="commission-ticket">
        <h2>{agency.id}</h2>
        <dl className="grading-rates" aria-label="评级基础费与时长">
          <div><dt>慢评 · {slow.days} 天</dt><dd>{money(slow.fee)}</dd></div>
          <div><dt>快评 · {fast.days} 天</dt><dd>{money(fast.fee)}</dd></div>
        </dl>
        <p>{pause??(agencyUnlocked ? `已占名额 ${p.state.gradingJobs.length} / ${GRADING_JOB_LIMIT}` : `需 Lv.${agency.level} · 营业额 ¥3,000`)}</p>
        {!unlocked?<small>当前 Lv.{levelOf(p.state)} · 营业额 {money(p.state.revenue)}</small>:null}
      </div>
      <nav className="agency-stamps" aria-label="选择评级机构">
        {AGENCIES.filter(a=>a.level<=unlockLevel(p.state)&&unlocked).map(a=><button key={a.id} aria-label={`${a.id} ${gradingPause(p.state,a.id)??"已开放"}`} aria-pressed={p.selectedAgency===a.id} onClick={()=>p.selectAgency(a.id)}><strong>{a.id}</strong>{gradingPause(p.state,a.id)?<small>慢评停收</small>:null}</button>)}
        <button className="grading-records" onClick={()=>setShowRecords(true)}>委托记录</button>
      </nav>
    </section>
    <FeatureGuide key="grading" state={p.state} guide="grading" targetRef={guideTarget} act={p.act}/>
    {p.state.gradingJobs.length > 0 && <section className="grading-mail-slots" aria-label="评级中及待领取的委托">
      {p.state.gradingJobs.map(job => <GradingMailSlot key={job.id} job={job} state={p.state} act={p.act}/>)}
    </section>}
    <section className="grading-selection" aria-label="选择送评单卡"><div className="shelf-caption">
      <h2>送评卡牌 · {eligible.length} 张</h2>
      {eligible.length>1 && <div className="grading-order" aria-label="送评排序">
        {['value','latest'].map(key=><button key={key} aria-pressed={sort===key} onClick={()=>{setSort(key);setPage(1)}}>{key==='value'?'高价优先':'最近入册'}</button>)}
      </div>}
    </div>
      {eligible.length?<><div className="grading-card-tray">{eligible.slice((current-1)*6,current*6).map(c=><article className="grading-tray-card" key={c.uid} data-card-uid={c.uid}><button className="card-art-button" onClick={()=>p.detail(c)} aria-label={`检查 ${displayName(c.name,c.language)}`}><ConditionCard card={c}/></button><h3>{displayName(c.name,c.language)}</h3><span>{money(marketValue(c,p.state))}{c.authenticity?.assessment==='counterfeit'?' · 已知假卡':''}</span>{c.restoration?.length?<small>修复识别 {Math.round(detectionChance(c,agency.id)*100)}%</small>:null}<button className="button primary" disabled={!agencyUnlocked||p.state.cash<minimumFee||p.state.gradingJobs.length>=GRADING_JOB_LIMIT} onClick={()=>p.grade(c.uid,agency.id)}>{agencyUnlocked?'邮寄送评':<><LockKeyhole size={12}/>尚未开放</>}</button>
      </article>)}</div><BookPager page={current} pages={pages} onChange={setPage} label="送评卡牌翻页"/></>:<div className="album-empty"><BadgeCheck size={40}/><p>暂无待送评的卡牌</p><button className="button primary" onClick={()=>p.navigate('packs')}>前往开包桌</button></div>}
    </section>
    {showRecords?<Modal title="委托记录" onClose={()=>setShowRecords(false)}><div className="scene-rule-copy">
      <CertificateArchive state={p.state}/>
      {records.map(({card,record,id})=><p key={id}>第 {record.day} 天 · {record.agency} · {displayName(card.name,card.language)}<br/>
        {record.estimate!==undefined?`店主估分 ${record.estimate} · `:''}{record.status==='graded'?`机构定级 ${record.grade}`:'拒评退卡'} · 评级费 {money(record.fee)}</p>)}
      {p.state.confiscated?.map(c=><p key={c.uid}>第 {c.day} 天 · {c.agency} · {displayName(c.name)} · 假卡没收</p>)}
      {!records.length&&!p.state.confiscated?.length?<p>暂无返件记录</p>:null}
    </div></Modal>:null}
  </div>
}
