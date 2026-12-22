import visits from '../../data/story/visits.json'
import { STARTER_SET } from '../catalog'
import type { ClosingVisit } from '../resident'
import type { ResidentVisit } from '../types'
import { formatStory } from './format'

export { visits }

export function visitPresentation(visit: ResidentVisit | ClosingVisit) {
  const { resident, rent, supplier, peer, upgrade } = visits
  if (visit.kind === 'peer') {
    // The reason was selected with the offer and may have come from an older save.
    return { label: peer.label, title: peer.label, greeting: visit.peer.reason }
  }
  if (visit.kind === 'supplier') {
    return { label: supplier.label, title: supplier.label, greeting: supplier.greeting }
  }
  return {
    label: visit.kind === 'rent' ? rent.label : resident.label,
    title: resident.title,
    greeting: visit.kind === 'upgrade'
      ? formatStory(upgrade.greeting, { level: visit.level })
      : visit.kind === 'finance' ? resident.title : visits[visit.kind].greeting,
  }
}

export function openingParagraphs(boxes: number) {
  const { opening } = visits
  const gift = boxes ? formatStory(opening.gift, { boxes, setName: STARTER_SET.name }) : ''
  return opening.paragraphs.map(line => formatStory(line, { gift }))
}

export function mentorAppraisalHint(checked: boolean, found: boolean, inline: boolean) {
  const lines = visits.mentorAppraisal
  if (checked) return inline ? lines.checkedInline : lines.checked
  return found ? lines.found : lines.inspect
}
