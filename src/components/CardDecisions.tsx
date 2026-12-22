import { useMemo, useState } from 'react'
import { recommendedCardQuote } from '../game/counter-pricing'
import { money } from '../game/catalog'
import { batchSize, readyForShelf, stockBatch } from '../game/collectors'
import type { OwnedCard } from '../game/types'
import { newId } from '../lib/crypto-random'
import { displayName } from '../lib/locale'
import type { ViewProps } from '../ui-types'
import '../styles/components/card-decisions.css'

const nameOf=(card:OwnedCard)=>displayName(card.name,card.language)
type ShopTools=Pick<ViewProps,'act'|'state'>

export function StockDesk({shop,cards}:{shop:ShopTools;cards:OwnedCard[]}) {
  const {state}=shop
  const [skip,setSkip]=useState<string[]>([])
  const stock=useMemo(()=>cards.filter(readyForShelf).map(card=>({card,value:recommendedCardQuote(card,state)}))
    .sort((a,b)=>b.value-a.value),[cards,state])
  const suggested=stock.filter(item=>item.value>=10&&item.value<=125).slice(0,batchSize)
  const ids=suggested.map(item=>item.card.uid).filter(uid=>!skip.includes(uid))
  const fits=!!stockBatch(state,ids,'preview')
  return <section className="stock-desk">
      <h3>批量上架</h3>
      <p>上架价 ¥10–125 的未评级真卡，未验品按裸卡行情标价。</p>
      {suggested.map(({card,value})=><label key={card.uid}>
        <input type="checkbox" checked={!skip.includes(card.uid)} onChange={e=>setSkip(e.target.checked?skip.filter(uid=>uid!==card.uid):[...skip,card.uid])}/>
        <span>{nameOf(card)} · {card.setId} #{card.localId}</span><b>{money(value)}</b>
      </label>)}
      <button className="button primary" disabled={!fits} onClick={()=>{
        if(shop.act({type:'STOCK_CARDS',uids:ids,id:newId()},'已批量上架'))setSkip([])
      }}>{!suggested.length?'暂无合适的卡':!ids.length?'请选择卡牌':fits?'上架 '+ids.length+' 张':'柜位不足，请减少勾选'}</button>
    </section>
}
