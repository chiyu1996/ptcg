import { useState } from 'react'
import { Box, Settings2 } from '../components/PixelIcons'
import { Modal } from '../components/Modal'
import { ShelfAutomation } from '../components/ShelfAutomation'
import { CabinetStock } from '../components/SaleCabinet'
import { money, packProduct } from '../game/catalog'
import { CURATED_PACKS, curatedSet, canBuyPack } from '../game/pack-catalog'
import { BOX_PACKS } from '../game/random'
import { boxesLeft, supplyOf } from '../game/supply'
import { featureUnlocked } from '../game/unlocks'
import type { ViewProps } from '../ui-types'
import Inventory from './Inventory'

function PackStock({state,buy,setId}:ViewProps) {
  const [chosen,choose]=useState(setId)
  const products=CURATED_PACKS.map(pack=>packProduct(curatedSet(pack,'ja'))).filter(item=>canBuyPack(state,item))
  const current=products.find(item=>item.setId===chosen)??products[0]
  const supply=supplyOf(state)
  if(!current)return null
  const due=supply.orders.reduce((count,order)=>order.setId===current.setId?count+order.boxes:count,0)
  const reason=!supply.introduced?'接待结束后找林经理开通订货':
    state.businessClosedDay===state.day?'明日营业后可订货':!boxesLeft(state)?'今日额度已用完':''
  return <section className="pack-stock-slip" aria-label="封包仓库">
    <div><Box size={16}/><strong>封包仓库</strong><span>{due>0?`明早到货 ${due} 盒`:reason||`今日还可订 ${boxesLeft(state)} 盒`}</span></div>
    <select aria-label="查看可订系列库存" value={current.setId} onChange={event=>choose(event.target.value)}>
      {products.map(item=><option key={item.id} value={item.setId}>{item.name} · {state.stock[item.id]?.quantity??0} 包</option>)}
    </select>
    <button type="button" className="button secondary" disabled={!!reason} title={reason}
      onClick={()=>buy(current)}>电话订货 · {money(current.cost*BOX_PACKS)}/盒</button>
  </section>
}

export default function Shelves(p:ViewProps) {
  const [automation,setAutomation]=useState(false)
  return <div className="shelf-desk">
    <CabinetStock p={p} tools={<>
      {featureUnlocked(p.state,'shelfAutomation')&&<button className="button secondary" onClick={()=>setAutomation(true)}><Settings2 size={16}/>自动理货</button>}
      <PackStock {...p}/>
    </>}/>
    <Inventory {...p} compact/>
    {automation&&<Modal title="自动理货" onClose={()=>setAutomation(false)}><ShelfAutomation state={p.state} act={p.act}/></Modal>}
  </div>
}
