import { gradingUnlocked, unlockLevel } from './progression'
import { assessCondition, defectSeverity } from './condition'
import { RAW_CARD_AGENCY, scoring } from './scoring'
import type { AgencyId, CardCondition, GameState } from './types'

export const GRADING_INSTRUMENT: Readonly<typeof scoring.instrument> = scoring.instrument

export function instrumentUnlocked(state: GameState) {
  return gradingUnlocked(state) && unlockLevel(state) >= GRADING_INSTRUMENT.level
}

const { agencies, highGradeChance } = scoring

export function gradeStep(agency: AgencyId) {
  const {step} = agencies[agency]
  if (step !== .5 && step !== 1) throw new Error('Invalid grade step for ' + agency)
  return step
}

// Old certificates and owner estimates can be below today's issuing floor.
export function validAgencyScore(score: unknown, agency: AgencyId = 'CCIC') {
  return typeof score === 'number' && score >= 1 && score <= 10 && Number.isInteger(score / gradeStep(agency))
}

// Manual estimates now use the shared raw-card standard. Older saves used the destination agency.
export function validSavedEstimate(score: unknown, agency?: AgencyId) {
  return validAgencyScore(score, RAW_CARD_AGENCY) || validAgencyScore(score, agency)
}

export function gradeRange(condition: CardCondition, agency: AgencyId) {
  if (!condition.defects.length) return { min: 10, max: 10, highChance: 1 }
  const standard = agencies[agency]
  const { floor, tolerance } = standard
  const step = gradeStep(agency)
  const { corners, edges, surface, deductions } = assessCondition(condition)
  const wear = deductions.reduce((total, mark) => total + Math.round(mark.points * 100), 0) / 100
  let max: number
  if ('severityDeductions' in standard) {
    const damage = condition.defects.reduce((sum, mark) => sum + standard.severityDeductions[defectSeverity(mark)-1], 0)
    max = Math.max(floor, 10 - damage)
  } else {
    const { gemTolerance, wearFactor } = standard
    const adjusted = 10 - (10 - Math.min(corners, edges, surface)) * wearFactor
    max = wear <= gemTolerance ? 10 : Math.max(floor, Math.min(10 - step, Math.floor((adjusted + 1e-9) / step) * step))
  }
  const min = Math.max(floor, max - step)
  const highChance = min === max ? 1 : Math.max(highGradeChance.min, Math.min(highGradeChance.max, 1 / (1 + wear / tolerance)))
  return { min, max, highChance }
}

// Owner and customer judgements are deterministic, even when the issuer can round down.
export function scoreAtAgency(condition: CardCondition, agency: AgencyId) {
  return gradeRange(condition, agency).max
}

export function rollAgencyGrade(condition: CardCondition, agency: AgencyId, roll: number) {
  const { min, max, highChance } = gradeRange(condition, agency)
  return roll < highChance ? max : min
}
