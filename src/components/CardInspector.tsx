import { displayedCard, knownFraud } from '../game/authenticity'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useWindowBack } from '../hooks/useWindow'
import { displaySetName, displayName } from '../lib/locale'
import { BadgeCheck, ScanSearch } from './PixelIcons'
import { assessCondition, conditionOf, defectName, SEVERITY_NAMES } from '../game/condition'
import { inspectionScore } from '../lib/inspection-score'
import { PullTierBadge } from './PackPullRates'
import { LANGUAGE_LABELS, money } from '../game/catalog'
import type { OwnedCard } from '../game/types'
import { CardViewer3D } from './CardViewer3D'
import { authenticityLabel } from '../game/owner'
import { PriceReferenceNote } from './PriceReferenceNote'
import { Guide } from './Guide'

interface InspectorProps {
  card:OwnedCard
  showAuth:boolean
  service?:ReactNode
  availabilityHint:string
  grade:()=>void
  gradeDisabled:boolean
  gradeHint:string
  gradeVisible?:boolean
  certificateLookup?:ReactNode
  marketPrice?:number
  perfectPrice?:number
  list?:()=>void
  cabinetFull?:boolean
  appraisal?:ReactNode
  beginnerGuide?:boolean
  onGuideComplete?:()=>void
  onDiscoverDefects?:(ids:string[])=>void
}

export function CardInspector({ card:original, showAuth, service, availabilityHint, grade, gradeDisabled, gradeHint, gradeVisible=false, certificateLookup, marketPrice, perfectPrice, list, cabinetFull, appraisal, beginnerGuide=false, onGuideComplete, onDiscoverDefects }: InspectorProps) {
  const card=useMemo(()=>displayedCard(original),[original])
  const condition=useMemo(()=>conditionOf(card),[card])
  const [focusMark,focus]=useState<{id:string}>()
  const [checked,setChecked]=useState({front:false,back:false})
  const [localIds,setLocalIds]=useState<string[]>([])
  const consent=useRef<HTMLDetailsElement>(null)
  const guideTarget=useRef<HTMLDivElement>(null)
  const [confirming,setConfirming]=useState(false)
  const guideReported=useRef(false)
  useEffect(()=>{
    if(!beginnerGuide||guideReported.current||!checked.front||!checked.back)return
    guideReported.current=true
    onGuideComplete?.()
  },[beginnerGuide,checked.front,checked.back,onGuideComplete])
  useWindowBack(confirming && list && !cabinetFull ? () => {
    if (!consent.current) return
    consent.current.open=false
    setConfirming(false)
    consent.current.querySelector('summary')?.focus()
  } : undefined)
  const foundIds=new Set([...(card.inspectedDefectIds??[]),...localIds])
  const deductions=card.grade?assessCondition(condition).deductions:[]
  const found=condition.defects.filter(defect=>card.grade||foundIds.has(defect.id))
  const discover=(ids:string[])=>{
    if(!ids.length){
      if(!card.grade && card.inspectedDefectIds===undefined)onDiscoverDefects?.([])
      return
    }
    const fresh=ids.filter(id=>!foundIds.has(id))
    if(!fresh.length)return
    setLocalIds(previous=>[...previous,...fresh])
    onDiscoverDefects?.(fresh)
  }
  const score=card.grade??inspectionScore(found,(checked.front && checked.back) || card.inspectedDefectIds!==undefined)
  const pending=checked.front?'待查背面':checked.back?'待查正面':'待检查'
  return <div className="card-inspector">
    <section className="inspection-visual" aria-label="卡牌品相检查">
      <div className="inspection-guide-target" ref={guideTarget}>
        <CardViewer3D focusMark={focusMark} marks={found.map(d=>d.id)} card={card} condition={condition} onInspectFace={side=>setChecked(prev=>({...prev,[side]:true}))} onDiscoverDefects={discover}/>
      </div>
      {beginnerGuide&&<Guide targetRef={guideTarget} frontChecked={checked.front} backChecked={checked.back} onSkip={()=>onGuideComplete?.()}/>}
    </section>
    <section className="inspection-details">
      <span className="card-meta">{LANGUAGE_LABELS[card.language]} · {card.setId} · #{card.localId} <PullTierBadge card={card}/></span>
      <h2>{displayName(card.name,card.language)}</h2>
      <p className="inspection-set-name">{displaySetName(card.setName)}</p>
      {(showAuth||appraisal)&&<div className={`authenticity-panel ${knownFraud(card)?'is-fake':''}`}>
        {showAuth&&<strong>{authenticityLabel(card)}</strong>}
        {appraisal}
      </div>}
      {certificateLookup}
      <div className="condition-verdict">
        <div><ScanSearch size={16}/><span>{card.grade===undefined?'店主估分':card.gradingAgency??'正式评级'}</span></div>
        {score===undefined?<span>{pending}</span>:<strong data-condition-grade={card.grade} data-inspected-estimate={card.grade===undefined?score:undefined}>{score}<small>/ 10</small></strong>}
      </div>
      <div className="inspection-defect-heading"><h3>{card.grade?'瑕疵记录':'观察记录'}</h3><span>{found.length} 处</span></div>
      {found.length>0?<ul className="inspection-records">{found.map(defect=><li key={defect.id}>
        <button className="mark-jump" onClick={()=>focus({id:defect.id})}><strong>{defectName(defect)}</strong><small>{defect.face==='front'?'正面':'背面'} · {SEVERITY_NAMES[defect.severity]}{card.grade===10?' · 未影响满分':card.grade?` · 分项 −${deductions.find(d=>d.defectId===defect.id)?.points}`:''}</small></button>
      </li>)}</ul>:null}
      {card.restoration?.length?<div className="repair-history"><strong>修复记录 · {card.restoration.length} 次</strong>{card.restoration.map(r=><p key={r.id}>第 {r.day} 天 · {r.outcome==='improved'?'瑕疵改善':r.outcome==='damaged'?'新增损伤':'未见改善'} · {money(r.fee)}</p>)}</div>:null}
      {card.gradingHistory?.length?<div className="repair-history"><strong>评级记录</strong>{card.gradingHistory.slice(-5).map((r,i)=><p key={i}>第 {r.day} 天 · {r.agency}{r.estimate!==undefined?` · 手动估分 ${r.estimate}`:''} · {r.status==='rejected'?`${r.reason==='counterfeit'?'假卡':'修复痕迹'}拒评`:`实评 ${r.grade} 分`} · {money(r.fee)}</p>)}</div>:null}
      <div className="inspection-value"><span>推荐价</span><div className="inspection-value-copy">
        <strong>{score===undefined?'？ 未验品':money(marketPrice??card.value)}</strong>
        {score===undefined&&perfectPrice!==undefined&&<small>10 分参考价 {money(perfectPrice)}</small>}
      </div></div>
      <PriceReferenceNote card={card} current={marketPrice}/>
      {list && (cabinetFull ? <p>出售柜已满</p> :
        <details className="inspection-consent" ref={consent} onToggle={event=>setConfirming(event.currentTarget.open)}>
          <summary>放入出售柜</summary>
          {knownFraud(card) && <p role="alert">已识别为假卡，出售会损害店铺声望。</p>}
          <button className="button primary" onClick={list}>{knownFraud(card)?'承担风险上架':'确认上架'} · {money(marketPrice??card.value)}</button>
        </details>)}
      {gradeVisible&&!card.grade&&!availabilityHint?<>{service}<div className="inspection-actions"><button className="button primary" disabled={gradeDisabled} onClick={grade}>邮寄送评 <BadgeCheck size={14}/></button></div>
      {gradeHint&&<p className="inspection-grading-hint">{gradeHint}</p>}</>:availabilityHint?<p>{availabilityHint}</p>:null}
    </section>
  </div>
}
