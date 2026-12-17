import { useState } from 'react'
import { money } from '../game/catalog'
import { canBuyPack } from '../game/pack-catalog'
import { BOX_PACKS } from '../game/random'
import { SUGGESTED_CASH_RESERVE } from '../game/pack-support'
import { boxesLeft, dailyBoxes, supplyOf } from '../game/supply'
import { SUPPLIER } from '../game/resident'
import type { GameState, Product } from '../game/types'
import { displaySetName } from '../lib/locale'
import { ArrowRight } from './PixelIcons'
import { Modal } from './Modal'
import { ProductArt } from './ProductArt'

export function TradeModal({item,state,close,confirm}:{
  item:Product;state:GameState;close:()=>void;confirm:(boxes:number)=>void
}){
  const [boxes,setBoxes]=useState(1)
  const unit=item.cost*BOX_PACKS,remaining=boxesLeft(state)
  const max=Math.min(remaining,Math.floor(state.cash/unit))
  const valid=supplyOf(state).introduced&&canBuyPack(state,item)&&Number.isSafeInteger(boxes)&&boxes>=1&&boxes<=max
  const after=state.cash-unit*boxes
  return <Modal title={`电话订货 · ${SUPPLIER.name}`} onClose={close}>
    <div className="trade-product">
      <div className="trade-pack-preview"><ProductArt kind="pack" productId={item.id} setId={item.setId} language={item.language} image={item.image}/></div>
      <div><h3>{displaySetName(item.name)}</h3><p>{money(unit)} / 盒 · 每盒 {BOX_PACKS} 包</p></div>
    </div>
    <p className="collector-note">官方供货 Lv.{dailyBoxes(state)}　今日还可订 {remaining} 盒，所有系列共用。预付货款，第 {state.day+1} 天早上送到。</p>
    <label className="form-field">订货数量<div className="number-input">
      <button aria-label="减少数量" disabled={boxes<=1} onClick={()=>setBoxes(boxes-1)}>−</button>
      <input type="number" aria-label="预订盒数" min={1} max={max} value={boxes||''} onChange={e=>setBoxes(Number(e.target.value))}/>
      <button aria-label="增加数量" disabled={boxes>=max} onClick={()=>setBoxes(boxes+1)}>+</button></div><span>最多 {max} 盒</span></label>
    <div className="trade-total"><span>预付货款</span><strong>{money(unit*boxes)}</strong></div>
    <p role="status" className={`trade-reserve ${after<SUGGESTED_CASH_RESERVE?'low':''}`}>{!valid?after<0?'现金不足':'请检查预订数量和今日额度':`付款后现金 ${money(after)}${after<SUGGESTED_CASH_RESERVE?' · 周转金偏低':''}`}</p>
    <button className="button primary modal-action" disabled={!valid} onClick={()=>confirm(boxes)}>确认预订 <ArrowRight size={16}/></button>
  </Modal>
}
