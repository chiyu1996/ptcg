import { assessCondition, conditionOf } from '../game/condition'
import { certificateNumber } from '../game/industry'
import { displayGrade, displayAgency } from '../game/authenticity'
import type { AgencyId, OwnedCard } from '../game/types'
import { displayName } from '../lib/locale'
import '../styles/components/graded-case.css'

function gradeCaption(agency: AgencyId, grade: number) {
  if (agency === 'CCIC' || agency === 'PCG') return ''
  if (grade === 10) return agency === 'PSA' ? 'GEM MT' : 'PRISTINE'
  if (grade === 9.5) return 'GEM MINT'
  if (grade === 9) return 'MINT'
  return ''
}

/** The holder surrounds the print. Its label never changes the lens coordinate system. */
export function GradedCase({card,back=false}:{card:OwnedCard;back?:boolean}) {
  const serial=certificateNumber(card)
  const grade=displayGrade(card)
  if(!serial || !grade)return null
  const agency=displayAgency(card)??'CCIC'
  // Legacy certificates may lack recorded condition. Don't print generated subgrades on them.
  const scores=agency==='BGS' && card.condition ? assessCondition(conditionOf(card)) : undefined
  const finish=agency!=='BGS' ? undefined
    : grade===10 && scores?.grade===10 ? 'black' : grade>=9.5 ? 'gold' : 'silver'
  const caption=gradeCaption(agency,grade)
  return <span className="graded-holder" data-agency={agency} data-finish={finish} title={serial}
    role="img" aria-label={`${agency} ${grade} 分，证书 ${serial}`}>
    <span className="holder-label">
      <span className="holder-brand">{agency}</span>
      <span className="holder-info">
        <span className="holder-line">{card.setId} #{card.localId} · {card.language==='ja'?'JPN':'CHT'}</span>
        <span className="holder-name">{displayName(card.name,card.language)}</span>
        {scores && !back && <span className="holder-scores">角 {scores.corners}　边 {scores.edges}　面 {scores.surface}</span>}
        <span className="holder-number">{serial}</span>
      </span>
      {back ? <span className="holder-bars"/> : <span className="holder-rating">
        <span className="holder-grade">{grade}</span>
        {caption && <span className="holder-caption">{caption}</span>}
      </span>}
    </span>
  </span>
}
