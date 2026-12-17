import { ShoppingBag, X } from './PixelIcons'
import { ConditionCard } from './ConditionCard'
import { Modal } from './Modal'
import { money } from '../game/catalog'
import { shelfCapacity } from '../game/progression'
import { reservedShoppingUnits } from '../game/shopping'
import { displayName } from '../lib/locale'
import type { Listing } from '../game/types'
import type { ViewProps } from '../ui-types'
import { consignmentSettlement } from '../game/consignment'
import { usedCabinetCells } from '../game/sale-cabinet'

function SaleSlot({listing:l,p}:{listing:Listing;p:ViewProps}) {
  const reserved=reservedShoppingUnits(p.state,l.id)
  const terms=l.consignment?consignmentSettlement(l):undefined
  return <article className="cabinet-slot" data-listing-id={l.id}>
    <button className="cabinet-art" aria-label={`查看在售${displayName(l.name,l.card?.language)}`} disabled={!l.card} onClick={()=>l.card&&p.detail(l.card)}>{l.card&&<ConditionCard card={l.card}/>}</button>
    <div className="cabinet-caption"><h3 title={displayName(l.name,l.card?.language)}>{displayName(l.name,l.card?.language)}</h3><small>{l.card?.grade?`${l.card.gradingAgency} ${l.card.grade} 分 · `:''}{l.consignment?`${l.consignment.owner} 寄售`:'单卡'} · 在架 {l.quantity}{reserved?` · 待结账 ${reserved}`:''}</small><strong>{money(l.price)}</strong>{terms?<small>基准 {money(terms.basePrice)} · 按标价卖出可赚 {money(terms.shopIncome)}</small>:null}</div>
    <div className="cabinet-actions"><button className="text-button" disabled={reserved>0} onClick={()=>p.reprice(l.id)}>{reserved?'已选中':'改价'}</button><button className="text-button" aria-label={`下架${displayName(l.name,l.card?.language)}`} disabled={reserved>0} onClick={()=>p.unlist(l.id)}><X size={11}/>{l.consignment?'退还':'下架'}</button></div>
  </article>
}

export function SaleCabinet({p,close}:{p:ViewProps;close:()=>void}) {
  const singles=p.state.listings.filter(l=>l.kind==='card')
  return <Modal title="出售货柜" onClose={close} wide>
    <section className="sale-cabinet" aria-label="出售货柜">
      <header className="cabinet-heading"><div><ShoppingBag size={20}/><h2>在售单卡 · {singles.length} 张</h2><small>{usedCabinetCells(p.state.listings)} / {shelfCapacity(p.state)} 格</small></div></header>
      <section className="cabinet-section singles-cabinet" aria-label="出售单卡柜">
        <div className="cabinet-stock">{singles.map(l=><SaleSlot key={l.id} listing={l} p={p}/>)}
          {!singles.length&&<div className="cabinet-empty"><ShoppingBag size={26}/><strong>暂无在售单卡</strong></div>}
        </div>
      </section>
    </section>
  </Modal>
}
