import {MailOptions} from '../components/MailOptions'
import {postalRate,type MailSpeed} from '../game/agency-pricing'
import { useState } from 'react'
import { BadgeCheck, Clock3, LockKeyhole } from '../components/PixelIcons'
import { SceneNpc, BookPager } from '../components/SceneFurniture'
import { ConditionCard } from '../components/ConditionCard'

import { Modal } from '../components/Modal'
import { gradingUnlocked, levelOf } from '../game/engine'
import { AGENCIES, agencyFor, detectionChance, marketValue } from '../game/business'
import { gradingPause } from '../game/industry'
import { CertificateLookup } from '../components/CertificateLookup'
import { money } from '../game/catalog'
import { displayName } from '../lib/locale'
import type { AgencyId } from '../game/types'
import type { ViewProps } from '../ui-types'
import { GRADING_INSTRUMENT, instrumentUnlocked } from '../game/grading-instrument'
import { newId, randomRoll } from '../hooks/useGame'

export default function Grading(p: ViewProps & { grade: (uid: string, agency: AgencyId) => void; selectedAgency: AgencyId; selectAgency: (id: AgencyId) => void; speed:MailSpeed;choose:(speed:MailSpeed)=>void }) {
  const [rules,setRules]=useState(false),[lookup,setLookup]=useState(false),[page,setPage]=useState(1)
  const unlocked=gradingUnlocked(p.state),agency=agencyFor(p.selectedAgency)!,agencyUnlocked=unlocked&&levelOf(p.state.xp)>=agency.level
  const pause=gradingPause(p.state,agency.id)
  const speed=pause?'fast':p.speed
  const rate=postalRate(agency.id,speed)
  const eligible=[...p.state.cards].filter(c=>!c.grade).sort((a,b)=>b.value-a.value),pages=Math.max(1,Math.ceil(eligible.length/6)),current=Math.min(page,pages)
  const records = rules ? [...p.state.cards, ...p.state.listings.flatMap(listing=>listing.card?[listing.card]:[])]
    .flatMap(card=>(card.gradingHistory??[]).map((record,i)=>({card,record,id:card.uid+'-'+i})))
    .sort((a,b)=>b.record.day-a.record.day).slice(0,30) : []
  return <div className="grading-room page-enter">
    <section className="grading-window" aria-label="评级接待窗口">
      <div className="grading-attendant"><SceneNpc id="grading-attendant" name="评级接待员"/></div>
      <div className="commission-ticket"><h2>{agency.id}</h2><MailOptions agency={agency.id} speed={speed} choose={p.choose} pause={pause}/><p>{pause??(agencyUnlocked ? `评级中 ${p.state.gradingJobs.length} / 3` : `需 Lv.${agency.level} · 营业额 ¥3,000`)}</p>{!unlocked?<small>当前 Lv.{levelOf(p.state.xp)} · 营业额 {money(p.state.revenue)}</small>:null}</div>
      <nav className="agency-stamps" aria-label="选择评级机构">{AGENCIES.filter(a=>a.level<=levelOf(p.state.xp)&&unlocked).map(a=><button key={a.id} aria-label={`${a.id} ${gradingPause(p.state,a.id)??"已开放"}`} aria-pressed={p.selectedAgency===a.id} onClick={()=>p.selectAgency(a.id)}><strong>{a.id}</strong>{gradingPause(p.state,a.id)?<small>慢评停收</small>:null}</button>)}<button className="grading-records" onClick={()=>setLookup(true)}>证书查询</button><button className="grading-records" onClick={()=>setRules(true)}>委托记录</button></nav>
    </section>
    {instrumentUnlocked(p.state)?<div className="grading-equipment"><strong><BadgeCheck size={18}/>品相评级仪</strong>{p.state.gradingInstrument?<span>已配备</span>:<button className="button secondary" disabled={p.state.cash<GRADING_INSTRUMENT.price} onClick={()=>p.act({type:'BUY_GRADING_INSTRUMENT',id:newId()},'')}>购置 · {money(GRADING_INSTRUMENT.price)}</button>}</div>:null}
    {p.state.gradingJobs.length > 0 && <section className="grading-mail-slots" aria-label="正在评级的委托">
      {p.state.gradingJobs.map(job => <div className="grading-mail-slot occupied" key={job.id}>
        <ConditionCard card={job.card}/>
        <div><b>{displayName(job.card.name, job.card.language)}</b><span><Clock3 size={12}/>{job.agency ?? 'CCIC'} · 第 {job.dueDay} 天返回</span></div>
      </div>)}
    </section>}
    <section className="grading-selection" aria-label="选择送评单卡"><div className="shelf-caption"><h2>送评卡牌</h2><span>{eligible.length} 张</span></div>
      {eligible.length?<><div className="grading-card-tray">{eligible.slice((current-1)*6,current*6).map(c=><article className="grading-tray-card" key={c.uid} data-card-uid={c.uid}><button className="card-art-button" onClick={()=>p.detail(c)} aria-label={`检查 ${displayName(c.name,c.language)}`}><ConditionCard card={c}/></button><h3>{displayName(c.name,c.language)}</h3><span>{money(marketValue(c,p.state))}{c.authenticity?.assessment==='counterfeit'?' · 已知假卡':''}</span>{c.restoration?.length?<small>修复识别 {Math.round(detectionChance(c,agency.id)*100)}%</small>:null}<button className="button primary" disabled={!agencyUnlocked||p.state.cash<rate.fee||p.state.gradingJobs.length>=3} onClick={()=>p.grade(c.uid,agency.id)}>{agencyUnlocked?'邮寄送评':<><LockKeyhole size={12}/>尚未开放</>}</button>{p.state.gradingInstrument&&instrumentUnlocked(p.state)?<button className="button secondary" disabled={!agencyUnlocked||p.state.cash<rate.fee||p.state.gradingJobs.length>=3} onClick={()=>p.act({type:'GRADE',speed,uid:c.uid,agency:agency.id,assessment:{method:'instrument'},roll:randomRoll(),id:newId()},'')}>自动评级</button>:null}</article>)}</div><BookPager page={current} pages={pages} onChange={setPage} label="送评卡牌翻页"/></>:<div className="album-empty"><BadgeCheck size={40}/><p>暂无待送评的卡牌</p><button className="button primary" onClick={()=>p.navigate('packs')}>前往开包桌</button></div>}
    </section>
    {lookup?<Modal title="证书查询" onClose={()=>setLookup(false)}><CertificateLookup state={p.state}/></Modal>:null}
    {rules?<Modal title="委托记录" onClose={()=>setRules(false)}><div className="scene-rule-copy">
      {records.map(({card,record,id})=><p key={id}>第 {record.day} 天 · {record.agency} · {displayName(card.name,card.language)}<br/>
        {record.estimate!==undefined?`店主估分 ${record.estimate} · `:''}{record.status==='graded'?`机构定级 ${record.grade}`:'拒评退卡'} · 评级费 {money(record.fee)}</p>)}
      {p.state.confiscated?.map(c=><p key={c.uid}>第 {c.day} 天 · {c.agency} · {displayName(c.name)} · 假卡没收</p>)}
      {!records.length&&!p.state.confiscated?.length?<p>暂无返件记录</p>:null}
    </div></Modal>:null}
  </div>
}
