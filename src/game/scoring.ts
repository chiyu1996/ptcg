import config from '../data/balance/scoring.json'
import type { AgencyId, DefectKind } from './types'

function isAgency(value: string): value is AgencyId {
  return Object.hasOwn(config.agencies, value)
}

function isDefectKind(value: string): value is DefectKind {
  return Object.hasOwn(config.condition.penalties, value)
}

const { rawCardAgency, condition: { generation: { kindPool } } } = config
if (!isAgency(rawCardAgency)) throw new Error('Unknown raw card agency in scoring.json')
if (!kindPool.length || !kindPool.every(isDefectKind)) throw new Error('Invalid defect pool in scoring.json')

export const scoring = config
export const RAW_CARD_AGENCY: AgencyId = rawCardAgency
export const DEFECT_POOL: readonly DefectKind[] = kindPool
