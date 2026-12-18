import { useState } from 'react'
import { conditionOf, defectName, SEVERITY_NAMES } from '../game/condition'
import type { CardDefect, OwnedCard } from '../game/types'
import { displayName } from '../lib/locale'
import { CardViewer3D } from './CardViewer3D'
import { Modal } from './Modal'
import { Check, ScanSearch } from './PixelIcons'
import '../styles/components/grading-desk.css'
import '../styles/components/grading-review.css'

function location({face,x,y}:CardDefect) {
  const side = face === 'front' ? '正面' : '背面'
  const column = x < 33 ? '左' : x > 67 ? '右' : ''
  const row = y < 33 ? '上' : y > 67 ? '下' : ''
  return side + ' · ' + (column + row || '中央')
}

export function GradingReview({card, missedDefectIds, onClose}:{
  card:OwnedCard
  missedDefectIds:string[]
  onClose:()=>void
}) {
  const [focusMark,focus] = useState<{id:string}>()
  const condition = conditionOf(card)
  const missed = new Set(missedDefectIds)
  const marks = [...condition.defects].sort((a,b)=>Number(missed.has(b.id))-Number(missed.has(a.id)))
  const count = marks.filter(mark=>missed.has(mark.id)).length
  const record = card.gradingHistory?.at(-1)
  const agency = card.gradingAgency ?? record?.agency
  return <Modal title="评级返件 · 漏检提醒" wide onClose={onClose}>
    <div className="grading-desk grading-review">
      <div className="grading-desk-art">
        <CardViewer3D card={card} condition={condition} marks={marks.map(mark=>mark.id)} focusMark={focusMark}/>
      </div>
      <section className="grading-sheet" aria-label="评级复盘">
        <header><span>{card.setId} · #{card.localId}</span><h3>{displayName(card.name,card.language)}</h3></header>
        <div className="review-scores">
          {record?.estimate!==undefined&&<span>店主估分<strong>{record.estimate}</strong></span>}
          <span>{agency} 实评<strong>{card.grade}</strong></span>
        </div>
        <p>各机构对瑕疵的容许程度不同。验卡能帮你估分，机构按卡片的实际品相评级。</p>
        {marks.length>0?<div className="review-defects">
          <div><b>瑕疵 {marks.length} 处 · 漏检 {count} 处</b><span><ScanSearch size={14}/>点选定位</span></div>
          <ul>{marks.map(mark=><li key={mark.id}>
            <button type="button" data-missed={missed.has(mark.id)} aria-pressed={focusMark?.id===mark.id} onClick={()=>focus({id:mark.id})}>
              <b>{missed.has(mark.id)?'漏检':'已发现'}</b>
              <strong>{defectName(mark)}</strong>
              <small>{location(mark)} · {SEVERITY_NAMES[mark.severity]}</small>
            </button>
          </li>)}</ul>
        </div>:<p>这张卡没有检测到瑕疵。</p>}
        <p className="review-tip">{count?'下次送评前，用放大镜仔细扫过正反面，别漏掉四角和边缘。':'下次验卡也别忘了翻面，仔细查看四角和边缘。'}</p>
        <button type="button" className="button primary" onClick={onClose}><Check size={16}/>知道了</button>
      </section>
    </div>
  </Modal>
}
