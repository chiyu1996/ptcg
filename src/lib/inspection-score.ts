import { scoreAtAgency } from '../game/grading-instrument'
import { RAW_CARD_AGENCY } from '../game/scoring'
import type { CardDefect } from '../game/types'

/** Use the raw card standard, but only on marks the owner has seen. */
export function inspectionScore(observed: CardDefect[], bothFacesChecked: boolean) {
  if (!observed.length && !bothFacesChecked) return undefined
  return scoreAtAgency({version:1,defects:observed}, RAW_CARD_AGENCY)
}
