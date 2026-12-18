import { useState } from 'react'
import { conditionOf, defectName, SEVERITY_NAMES } from '../game/condition'
import { estimatedAgencyGrade } from '../game/business'
import { gradeRange } from '../game/grading-instrument'
import type {ReactNode} from 'react'
import type { AgencyId, CardCondition, CardFace, GradingAssessment, OwnedCard } from '../game/types'
import { displayName } from '../lib/locale'
import { CardViewer3D } from './CardViewer3D'
import { Modal } from './Modal'
import { BadgeCheck, Check } from './PixelIcons'
import '../styles/components/grading-desk.css'

export function GradePreview({condition, agency}:{condition:CardCondition; agency:AgencyId}) {
  const {min,max} = gradeRange(condition, agency)
  return <span className="grade-preview">预估 {min===max?min:`${min}–${max}`} 分</span>
}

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
  const canEstimate = complete || recorded.length>0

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
        <div className="grading-sheet-result"><span>店主估分</span><strong>{canEstimate?estimatedAgencyGrade(card):'—'}</strong></div>
        {service}
        {card.authenticity?.assessment==='counterfeit'||card.restoration?.length?<p className="grading-sheet-risk">{card.authenticity?.assessment==='counterfeit'?'已知假卡 · 检出后没收卡片及评级费':'有修复记录 · 拒评不退费'}</p>:null}
        <button className="button primary grade-submit" disabled={!canSubmit||!complete}
          onClick={()=>{if(complete)submit({method:'manual',inspectedFaces:faces})}}>
          <span><BadgeCheck size={16}/>邮寄送评 · {agencyId}</span>
          {canEstimate&&<GradePreview condition={{...condition,defects:recorded}} agency={agencyId}/>}
        </button>
        {instrument?<button className="button secondary grade-submit" disabled={!canSubmit} onClick={()=>submit({method:'instrument'})}>
          <span>评级仪自动送评 · {agencyId}</span>
          <GradePreview condition={condition} agency={agencyId}/>
        </button>:null}
        <details className="grading-usage"><summary>使用指引</summary><p>移动放大镜检查正反面，滚轮可调倍率。手动送评只根据已发现的瑕疵预估，漏检可能让实评分低于预估。评级仪会检查整张卡。各机构按自己的标准给分。</p></details>
      </section>
    </div>
  </Modal>
}
