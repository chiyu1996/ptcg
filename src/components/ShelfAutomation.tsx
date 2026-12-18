import { useState } from 'react'
import { validShelfAutomation } from '../game/staff'
import { canStaffShelves, SHELF_STAFF_LEVEL, shelfAutomationOf } from '../game/merchandising'
import { money } from '../game/catalog'
import { newId } from '../lib/crypto-random'
import type { GameAction, GameState } from '../game/types'
import { LockKeyhole, UsersRound } from './PixelIcons'

export function ShelfAutomation({state,act}:{state:GameState;act:(action:GameAction,message:string)=>boolean}) {
  const current=shelfAutomationOf(state),[draft,setDraft]=useState({...current})
  const enabled=canStaffShelves(state),valid=validShelfAutomation(draft)
  const changed=(Object.keys(current) as (keyof typeof current)[]).some(key=>draft[key]!==current[key])
  return <form className="shelf-automation" onSubmit={e=>{e.preventDefault();if(valid&&enabled)act({type:'SET_SHELF_AUTOMATION',settings:draft,id:newId()},'理货设置已保存。')}}>
    <h3><UsersRound size={20}/>店员理货</h3>
    {!enabled?<p className="automation-locked"><LockKeyhole size={15}/>需店铺 Lv.{SHELF_STAFF_LEVEL} · 收银员在岗</p>:null}
    <fieldset disabled={!enabled}><label className="automation-toggle"><input type="checkbox" checked={draft.autoRestock} onChange={e=>setDraft(d=>({...d,autoRestock:e.target.checked}))}/><span><b>自动补货</b></span></label><label className="automation-toggle"><input type="checkbox" checked={draft.autoPrice} onChange={e=>setDraft(d=>({...d,autoPrice:e.target.checked}))}/><span><b>自动设置价格</b></span></label>
    <div className="automation-targets"><label>在售单卡目标<input aria-label="在售单卡目标" type="number" min={1} max={12} value={draft.cardTarget} onChange={e=>setDraft(d=>({...d,cardTarget:Number(e.target.value)}))}/></label></div>
    <p className="automation-note">单卡范围 · 已确认真品 · 未评级 · 低于 {money(state.staff?.highPriceThreshold??300)}</p>
    <button className="button primary" disabled={!valid||!changed}>保存理货指令</button></fieldset>
  </form>
}
