import type { ShelfAutomation, StaffRole, StaffState } from './types'

// Only v1 saves can contain employees. Migration drains their counter before play.
const roles=['guide','cashier','appraiser','restorer','forger']
const definition=(role:StaffRole)=>roles.includes(role)
const LIMITS: Partial<Record<StaffRole,number>> = { restorer:3, appraiser:6, forger:2 }
const positiveAmount = (n:number) => Number.isSafeInteger(n)&&n>=1&&n<=1_000_000

export function validStaff(staff:StaffState,currentDay:number):boolean {
  const integer=(n:unknown,min:number,max:number)=>Number.isSafeInteger(n)&&Number(n)>=min&&Number(n)<=max
  if(!staff||!integer(staff.day,1,currentDay)||!positiveAmount(staff.highPriceThreshold)||!Array.isArray(staff.members)||staff.members.length>5||!staff.uses||typeof staff.uses!=='object'||Array.isArray(staff.uses))return false
  if(!staff.members.every(m=>m&&!!definition(m.role)&&typeof m.name==='string'&&m.name.length>0&&m.name.length<=100&&integer(m.hiredDay,1,currentDay)&&integer(m.paidDay,m.hiredDay,currentDay)&&(m.skillXp===undefined||integer(m.skillXp,0,1_000_000_000))))return false
  if(new Set(staff.members.map(m=>m.role)).size!==staff.members.length)return false
  if(staff.shelves!==undefined&&!validShelfAutomation(staff.shelves))return false
  return Object.entries(staff.uses).every(([role,count])=>!!definition(role as StaffRole)&&integer(count,0,LIMITS[role as StaffRole]??0))
}

export function validShelfAutomation(settings: ShelfAutomation): boolean {
  return !!settings && typeof settings.autoRestock==='boolean' && typeof settings.autoPrice==='boolean'
    && Number.isSafeInteger(settings.cardTarget) && settings.cardTarget>=1 && settings.cardTarget<=12
    && (settings.packTarget===undefined||Number.isSafeInteger(settings.packTarget) && settings.packTarget>=1 && settings.packTarget<=30)
}
