import { describe, expect, it } from 'vitest'
import { createGame } from './engine'
import { SAVE_KEY } from './storage'
import { createSaveSlot, deleteSaveSlot, loadSaveSlot, persistSaveSlot, readSaveLibrary, SAVE_LIBRARY_KEY, saveSlotSummary } from './save-slots'

function storage(initial:Record<string,string>={}) {
  const data=new Map(Object.entries(initial))
  return {data,getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>{data.set(key,value)},removeItem:(key:string)=>{data.delete(key)}}
}

describe('independent local game slots',()=>{
  it('imports the existing single save once without altering its progress',()=>{
    const game={...createGame(),cash:12345},raw=JSON.stringify(game),store=storage({[SAVE_KEY]:raw})
    const library=readSaveLibrary(store)
    expect(library.slots).toHaveLength(1)
    expect(library.slots[0].raw).toBe(raw)
    expect(readSaveLibrary(store)).toEqual(library)
    expect(loadSaveSlot('legacy',store).state.cash).toBe(12345)
    expect(store.getItem(SAVE_KEY)).toBe(raw)
  })
  it('creates three separate games and refuses to overwrite them when full',()=>{
    const store=storage(),one=createSaveSlot(' 第一家 ',store),two=createSaveSlot('第二家',store),three=createSaveSlot('',store)
    expect(new Set([one.id,two.id,three.id]).size).toBe(3)
    expect(one.name).toBe('第一家');expect(three.name).toBe('我的小店')
    expect(loadSaveSlot(two.id,store).state.day).toBe(1)
    const before=store.getItem(SAVE_LIBRARY_KEY)
    expect(()=>createSaveSlot('第四家',store)).toThrow('已满')
    expect(store.getItem(SAVE_LIBRARY_KEY)).toBe(before)
  })
  it('saves only the selected shop and preserves all other slots',()=>{
    const store=storage(),one=createSaveSlot('一',store),two=createSaveSlot('二',store)
    const game={...loadSaveSlot(one.id,store).state,cash:54321}
    persistSaveSlot(one.id,game,store)
    expect(loadSaveSlot(one.id,store).state.cash).toBe(54321)
    expect(readSaveLibrary(store).slots.find(s=>s.id===two.id)!.raw).toBe(two.raw)
    expect(JSON.parse(store.getItem(SAVE_KEY)!).cash).toBe(54321)
  })
  it('deletes the selected slot without resurrecting it from the legacy mirror',()=>{
    const store=storage({[SAVE_KEY]:JSON.stringify(createGame())})
    const old=readSaveLibrary(store).slots[0]
    deleteSaveSlot(old.id,store)
    expect(readSaveLibrary(store).slots).toEqual([])
    expect(store.getItem(SAVE_KEY)).toBeNull()
    expect(()=>loadSaveSlot(old.id,store)).toThrow('不存在')
    expect(()=>persistSaveSlot(old.id,createGame(),store)).toThrow('已被删除')
    expect(readSaveLibrary(store).slots).toEqual([])
  })
  it('deletes one shop while keeping other shops loadable and frees a slot',()=>{
    const store=storage(),one=createSaveSlot('一',store),two=createSaveSlot('二',store)
    persistSaveSlot(two.id,{...createGame(),cash:7654},store)
    deleteSaveSlot(one.id,store)
    expect(loadSaveSlot(two.id,store).state.cash).toBe(7654)
    createSaveSlot('新店',store)
    expect(readSaveLibrary(store).slots).toHaveLength(2)
  })
  it('keeps a damaged legacy save intact and refuses to load it',()=>{
    const store=storage({[SAVE_KEY]:'<html>broken</html>'})
    const slot=readSaveLibrary(store).slots[0],before=store.getItem(SAVE_LIBRARY_KEY)
    expect(saveSlotSummary(slot).valid).toBe(false)
    expect(()=>loadSaveSlot(slot.id,store)).toThrow()
    expect(store.getItem(SAVE_LIBRARY_KEY)).toBe(before)
    expect(store.getItem(SAVE_KEY)).toBe('<html>broken</html>')
  })
  it('does not replace a damaged library or lose a slot after a storage failure',()=>{
    const bad=storage({[SAVE_LIBRARY_KEY]:'bad'})
    expect(()=>createSaveSlot('new',bad)).toThrow('无法读取')
    expect(bad.getItem(SAVE_LIBRARY_KEY)).toBe('bad')
    const store=storage(),slot=createSaveSlot('good',store),before=store.getItem(SAVE_LIBRARY_KEY)
    const full={...store,setItem:()=>{throw new Error('quota')}}
    expect(()=>persistSaveSlot(slot.id,{...createGame(),cash:99999},full)).toThrow('quota')
    expect(store.getItem(SAVE_LIBRARY_KEY)).toBe(before)
  })
})
