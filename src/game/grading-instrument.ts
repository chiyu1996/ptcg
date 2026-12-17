import { gradingUnlocked, levelOf } from './progression'
import { assessCondition } from './condition'
import type { AgencyId, CardCondition, GameState } from './types'

export const GRADING_INSTRUMENT = { level: 5, price: 3200 } as const

export function instrumentUnlocked(state: GameState) {
  return gradingUnlocked(state) && levelOf(state.xp) >= GRADING_INSTRUMENT.level
}

export function gradeStep(agency: AgencyId) {
  return agency === 'CGC' || agency === 'BGS' ? 0.5 : 1
}

export function validAgencyScore(score: unknown, agency: AgencyId = 'CCIC') {
  return typeof score === 'number' && score >= 1 && score <= 10 && Number.isInteger(score / gradeStep(agency))
}

// Game balancing parameters: total visible deductions tolerated at 10, then how
// strongly wear on the weakest of corners, edges and surface affects the grade.
const STANDARDS: Record<AgencyId, { gemTolerance: number; wearFactor: number }> = {
  CCIC: { gemTolerance: .70, wearFactor: .90 },
  PCG:  { gemTolerance: .55, wearFactor: 1.00 },
  CGC:  { gemTolerance: .35, wearFactor: 1.12 },
  PSA:  { gemTolerance: .25, wearFactor: 1.40 },
  BGS:  { gemTolerance: 0,   wearFactor: 1.50 },
}

export function scoreAtAgency(condition: CardCondition, agency: AgencyId) {
  const { gemTolerance, wearFactor } = STANDARDS[agency]
  const { corners, edges, surface, deductions } = assessCondition(condition)
  const wear = deductions.reduce((total, mark) => total + Math.round(mark.points * 100), 0)
  if (wear <= Math.round(gemTolerance * 100)) return 10
  const step = gradeStep(agency)
  const adjusted = 10 - (10 - Math.min(corners, edges, surface)) * wearFactor
  return Math.max(1, Math.min(10-step, Math.floor((adjusted + 1e-9) / step) * step))
}
