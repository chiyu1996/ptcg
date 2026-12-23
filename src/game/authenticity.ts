import { cardBackFor } from '../lib/card-back'
import { seedHash } from './random'
import { gradedCardValue } from './valuation'
import { conditionOf } from './condition'
import type { AgencyId, Card, CardFace, FakeSlab, GameState, OwnedCard } from './types'

export const displayGrade = (card:OwnedCard) => card.fakeSlab?.grade ?? card.grade
export const displayAgency = (card:OwnedCard) => card.fakeSlab?.agency ?? card.gradingAgency
export const isFraud = (card:OwnedCard) => !!card.fakeSlab || !!card.authenticity?.counterfeit
export const knownFraud = (card:OwnedCard) => !!card.slabExposed || card.authenticity?.assessment==='counterfeit'

/** Auction lots expose their full visible condition when opened for inspection. */
export function inspectAuctionCard(card:OwnedCard):OwnedCard {
  return {...card,inspectedDefectIds:conditionOf(card).defects.map(defect=>defect.id)}
}

/** Resolve legacy checks only after acquisition. Never reveal a seller's card before the deal. */
export function confirmOwnedCard(card:OwnedCard):OwnedCard {
  if(isFraud(card)||card.authenticity?.assessment==='genuine')return card
  return {...card,authenticity:{counterfeit:false,quality:card.authenticity?.quality??1,assessment:'genuine'}}
}

/** Temporary display values only. The original grade stays on the physical card. */
export function displayedCard(card:OwnedCard):OwnedCard {
  if(!card.fakeSlab)return card
  const {agency,grade}=card.fakeSlab
  return {...card,grade,gradingAgency:agency,value:gradedCardValue(card,grade,agency)}
}

const localClues = ['mirror-title','repeat-title'] as const
const frontClues = ['mirror',...localClues] as const
const backClues = ['wrong-back','inverted-back','mirrored-back'] as const
const allClues = [...frontClues,...backClues] as const
export type PrintClue = typeof allClues[number]
export type AccusationReason = PrintClue | 'certificate-missing' | 'certificate-mismatch'
export const accusationReasons:Record<AccusationReason,string> = {
  mirror:'正面整张镜像',
  'mirror-title':'卡名局部镜像',
  'repeat-title':'卡名重复印刷',
  'wrong-back':'卡背版本不符',
  'inverted-back':'卡背上下颠倒',
  'mirrored-back':'卡背左右镜像',
  'certificate-missing':'证书查无记录',
  'certificate-mismatch':'证书与卡牌不符',
}
type PhysicalPrint = Pick<Card,'setId'|'language'> & Partial<OwnedCard>

// Derive from the physical copy, including pre-workshop saves. Catalog prints lack a uid.
export function printClue(card:PhysicalPrint,face?:CardFace):PrintClue|undefined {
  if(!card.uid || !card.authenticity?.counterfeit)return
  if(card.uid.startsWith('mentor-')&&!card.authenticity.forged)return face==='back'?undefined:'mirror'
  // Workshop disguise removes the obvious print defects. The card remains
  // counterfeit and keeps the hidden customer and grading detection risk.
  if(card.authenticity.forged)return
  const verifiedBack=!!cardBackFor(card).image
  const roll=seedHash('print:'+card.uid)
  if(card.authenticity.quality===1){
    if(face==='back')return verifiedBack?backClues[roll%backClues.length]:undefined
    return 'mirror'
  }
  const clues=card.authenticity.quality===3 ? localClues : verifiedBack ? allClues : frontClues
  const clue=clues[roll%clues.length]
  return face && (face==='back')!==clue.endsWith('-back') ? undefined : clue
}

export const serialFor = (agency:AgencyId, key:string) => {
  const first=seedHash('serial:a:'+key).toString(36).toUpperCase().padStart(7,'0')
  const last=seedHash('serial:b:'+key).toString(36).toUpperCase().slice(-3).padStart(3,'0')
  return agency+'-'+first+last
}

/** A counterfeit label may quote a different registered print. Never register the label itself. */
export function fakeSlabFor(card:OwnedCard,agency:AgencyId,grade:number,state:GameState):FakeSlab {
  const seed=seedHash('label:'+card.uid+':'+state.day)
  const candidates=state.certificateArchive?.filter(({details:d,revokesDay})=>
    d && d.agency===agency && (!revokesDay||revokesDay>state.day)
    && (d.language!==card.language || d.setId!==card.setId || d.localId!==card.localId || d.grade!==grade))
  const borrowed=candidates?.length && seed%2 ? candidates[(seed>>>1)%candidates.length].serial : undefined
  return {agency,grade,serial:borrowed??serialFor(agency,'label:'+card.uid+':'+seed)}
}
