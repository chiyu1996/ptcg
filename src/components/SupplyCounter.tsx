import { money } from '../game/catalog'
import { curatedPack } from '../game/pack-catalog'
import { peerTotal } from '../game/peer-supply'
import { BOX_PACKS } from '../game/random'
import type { ClosingVisit } from '../game/resident'
import { newId } from '../hooks/useGame'
import type { ViewProps } from '../ui-types'
import { PackArt } from './PackArt'
import { ArrowRight, PackageCheck } from './PixelIcons'
import './resident.css'

export function SupplyCounter({visit,p,blocked}:{visit:ClosingVisit;p:ViewProps;blocked:boolean}){
  const {act,navigate,state}=p
  if(visit.kind==='supplier'){
    const accept=(order:boolean)=>{
      if(!act({type:'MEET_SUPPLIER',id:newId()},'已收下名片，可以在开包桌电话订货了。'))return
      if(order)navigate('packs')
    }
    return <aside className="trade-clipboard resident-clipboard supply-counter" aria-label="官方供货商名片">
      <div className="clipboard-content">
        <h2>{visit.name} · 官方供货商</h2>
        <p>把我的电话存好，在「开包」里就能打电话订货。今天预付，明早送到店里。</p>
        <dl className="supplier-terms">
          <div><dt>初始额度</dt><dd>每天 1 盒</dd></div>
          <div><dt>付费升级</dt><dd>每级多订 1 盒，开放一个老系列</dd></div>
        </dl>
        <p>有时同行也会带着现货来店里。碰上合适的老盒，可以直接收下。</p>
      </div>
      <div className="resident-decisions">
        <button type="button" className="game-button accept-trade" disabled={blocked} onClick={()=>accept(true)}>解锁电话订货<ArrowRight size={17}/></button>
        <button type="button" className="text-button" disabled={blocked} onClick={()=>accept(false)}>收下名片，回柜台</button>
      </div>
    </aside>
  }
  const {peer}=visit
  const boxes=peer.lots.reduce((sum,l)=>sum+l.boxes,0)
  const subtotal=peer.lots.reduce((sum,l)=>sum+l.boxes*l.price,0)
  const total=peerTotal(peer)
  return <aside className="trade-clipboard resident-clipboard supply-counter" aria-label="同行现货">
    <div className="clipboard-content">
      <h2>{peer.name}的现货 · 买下即入库</h2>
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
              onClick={()=>act({type:'BUY_PEER',offerId:peer.id,setId:lot.setId,boxes:1,id:newId()},`${name} × 1 盒已入库。`)}>{state.cash<lot.price?'资金不足':'买 1 盒'}</button>
          </div>
        })}
      </div>
      {peer.partial?<p>已按盒购买，剩余现货可继续单买。</p>:<p>一次收下全部 {boxes} 盒再打八折，省 <b>{money(subtotal-total)}</b>。单买后不再享受额外折扣。</p>}
    </div>
    <div className="resident-decisions">
      {!peer.partial&&<button type="button" className="game-button accept-trade" disabled={blocked||state.cash<total}
        onClick={()=>act({type:'BUY_PEER',offerId:peer.id,all:true,id:newId()},`已收下全部 ${boxes} 盒，支付 ${money(total)}。`)}>
        <PackageCheck size={17}/>全部收下 · {money(total)}{state.cash<total?`（还差 ${money(total-state.cash)}）`:''}
      </button>}
      <button type="button" className="text-button" disabled={blocked} onClick={()=>act({type:'DECLINE_PEER',offerId:peer.id,id:newId()},'同行已离店。')}>{peer.partial?'剩下的就不要了':'婉拒同行'}</button>
    </div>
  </aside>
}
