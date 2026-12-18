import { visits } from '../game/story/visits'
import { formatStory } from '../game/story/format'
import { money } from '../game/catalog'
import { curatedPack } from '../game/pack-catalog'
import { PEER_BULK_DISCOUNT, peerTotal } from '../game/peer-supply'
import { BOX_PACKS } from '../game/random'
import type { ClosingVisit } from '../game/resident'
import { newId } from '../lib/crypto-random'
import type { ViewProps } from '../ui-types'
import { PackArt } from './PackArt'
import { ArrowRight, PackageCheck } from './PixelIcons'
import '../styles/components/resident.css'

export function SupplyCounter({visit,p,blocked}:{visit:ClosingVisit;p:ViewProps;blocked:boolean}){
  const {act,navigate,state}=p
  const {supplier,peer:offer}=visits
  if(visit.kind==='supplier'){
    const accept=(order:boolean)=>{
      if(!act({type:'MEET_SUPPLIER',id:newId()},supplier.accepted))return
      if(order)navigate('packs')
    }
    return <aside className="trade-clipboard resident-clipboard supply-counter" aria-label={supplier.panelLabel}>
      <div className="clipboard-content">
        <h2>{formatStory(supplier.title,{name:visit.name})}</h2>
        <p>{supplier.text}</p>
        <dl className="supplier-terms">
          {supplier.terms.map(term=><div key={term.title}><dt>{term.title}</dt><dd>{term.text}</dd></div>)}
        </dl>
        <p>{supplier.tip}</p>
      </div>
      <div className="resident-decisions">
        <button type="button" className="game-button accept-trade" disabled={blocked} onClick={()=>accept(true)}>{supplier.order}<ArrowRight size={17}/></button>
        <button type="button" className="text-button" disabled={blocked} onClick={()=>accept(false)}>{supplier.return}</button>
      </div>
    </aside>
  }
  const {peer}=visit
  const boxes=peer.lots.reduce((sum,l)=>sum+l.boxes,0)
  const subtotal=peer.lots.reduce((sum,l)=>sum+l.boxes*l.price,0)
  const total=peerTotal(peer)
  return <aside className="trade-clipboard resident-clipboard supply-counter" aria-label={offer.panelLabel}>
    <div className="clipboard-content">
      <h2>{formatStory(offer.title,{name:peer.name})}</h2>
      <div className="peer-lots">
        {peer.lots.map(lot=>{
          const pack=curatedPack(lot.setId)!,name=pack.name
          return <div className="peer-lot" key={lot.setId}>
            <div className="peer-pack"><PackArt setId={lot.setId} name={name}/></div>
            <div>
              <strong>{name}</strong>
              <p><s>{money(pack.cost*BOX_PACKS)}</s> <b>{money(lot.price)} / 盒</b> · {lot.discount/10} 折</p>
              <small>剩余 {lot.boxes} 盒</small>
            </div>
            <button type="button" aria-label={`买入一盒${name}`} className="button secondary" disabled={blocked||state.cash<lot.price}
              onClick={()=>act({type:'BUY_PEER',offerId:peer.id,setId:lot.setId,boxes:1,id:newId()},formatStory(offer.boughtOne,{name}))}>{state.cash<lot.price?'资金不足':'买 1 盒'}</button>
          </div>
        })}
      </div>
      {peer.partial?<p>{offer.partial}</p>:<p>{formatStory(offer.bulkOffer,{boxes,discount:PEER_BULK_DISCOUNT})}<b>{money(subtotal-total)}</b>{offer.bulkNote}</p>}
    </div>
    <div className="resident-decisions">
      {!peer.partial&&<button type="button" className="game-button accept-trade" disabled={blocked||state.cash<total}
        onClick={()=>act({type:'BUY_PEER',offerId:peer.id,all:true,id:newId()},formatStory(offer.boughtAll,{boxes,total:money(total)}))}>
        <PackageCheck size={17}/>全部收下 · {money(total)}{state.cash<total?`（还差 ${money(total-state.cash)}）`:''}
      </button>}
      <button type="button" className="text-button" disabled={blocked} onClick={()=>act({type:'DECLINE_PEER',offerId:peer.id,id:newId()},offer.declined)}>{peer.partial?offer.declineRest:offer.decline}</button>
    </div>
  </aside>
}
