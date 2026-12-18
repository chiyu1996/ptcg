import { ShoppingBag, X } from './PixelIcons'
import type { ReactNode } from 'react'
import { ConditionCard } from './ConditionCard'
import { Modal } from './Modal'
import { money } from '../game/catalog'
import { shelfCapacity } from '../game/progression'
import { reservedShoppingUnits } from '../game/shopping'
import { displayName } from '../lib/locale'
import type { Listing } from '../game/types'
import type { ViewProps } from '../ui-types'
import { consignmentSettlement } from '../game/consignment'
import { isSalePaused, usedCabinetCells } from '../game/sale-cabinet'

function SaleSlot({listing:l,p}:{listing:Listing;p:ViewProps}) {
  const reserved=reservedShoppingUnits(p.state,l.id)
  const paused=isSalePaused(l),name=displayName(l.name,l.card?.language)
  const terms=l.consignment&&!paused?consignmentSettlement(l):undefined
  const removeLabel=l.consignment?'退还':paused?'收回卡册':'下架'
  return <article className="cabinet-slot" data-paused={paused} data-listing-id={l.id}>
    <button className="cabinet-art" aria-label={`查看${paused?'停售':'在售'}${name}`} disabled={!l.card} onClick={()=>l.card&&p.detail(l.card)}>{l.card&&<ConditionCard card={l.card}/>}</button>
    <div className="cabinet-caption">
      <h3 title={name}>{name}</h3>
      <small>{l.card?.grade?`${l.card.gradingAgency} ${l.card.grade} 分 · `:''}{l.consignment?`${l.consignment.owner} 寄售`:'单卡'} · 在架 {l.quantity}{reserved?` · 待结账 ${reserved}`:''}</small>
      <strong>{paused?'假卡已停售':money(l.price)}</strong>
      {terms?<small>基准 {money(terms.basePrice)} · 按标价卖出可赚 {money(terms.shopIncome)}</small>:null}
    </div>
    <div className="cabinet-actions">
      {!paused&&<button className="text-button" disabled={reserved>0} onClick={()=>p.reprice(l.id)}>{reserved?'已选中':'改价'}</button>}
      <button className="text-button" aria-label={`${removeLabel}${name}`} disabled={reserved>0} onClick={()=>p.unlist(l.id)}><X size={11}/>{removeLabel}</button>
    </div>
  </article>
}

export function SaleCabinet({p,close}:{p:ViewProps;close:()=>void}) {
  return <Modal title="出售货柜" onClose={close} wide><CabinetStock p={p}/></Modal>
}

export function CabinetStock({p,tools}:{p:ViewProps;tools?:ReactNode}) {
  const singles=p.state.listings.filter(l=>l.kind==='card').sort((a,b)=>Number(isSalePaused(b))-Number(isSalePaused(a)))
  const paused=singles.filter(isSalePaused).length
  const used=usedCabinetCells(p.state.listings),capacity=shelfCapacity(p.state)
  return <section className="sale-cabinet" aria-label="出售货柜">
      <header className="cabinet-heading">
        <div><ShoppingBag size={20}/><h2>在售单卡 · {singles.length-paused} 张{paused>0?` · 停售 ${paused} 张`:''}</h2><small>{used} / {capacity} 格</small></div>
        <progress aria-label="货柜使用格数" value={used} max={capacity}/>
      </header>
      <section className="cabinet-section singles-cabinet" aria-label="出售单卡柜">
        <div className="cabinet-stock">{singles.map(l=><SaleSlot key={l.id} listing={l} p={p}/>)}
          {!singles.length&&<div className="cabinet-empty"><ShoppingBag size={26}/><strong>暂无在售单卡</strong>{tools&&<p>从卡册挑一张卡，按推荐价上架。</p>}</div>}
        </div>
      </section>
      {tools&&<footer className="cabinet-tools">{tools}</footer>}
    </section>
}
