import { isBankrupt } from './emergency-loan'
import { createGame, levelOf } from './engine'
import { parseSave, SAVE_KEY } from './storage'
import type { GameState } from './types'
import { newId } from '../lib/crypto-random'

export const SAVE_LIBRARY_KEY = `${SAVE_KEY}-slots-v1`
export const MAX_SAVE_SLOTS = 3
type LocalStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
export interface SaveSlot { id:string; name:string; createdAt:number; updatedAt:number; raw:string }
export interface SaveLibrary { version:1; activeId?:string; slots:SaveSlot[] }

/** The library is authoritative. The old single-save key remains a compatibility mirror. */
export function readSaveLibrary(store:LocalStore=localStorage):SaveLibrary {
  const raw=store.getItem(SAVE_LIBRARY_KEY)
  if(raw!==null){
    let data:SaveLibrary
    try { data=JSON.parse(raw) } catch { throw new Error('存档目录无法读取，请先备份本机数据。') }
    if(!data||data.version!==1||!Array.isArray(data.slots)||data.slots.length>MAX_SAVE_SLOTS||new Set(data.slots.map(s=>s?.id)).size!==data.slots.length||data.slots.some(s=>!s||typeof s.id!=='string'||!s.id||typeof s.name!=='string'||typeof s.raw!=='string'||!Number.isSafeInteger(s.updatedAt)||!Number.isSafeInteger(s.createdAt)))throw new Error('存档目录不完整，请先备份本机数据。')
    return data
  }
  const old=store.getItem(SAVE_KEY)
  const library:SaveLibrary={version:1,slots:old?[{id:'legacy',name:'我的小店',createdAt:Date.now(),updatedAt:Date.now(),raw:old}]:[],...(old?{activeId:'legacy'}:{})}
  // Also keep an empty index: deleting the final slot must not resurrect legacy data.
  store.setItem(SAVE_LIBRARY_KEY,JSON.stringify(library))
  return library
}

function addSaveSlot(name:string,state:GameState,store:LocalStore):SaveSlot {
  const library=readSaveLibrary(store)
  if(library.slots.length>=MAX_SAVE_SLOTS)throw new Error('存档位已满，请先删除一份不需要的存档。')
  const now=Date.now(),slot={id:newId(),name:name.trim().slice(0,20)||'我的小店',createdAt:now,updatedAt:now,raw:JSON.stringify({...state,randomSeed:state.randomSeed??newId()})}
  store.setItem(SAVE_LIBRARY_KEY,JSON.stringify({...library,activeId:slot.id,slots:[...library.slots,slot]}))
  return slot
}

export const createSaveSlot=(name:string,store:LocalStore=localStorage)=>addSaveSlot(name,{...createGame(),beginnerGuide:'pending'},store)
export function importSaveSlot(raw:string,name:string,store:LocalStore=localStorage) {
  return addSaveSlot(name,parseSave(raw).state,store)
}

export function loadSaveSlot(id:string,store:LocalStore=localStorage) {
  const library=readSaveLibrary(store),slot=library.slots.find(s=>s.id===id)
  if(!slot)throw new Error('这份存档已不存在，请重新选择。')
  // Validate and migrate before selecting it; a damaged slot never overwrites another one.
  const result=parseSave(slot.raw)
  if(!result.state.randomSeed){
    result.state={...result.state,randomSeed:newId()}
    slot.raw=JSON.stringify(result.state)
  }
  store.setItem(SAVE_LIBRARY_KEY,JSON.stringify({...library,activeId:id}))
  return {...result,slot}
}

export function persistSaveSlot(id:string,state:GameState,store:LocalStore=localStorage) {
  const library=readSaveLibrary(store)
  if(!library.slots.some(s=>s.id===id))throw new Error('当前存档已被删除，无法自动保存。')
  const raw=JSON.stringify(state),updatedAt=Date.now()
  store.setItem(SAVE_LIBRARY_KEY,JSON.stringify({...library,activeId:id,slots:library.slots.map(s=>s.id===id?{...s,raw,updatedAt}:s)}))
  store.setItem(SAVE_KEY,raw)
}

export function deleteSaveSlot(id:string,store:LocalStore=localStorage) {
  const library=readSaveLibrary(store),slots=library.slots.filter(s=>s.id!==id)
  if(slots.length===library.slots.length)return
  const activeId=library.activeId===id?undefined:library.activeId
  store.setItem(SAVE_LIBRARY_KEY,JSON.stringify({version:1,slots,...(activeId?{activeId}:{})}))
  if(library.activeId===id)store.removeItem(SAVE_KEY)
}

export function saveSlotSummary(slot:SaveSlot) {
  try {
    const result=parseSave(slot.raw)
    return {day:result.state.day,cash:result.state.cash,level:levelOf(result.state),xp:result.state.xp,cards:result.state.cards.length,valid:true,...(isBankrupt(result.state)?{bankrupt:true}:{})}
  } catch { return {day:0,cash:0,level:0,xp:0,cards:0,valid:false,bankrupt:false} }
}
