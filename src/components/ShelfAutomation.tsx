import { useState } from 'react'
import { validShelfAutomation } from '../game/staff'
import { canStaffShelves, SHELF_STAFF_LEVEL, shelfAutomationOf } from '../game/merchandising'
import { money } from '../game/catalog'
import { newId } from '../lib/crypto-random'
import type { GameAction, GameState } from '../game/types'
import { LockKeyhole } from './PixelIcons'

export function ShelfAutomation({state,act}:{state:GameState;act:(action:GameAction,message:string)=>boolean}) {
  const current=shelfAutomationOf(state),[draft,setDraft]=useState({...current})
  const currentLimit=state.shelfThreshold??300
  const [limit,setLimit]=useState(String(currentLimit))
  const amount=Number(limit)
  const enabled=canStaffShelves(state)
  const valid=validShelfAutomation(draft)&&Number.isSafeInteger(amount)&&amount>=1&&amount<=1_000_000
  const changed=(Object.keys(current) as (keyof typeof current)[]).some(key=>draft[key]!==current[key])
  function save(){
    if (!valid||!enabled) return
    if(amount!==currentLimit&&!act({type:'SET_STAFF_THRESHOLD',amount,id:newId()},changed?'':'高价保护上限已保存。'))return
    if(changed)act({type:'SET_SHELF_AUTOMATION',settings:draft,id:newId()},'理货设置已保存。')
  }
  return <form className="shelf-automation" onSubmit={e=>{e.preventDefault();save()}}>
    {!enabled?<p className="automation-locked"><LockKeyhole size={15}/>需店铺 Lv.{SHELF_STAFF_LEVEL}</p>:null}
    <fieldset disabled={!enabled}>
      <label className="automation-toggle"><input type="checkbox" checked={draft.autoRestock} onChange={e=>setDraft(d=>({...d,autoRestock:e.target.checked}))}/><span><b>自动补货</b><small>只从卡册补充库存，不会自动进货。</small></span></label>
      <label className="automation-toggle"><input type="checkbox" checked={draft.autoPrice} onChange={e=>setDraft(d=>({...d,autoPrice:e.target.checked}))}/><span><b>自动定价</b><small>跳过顾客已预留的卡与寄售卡。</small></span></label>
      <div className="automation-targets">
        <label>在售单卡目标<input type="number" min={1} max={12} value={draft.cardTarget||''} onChange={e=>setDraft(d=>({...d,cardTarget:Number(e.target.value)}))}/></label>
        <label>高价保护上限（含）<input type="number" min={1} max={1000000} step={1} value={limit} onChange={e=>setLimit(e.target.value)}/></label>
      </div>
      <p className="automation-note">只处理未评级的自有真卡。{valid?'估值达到 '+money(amount)+' 的卡由你手动处理。':'目标为 1–12 张，保护上限为 ¥1–1,000,000。'}</p>
      <button className="button primary" disabled={!valid||(!changed&&amount===currentLimit)}>保存理货指令</button>
    </fieldset>
  </form>
}
