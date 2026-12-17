import { featureUnlocked } from './unlocks'
import { staffOf, STAFF_ROLES } from './staff'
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
  const staff=staffOf(state).members.map(member=>({...member,label:STAFF_ROLES.find(role=>role.role===member.role)!.label,working:member.paidDay===state.day}))
  const dayEntries=state.finance?.days.find(day=>day.day===state.day)?.entries??state.ledger.filter(entry=>entry.day===state.day)
  const industry=industryStory(state)
  return {
    ready:r?.day===state.day&&state.business?.day===state.day,
    industry:industry?.topic==='museum'||industry?.topic==='backlog'&&!featureUnlocked(state,'grading')?undefined:industry,
    complaints:state.ledger.filter(e=>e.day===state.day&&e.id.startsWith('certificate-claim-')),
    guests:guests.length+pickups, buyers:guests.filter(guest=>guest.kind==='buy').length+pickups,
    sellers:guests.filter(guest=>guest.kind==='sell').length, consignors:guests.filter(guest=>guest.kind==='consign').length,
    events:(state.business?.events??[]).filter(event=>event.startDay<=state.day&&event.endDay>=state.day&&(event.target.kind!=='graded'||featureUnlocked(state,'grading'))),
    staff, wages:dayEntries.filter(entry=>entry.kind==='rest'&&/工资/.test(entry.text)).reduce((sum,entry)=>sum-entry.amount,0),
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
