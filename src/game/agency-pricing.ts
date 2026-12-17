import type { AgencyId } from './types'

export const GRADING_FEES: Record<AgencyId,number> = { CCIC:180, PCG:240, CGC:320, BGS:480, PSA:650 }
export const GEM_MULTIPLIER: Record<AgencyId,number> = { CCIC:2, PCG:2.25, CGC:2.5, BGS:4, PSA:3 }
export function perfectGradeFloor(agency:AgencyId) {
  return agency === 'BGS' ? Math.max(800,GRADING_FEES.BGS,GRADING_FEES.PSA+1) : GRADING_FEES[agency]
}
export type MailSpeed='slow'|'fast'
export function postalRate(id:AgencyId,speed:MailSpeed='slow'){
  return speed==='fast'?{days:3,fee:Math.ceil(GRADING_FEES[id]*1.5)}:{days:7,fee:GRADING_FEES[id]}
}
