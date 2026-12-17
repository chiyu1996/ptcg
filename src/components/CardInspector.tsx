import { useMemo, useState, type ReactNode } from 'react'
import { displaySetName, displayName } from '../lib/locale'
import { BadgeCheck, ScanSearch } from './PixelIcons'
import { assessCondition, conditionOf, defectName, SEVERITY_NAMES } from '../game/condition'
import { estimatedAgencyGrade } from '../game/business'
import { cardRarityLabel } from '../game/pull-rates'
import { LANGUAGE_LABELS, money } from '../game/catalog'
import type { AgencyId, CardFace, OwnedCard } from '../game/types'
import { CardViewer3D } from './CardViewer3D'

import { CardBackSource } from './CardBackArtwork'
import { authenticityLabel } from '../game/owner'
import { PriceReferenceNote } from './PriceReferenceNote'

interface InspectorProps {
  agency:AgencyId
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
  appraisal?:ReactNode
  onDiscoverDefects?:(ids:string[])=>void
}

export function CardInspector({ agency, card, showAuth, service, availabilityHint, grade, gradeDisabled, gradeHint, gradeVisible=true, certificateLookup, marketPrice, appraisal, onDiscoverDefects }: InspectorProps) {
  const condition=useMemo(()=>conditionOf(card),[card])
  const [focusMark,focus]=useState<{id:string}>()
  const [face,setFace]=useState<CardFace>('front')
  const [scanned,setScanned]=useState(false)
  const [localIds,setLocalIds]=useState<string[]>([])
  const foundIds=new Set([...(card.inspectedDefectIds??[]),...localIds])
  const deductions=card.grade?assessCondition(condition).deductions:[]
  const found=condition.defects.filter(defect=>card.grade||foundIds.has(defect.id))
  const discover=(ids:string[])=>{
    const fresh=ids.filter(id=>!foundIds.has(id))
    if(!fresh.length)return
    setLocalIds(previous=>[...previous,...fresh])
    onDiscoverDefects?.(fresh)
  }
  const score=card.grade??(scanned||found.length?estimatedAgencyGrade({...card,inspectedDefectIds:[...foundIds]},agency):undefined)
  return <div className="card-inspector">
    <section className="inspection-visual" aria-label="卡牌品相检查">
      <CardViewer3D focusMark={focusMark} marks={found.map(d=>d.id)} card={card} condition={condition} onFaceChange={setFace} onInspectFace={()=>setScanned(true)} onDiscoverDefects={discover}/>
      <div className="inspection-art-credit">{face==='back'?<CardBackSource card={card}/>:null}</div>
    </section>
    <section className="inspection-details">
      <span className="card-meta">{LANGUAGE_LABELS[card.language]} · {card.setId} · #{card.localId} · {cardRarityLabel(card)}</span>
      <h2>{displayName(card.name,card.language)}</h2>
      <p className="inspection-set-name">{displaySetName(card.setName)}</p>
      {showAuth&&<div className={`authenticity-panel ${card.authenticity?.assessment==='counterfeit'?'is-fake':''}`}>
        <strong>{authenticityLabel(card)}</strong>
        {appraisal}
      </div>}
      {certificateLookup}
      <div className="condition-verdict">
        <div><ScanSearch size={16}/><span>{card.grade===undefined?'店主估分':card.gradingAgency??'正式评级'}</span></div>
        {score===undefined?<span>待检查</span>:<strong data-condition-grade={card.grade} data-inspected-estimate={card.grade===undefined?score:undefined}>{score}<small>/ 10</small></strong>}
      </div>
      <div className="inspection-defect-heading"><h3>{card.grade?'扣分记录':'观察记录'}</h3><span>{found.length} 处</span></div>
      {found.length>0?<ul className="inspection-records">{found.map(defect=><li key={defect.id}>
        <button className="mark-jump" onClick={()=>focus({id:defect.id})}><strong>{defectName(defect)}</strong><small>{defect.face==='front'?'正面':'背面'} · {SEVERITY_NAMES[defect.severity]}{card.grade?` · 分项 −${deductions.find(d=>d.defectId===defect.id)?.points}`:''}</small></button>
      </li>)}</ul>:null}
      {card.restoration?.length?<div className="repair-history"><strong>修复记录 · {card.restoration.length} 次</strong>{card.restoration.map(r=><p key={r.id}>第 {r.day} 天 · {r.outcome==='improved'?'瑕疵改善':r.outcome==='damaged'?'新增损伤':'未见改善'} · {money(r.fee)}</p>)}</div>:null}
      {card.gradingHistory?.length?<div className="repair-history"><strong>评级记录</strong>{card.gradingHistory.slice(-5).map((r,i)=><p key={i}>第 {r.day} 天 · {r.agency}{r.estimate!==undefined?` · 手动估分 ${r.estimate}`:''} · {r.status==='rejected'?`${r.reason==='counterfeit'?'假卡':'修复痕迹'}拒评`:`实评 ${r.grade} 分`} · {money(r.fee)}</p>)}</div>:null}
      <div className="inspection-value"><span>参考价 <PriceReferenceNote card={card} current={marketPrice}/></span><strong>{money(marketPrice??card.value)}</strong></div>
      {gradeVisible&&!card.grade&&!availabilityHint?<>{service}<div className="inspection-actions"><button className="button primary" disabled={gradeDisabled} onClick={grade}>邮寄送评 <BadgeCheck size={14}/></button></div>
      {gradeHint&&<p className="inspection-grading-hint">{gradeHint}</p>}</>:availabilityHint?<p>{availabilityHint}</p>:null}
    </section>
  </div>
}
