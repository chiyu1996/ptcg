import { ShoppingBag, X } from './PixelIcons'
import { useLayoutEffect, useRef, useState } from 'react'
import { ConditionCard } from './ConditionCard'
import { ConsignmentTerms } from './ConsignmentTerms'
import { useOnRoomLeave, useWindowBack } from '../hooks/useWindow'
import { newId } from '../lib/crypto-random'
import { displayGrade, displayAgency } from '../game/authenticity'
import { cardQuoteDetails, hasCardEstimate } from '../game/counter-pricing'
import { MarketPrice } from './MarketPrice'
import { money } from '../game/catalog'
import { shelfCapacity } from '../game/progression'
import { reservedShoppingUnits } from '../game/shopping'
import { displayName } from '../lib/locale'
import type { Listing } from '../game/types'
import type { ViewProps } from '../ui-types'
import { consignmentBasePrice, consignmentSettlement } from '../game/consignment'
import { isSalePaused, usedCabinetCells } from '../game/sale-cabinet'

function SaleSlot({listing:l,p,editing,edit}:{listing:Listing;p:ViewProps;editing:boolean;edit:(id?:string)=>void}) {
  const trigger=useRef<HTMLButtonElement>(null)
  const editor=useRef<HTMLDivElement>(null)
  const [draft,setDraft]=useState<string>()
  const price=Number(draft??l.price)
  const minimum=l.consignment?consignmentBasePrice(l):1
  const valid=Number.isSafeInteger(price)&&price>=minimum&&price<=1_000_000
  const grade=l.card&&displayGrade(l.card)
  const reserved=reservedShoppingUnits(p.state,l.id)
  const paused=isSalePaused(l),name=displayName(l.name,l.card?.language)
  const quote=l.card&&!paused?cardQuoteDetails(l.card,p.state):undefined
  const unchecked=l.card && !hasCardEstimate(l.card)
  const terms=l.consignment&&!paused?consignmentSettlement(l):undefined
  const removeLabel=l.consignment?'退还':paused?'收回卡册':'下架'
  const close=()=>{
    setDraft(undefined)
    edit()
    trigger.current?.focus({preventScroll:true})
  }
  const savePrice=()=>{
    if(valid&&p.act({type:'REPRICE',listingId:l.id,price,id:newId()},'')){
      p.notify('售价已更新')
      close()
    }
  }
  useWindowBack(editing?close:undefined)
  useLayoutEffect(()=>{
    if(editing)editor.current?.scrollIntoView({block:'nearest'})
  },[editing])
  return <article className="cabinet-slot" data-paused={paused} data-listing-id={l.id}>
    <button className="cabinet-art" aria-label={`查看${paused?'停售':'在售'}${name}`} disabled={!l.card} onClick={()=>l.card&&p.detail(l.card)}>{l.card&&<ConditionCard card={l.card}/>}</button>
    <div className="cabinet-caption">
      <h3 title={name}>{name}</h3>
      <small>{grade&&l.card?`${displayAgency(l.card)??'CCIC'} ${grade} 分 · `:''}{l.consignment?`${l.consignment.owner} 寄售`:'单卡'} · 在架 {l.quantity}{reserved?` · 待结账 ${reserved}`:''}</small>
      <strong>{paused?'假卡已停售':'标价 '+money(l.price)}</strong>
      {quote && quote.multiplier!==1 && <small className="cabinet-market">行情 <MarketPrice quote={quote} unchecked={unchecked}/></small>}
      {terms?<small>基准 {money(terms.basePrice)} · 按标价卖出可赚 {money(terms.shopIncome)}</small>:null}
    </div>
    <div className="cabinet-actions">
      {!paused&&<button ref={trigger} className="text-button" disabled={reserved>0} aria-expanded={editing}
        onClick={()=>editing?close():edit(l.id)}>{reserved?'已选中':'改价'}</button>}
      <button className="text-button" aria-label={`${removeLabel}${name}`} disabled={reserved>0} onClick={()=>p.unlist(l.id)}><X size={11}/>{removeLabel}</button>
    </div>
    {editing&&<div ref={editor} className="cabinet-editor">
      <label>新售价 ¥
        <input type="number" autoFocus aria-label="新的每件售价" min={minimum} max={1000000} step={1}
          onFocus={e=>e.target.select()} value={draft??l.price} onChange={e=>setDraft(e.target.value)} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();savePrice()}}}/>
      </label>
      {l.consignment?<ConsignmentTerms listing={l} price={price}/>:<small>
        推荐价 {unchecked?'？ 未验品':money(quote?.price??l.basePrice)}
      </small>}
      {!valid&&<small role="alert">请输入 {money(minimum)} 至 ¥1,000,000 的整数。</small>}
      <div>
        <button type="button" className="button secondary" onClick={close}>取消</button>
        <button type="button" className="button primary" disabled={!valid||!!reserved||paused} onClick={savePrice}>保存售价</button>
      </div>
    </div>}
  </article>
}

export function CabinetStock({p,add}:{p:ViewProps;add:()=>void}) {
  const [editing,setEditing]=useState<string>()
  useOnRoomLeave(()=>setEditing(undefined))
  const singles=p.state.listings.filter(l=>l.kind==='card').sort((a,b)=>Number(isSalePaused(b))-Number(isSalePaused(a)))
  const paused=singles.filter(isSalePaused).length
  const used=usedCabinetCells(p.state.listings),capacity=shelfCapacity(p.state)
  return <section className="sale-cabinet" aria-label="出售货柜">
      <header className="cabinet-heading">
        <div><ShoppingBag size={20}/><h2>在售单卡 · {singles.length-paused} 张{paused>0?` · 停售 ${paused} 张`:''}</h2><small>{used} / {capacity} 格</small></div>
        <progress aria-label="货柜使用格数" value={used} max={capacity}/>
      </header>
      <section className="cabinet-section singles-cabinet" aria-label="出售单卡柜">
        <div className="cabinet-stock">{singles.map(l=><SaleSlot key={l.id} listing={l} p={p} editing={editing===l.id} edit={setEditing}/>)}
          {!singles.length&&<div className="cabinet-empty"><ShoppingBag size={26}/><strong>暂无在售单卡</strong>
            <button className="button secondary" onClick={add}>去单卡收藏上架</button>
          </div>}
        </div>
      </section>
    </section>
}
