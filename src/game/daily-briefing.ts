import { featureUnlocked } from './unlocks'
import { ownerOf } from './owner'
import type { GameState } from './types'
import { weeklySchedule } from './weekly-auction'
import { industryStory } from './industry'

// Saves created before the morning edition are already open; their next day gets an edition.
export const needsDailyBriefing = (state:GameState) => state.businessOpenedDay !== undefined && state.businessOpenedDay < state.day

export function dailyBriefing(state:GameState) {
  const pickups=state.pickup?.day===state.day?1:0
  const r=state.reception
  const guests=r?.day===state.day?[...r.queue,...r.completed,...(r.active?[r.active]:[]),...(r.retailQueue??[]),...(r.retailCompleted??[]),...(r.retail?[r.retail]:[])]:[]
  const industry=industryStory(state)
  return {
    ready:r?.day===state.day&&state.business?.day===state.day,
    industry:industry?.event||industry?.topic==='backlog'&&!featureUnlocked(state,'grading')?undefined:industry,
    complaints:state.ledger.filter(e=>e.day===state.day&&e.id.startsWith('certificate-claim-')),
    guests:guests.length+pickups, buyers:guests.filter(guest=>guest.kind==='buy').length+pickups,
    sellers:guests.filter(guest=>guest.kind==='sell').length, consignors:guests.filter(guest=>guest.kind==='consign').length,
    events:(state.business?.events??[]).filter(event=>event.startDay<=state.day&&event.endDay>=state.day&&(event.target.kind!=='graded'||featureUnlocked(state,'grading'))),
    reputation:ownerOf(state).reputation,
    stamina:ownerOf(state).stamina,
    debt:state.resident?.debt??0,
    rentDue:state.resident?.visits.some(visit=>visit.kind==='rent')??false,
    grading:featureUnlocked(state,'grading')?state.gradingJobs.length:0,
    returned:state.history.at(-1)?.graded??0,
    yesterday:state.history.at(-1),
    auction:featureUnlocked(state,'afterHours')?state.business?.auction:undefined,
    weekly:featureUnlocked(state,'afterHours')?weeklySchedule(state.day):undefined,
  }
}
