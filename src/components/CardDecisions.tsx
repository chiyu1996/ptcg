import { useMemo, useState } from 'react'
import { recommendedCardQuote } from '../game/counter-pricing'
import { money } from '../game/catalog'
import { CUSTOMERS } from '../game/customers'
import { batchSize, collectorRequest, pickupQuote, COLLECTOR_BASE_PERCENT, COLLECTOR_FEE, readyForShelf, stockBatch } from '../game/collectors'
import type { OwnedCard } from '../game/types'
import { newId } from '../lib/crypto-random'
import { displayName } from '../lib/locale'
import type { ViewProps } from '../ui-types'
import { Modal } from './Modal'
import '../styles/components/card-decisions.css'

const nameOf=(card:OwnedCard)=>displayName(card.name,card.language)
type ShopTools=Pick<ViewProps,'act'|'state'|'detail'|'navigate'>

function PickupNote({shop}:{shop:ShopTools}) {
  const {state,act}=shop, request=collectorRequest(state), order=state.pickup
  if(!order&&state.businessClosedDay===state.day)return <div className="collector-note">今日预约已结束，明早查看新的求购单。</div>
  return <div className="collector-note" aria-live="polite">
    {order?<><span>{CUSTOMERS[order.customer].name} 已预约 <b>{nameOf(order.card)} · {money(order.price)}</b>，第 {order.day} 天开门收款</span>
      {state.businessClosedDay!==state.day&&<button onClick={()=>act({type:'CANCEL_PICKUP',uid:order.card.uid,id:newId()},'已放回卡册')}>取消预约</button>}</>:
      <span><b>{request.name} 求购 · {request.target}</b>　加价 {request.premium}% 起，每天限 1 张，次日开门取卡</span>}
  </div>
}

function BookButton({shop,card}:{shop:ShopTools;card:OwnedCard}) {
  const {state,act}=shop
  const quote=pickupQuote(state,card)
  if(!quote||state.pickup||state.businessClosedDay===state.day)return null
  return <button className="order-book" onClick={()=>act({type:'BOOK_PICKUP',uid:card.uid,price:quote.price,id:newId()},'已留给收藏家')}>预约 {money(quote.price)} · +{quote.premium}%</button>
}

export function StockDesk({shop,cards,close}:{shop:ShopTools;cards:OwnedCard[];close:()=>void}) {
  const {state}=shop
  const [chosen,setChosen]=useState('')
  const [skip,setSkip]=useState<string[]>([])
  const stock=useMemo(()=>cards.filter(readyForShelf).map(card=>({card,value:recommendedCardQuote(card,state),quote:pickupQuote(state,card)}))
    .sort((a,b)=>b.value-a.value),[cards,state])
  const offers=stock.filter(item=>item.quote)
  const target=offers.find(item=>item.card.uid===chosen)??offers[0]
  const suggested=stock.filter(item=>item.value>=10&&item.value<=125).slice(0,batchSize)
  const ids=suggested.map(item=>item.card.uid).filter(uid=>!skip.includes(uid))
  const fits=!!stockBatch(state,ids,'preview')
  return <Modal title="理货与预约" onClose={close}>
    <section className="stock-desk">
      {state.collectorAccess||state.pickup?<PickupNote shop={shop}/>:<div className="collector-note collector-upgrade">
        <span><b>扩展 · 收藏家预约</b><br/>每天预约 1 张真卡，加价 {COLLECTOR_BASE_PERCENT}% 起。<br/>{state.cash<COLLECTOR_FEE?'还差 '+money(COLLECTOR_FEE-state.cash):'开通后剩余 '+money(state.cash-COLLECTOR_FEE)}</span>
        <button disabled={state.cash<COLLECTOR_FEE} onClick={()=>shop.act({type:'UNLOCK_COLLECTORS',id:newId()},'已永久开通收藏家预约')}>
          {state.cash<COLLECTOR_FEE?'现金不足':'永久开通'} · {money(COLLECTOR_FEE)}
        </button>
      </div>}
      {state.collectorAccess&&!state.pickup&&state.businessClosedDay!==state.day&&(target?<div className="stock-book">
        <select aria-label="选择预约卡牌" value={target.card.uid} onChange={e=>setChosen(e.target.value)}>
          {offers.map(({card,value})=><option value={card.uid} key={card.uid}>{nameOf(card)} · {card.setId} #{card.localId} · {money(value)}</option>)}
        </select>
        <BookButton card={target.card} shop={shop}/>
      </div>:<p>当前筛选下没有符合求购条件的未评级真卡。</p>)}
      <h3>批量上架</h3>
      <p>推荐价 ¥10–125 的未评级真卡，勾选后一起上架。</p>
      {suggested.map(({card,value})=><label key={card.uid}>
        <input type="checkbox" checked={!skip.includes(card.uid)} onChange={e=>setSkip(e.target.checked?skip.filter(uid=>uid!==card.uid):[...skip,card.uid])}/>
        <span>{nameOf(card)} · {card.setId} #{card.localId}</span><b>{money(value)}</b>
      </label>)}
      <button className="button primary" disabled={!fits} onClick={()=>{
        if(shop.act({type:'STOCK_CARDS',uids:ids,id:newId()},'已批量上架')){close();shop.navigate('shop')}
      }}>{!suggested.length?'暂无合适的卡':!ids.length?'请选择卡牌':fits?'上架 '+ids.length+' 张 · 回柜台':'柜位不足，请减少勾选'}</button>
    </section>
  </Modal>
}
