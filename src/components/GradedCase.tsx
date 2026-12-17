import { certificateNumber } from '../game/industry'
import type { OwnedCard } from '../game/types'
import './graded-case.css'

/** The holder surrounds the print. Its label never changes the lens coordinate system. */
export function GradedCase({card,back=false}:{card:OwnedCard;back?:boolean}) {
  const serial=certificateNumber(card)
  if(!serial)return null
  const agency=card.gradingAgency??'CCIC'
  return <span className="graded-holder" data-agency={agency} title={serial}>
    <span className="holder-label">
      <span className="holder-line"><b>{agency}</b><span>{card.setId} #{card.localId}</span></span>
      <span className="holder-number">{serial}</span>
      {back?<i className="holder-bars" aria-hidden="true"/>:<b className="holder-grade">{card.grade}</b>}
    </span>
  </span>
}
