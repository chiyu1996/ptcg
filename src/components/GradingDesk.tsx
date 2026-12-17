import { useState } from 'react'
import { conditionOf, defectName, SEVERITY_NAMES } from '../game/condition'
import { estimatedAgencyGrade } from '../game/business'
import type {ReactNode} from 'react'
import type { AgencyId, CardFace, GradingAssessment, OwnedCard } from '../game/types'
import { displayName } from '../lib/locale'
import { CardViewer3D } from './CardViewer3D'
import { Modal } from './Modal'
import { BadgeCheck, Check } from './PixelIcons'
import './grading-desk.css'

export function GradingDesk({ card, agencyId, service, instrument, canSubmit, discover, submit, close }: {
  service:ReactNode; card: OwnedCard; agencyId: AgencyId; instrument: boolean; canSubmit: boolean
  discover: (ids: string[]) => void; submit: (assessment: GradingAssessment) => void; close: () => void
}) {
  const [faces, setFaces] = useState<CardFace[]>([])
  const [focusMark,focus]=useState<{id:string}>()
  const condition = conditionOf(card)
  const found = new Set(card.inspectedDefectIds ?? [])
  const recorded = condition.defects.filter(mark=>found.has(mark.id))
  const inspectFace = (face:CardFace) => setFaces(previous=>previous.includes(face)?previous:[...previous,face])
  const complete = faces.includes('front') && faces.includes('back')

  return <Modal title="品相评级台" wide onClose={close}>
    <div className="grading-desk">
      <div className="grading-desk-art">
        <CardViewer3D focusMark={focusMark} marks={[...found]} card={card} condition={condition} lensEnabled onInspectFace={inspectFace} onDiscoverDefects={discover}/>
      </div>
      <section className="grading-sheet" aria-label="手动评级">
        <header><span>{card.setId} · #{card.localId}</span><h3>{displayName(card.name, card.language)}</h3></header>
        <div className="grading-sheet-faces">{(['front','back'] as const).map(face=><span key={face} data-seen={faces.includes(face)}>
          {faces.includes(face)?<Check size={13}/>:null}{face==='front'?'正面':'背面'}{faces.includes(face)?'已检':'待检'}
        </span>)}</div>
        <div className="grading-sheet-marks" aria-live="polite"><b>验卡记录 · {recorded.length} 处</b>
          {recorded.length?<ul>{recorded.map(mark=><li key={mark.id}><button className="mark-jump" onClick={()=>focus({id:mark.id})}><strong>{defectName(mark)}</strong><span>{mark.face==='front'?'正面':'背面'} · {SEVERITY_NAMES[mark.severity]}</span></button></li>)}</ul>:null}
        </div>
        <div className="grading-sheet-result"><span>店主估分</span><strong>{complete||recorded.length?estimatedAgencyGrade(card,agencyId):'—'}</strong></div>
        {service}
        {card.authenticity?.assessment==='counterfeit'||card.restoration?.length?<p className="grading-sheet-risk">{card.authenticity?.assessment==='counterfeit'?'已知假卡 · 检出后没收卡片及评级费':'有修复记录 · 拒评不退费'}</p>:null}
        <button className="button primary" disabled={!canSubmit||!complete}
          onClick={()=>{if(complete)submit({method:'manual',inspectedFaces:faces})}}><BadgeCheck size={16}/>邮寄送评 · {agencyId}</button>
        {instrument?<button className="button secondary" disabled={!canSubmit} onClick={()=>submit({method:'instrument'})}>评级仪自动送评</button>:null}
        <details className="grading-usage"><summary>使用指引</summary><p>移动放大镜检查卡面，滚轮可调倍率。翻面后也要移动镜片。扫到的瑕疵会记入这张卡；漏检可能导致估分偏高。</p></details>
      </section>
    </div>
  </Modal>
}
