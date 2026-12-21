import { knownFraud, displayGrade } from '../game/authenticity'
import { Activity, useMemo, useRef, useState } from 'react'
import { bulkQuote, bulkRules } from '../game/bulk-sale'
import { newId } from '../lib/crypto-random'
import type { OwnedCard } from '../game/types'
import { Coins, ArrowUpRight } from '../components/PixelIcons'
import { money } from '../game/catalog'
import { CardAlbum } from '../components/CardAlbum'
import { useOnRoomLeave, useWindowBack } from '../hooks/useWindow'
import { CabinetStock } from '../components/SaleCabinet'
import { ShelfAutomation } from '../components/ShelfAutomation'
import { CardPriceHistory } from '../components/CardPriceHistory'
import { recommendedCardQuote } from '../game/counter-pricing'
import { canPlaceInCabinet } from '../game/sale-cabinet'
import { displayName } from '../lib/locale'
import type { InventoryTab, ViewProps } from '../ui-types'
import { featureUnlocked } from '../game/unlocks'
import { StockDesk } from '../components/CardDecisions'

function BulkSale({state,act,cards,filtered,close,input,setInput}:Pick<ViewProps,'state'|'act'> & {
  cards:OwnedCard[]; filtered:boolean; close:()=>void; input:string; setInput:(input:string)=>void
}){
  const [includeUnchecked,setIncludeUnchecked]=useState(false)
  const [keepOne,setKeepOne]=useState(false)
  const limit=Number(input)
  const {rows,total,marketTotal,available,budget,experience,deferred,kept}=useMemo(
    ()=>bulkQuote(state,limit,cards,includeUnchecked,keepOne),[state,limit,cards,includeUnchecked,keepOne])
  const sell=()=>{
    if(rows.length&&act({type:'SELL_LOW_CARDS',id:newId(),limit,total,includeUnchecked,uids:rows.map(r=>r.card.uid)},''))close()
  }
  return <section className="bulk-sale album-slip" aria-label="一键出售">
      <h3>一键出售</h3>
      <label>{filtered?'筛选结果':'全册单卡'} · 参考价低于 ¥
        <input autoFocus type="number" min="1" max="1000000" step="1" aria-label="出售价格上限" value={input} onChange={e=>setInput(e.target.value)}/>
      </label>
      <label><input type="checkbox" checked={keepOne} onChange={e=>setKeepOne(e.target.checked)}/>每种卡保留 1 张{keepOne&&`（留存 ${kept} 张）`}</label>
      <label><input type="checkbox" checked={includeUnchecked} onChange={e=>setIncludeUnchecked(e.target.checked)}/>包含未鉴定和存疑卡牌</label>
      {includeUnchecked&&<small>假卡可能被识破并退回，影响声誉。</small>}
      <div>参考价{bulkRules.rate===0.5?'五折':`${Number((bulkRules.rate*100).toFixed(6))}%`}回收，每张最低 ¥{bulkRules.minPrice}。每回收 ¥{bulkRules.revenuePerXp} 得 1 经验。<br/>今日剩余额度 {money(available)} / {money(budget)}，优先收低价卡。</div>
      {deferred>0&&<small>额度不足，{deferred} 张留在卡册。可上架出售或明天再来。</small>}
      <output aria-live="polite"><span>可回收 <b>{rows.length} 张</b></span><span>预计收入 <b>{money(total)}</b></span></output>
      <div>本批参考价合计 {money(marketTotal)} · 预计经验 +{experience}</div>
      <div className="scene-modal-actions"><button className="button secondary" onClick={close}>取消</button>
        <button className="button primary" disabled={!rows.length} onClick={sell}><Coins size={16}/>确认出售 {rows.length} 张</button></div>
    </section>
}

type Section = InventoryTab | 'graded'
const labels = { cards:'单卡收藏', graded:'评级收藏', cabinet:'出售柜', stock:'理货与预约' } as const

function StockPage({shop,cards}:{shop:ViewProps;cards:OwnedCard[]}) {
  const {state,act}=shop
  return <div className="album-stock">
    <section className="album-slip">
      <StockDesk shop={shop} cards={cards}/>
      <div className="collector-note">
        <span>{state.pickup ? '已预约 · 第 '+state.pickup.day+' 天取卡' : '收藏家预约 · 查看今日求购'}</span>
        <button type="button" onClick={()=>shop.navigate('collectors')}>收卡委托 <ArrowUpRight size={14}/></button>
      </div>
    </section>
    {featureUnlocked(state,'shelfAutomation')&&<section className="album-slip" aria-label="自动理货">
      <h3>自动理货</h3>
      <ShelfAutomation state={state} act={act}/>
    </section>}
  </div>
}

export default function Inventory(p: ViewProps & { initialTab?: InventoryTab }) {
  const [tab,setTab]=useState<Section>(p.initialTab??'cards')
  const [priceUid,setPriceUid]=useState<string>()
  const [limit,setLimit]=useState('10')
  const [panel,setPanel]=useState<'bulk'|OwnedCard>()
  const trigger=useRef<HTMLElement|null>(null)
  const openPanel=(next:NonNullable<typeof panel>)=>{
    trigger.current=document.activeElement as HTMLElement
    setPanel(next)
  }
  const closePanel=()=>{
    setPanel(undefined)
    trigger.current?.focus({preventScroll:true})
  }
  useWindowBack(panel?closePanel:undefined)
  useOnRoomLeave(()=>{setPanel(undefined);setPriceUid(undefined)})
  const priceCard=p.state.cards.find(c=>c.uid===priceUid)
  const listCard=(card:OwnedCard)=>knownFraud(card)?openPanel(card):p.list(card)
  const graded=p.state.cards.filter(c=>displayGrade(c)!==undefined).length
  const counts={cards:p.state.cards.length-graded,graded,cabinet:p.state.listings.filter(l=>l.kind==='card').length,stock:undefined}
  const space=useMemo(()=>({cards:canPlaceInCabinet(p.state,false),graded:canPlaceInCabinet(p.state,true)}),[p.state])
  const navigation=<nav className="storage-labels" aria-label="卡册分类">
    {(Object.keys(labels) as Section[]).map(id=>{
      if(id==='graded'&&!featureUnlocked(p.state,'grading')&&!graded)return null
      return <button type="button" key={id} aria-pressed={tab===id} aria-label={labels[id]}
        onClick={()=>{setPanel(undefined);setTab(id)}}>
        {labels[id]}{counts[id]!==undefined&&<small>{counts[id]}</small>}
      </button>
    })}
  </nav>
  return <>
    <CardAlbum state={p.state} source={p.state.cards} detail={p.detail}
      tabs={[tab==='graded'?'graded':'cards']} navigation={navigation} hideFilters={tab==='cabinet'}
      tools={()=>tab==='cards'&&<button className="button primary" aria-expanded={panel==='bulk'}
        onClick={()=>panel==='bulk'?closePanel():openPanel('bulk')}><Coins size={15}/>一键出售</button>}
      renderBody={(spread,cards,filtered)=><>
        <Activity mode={tab==='cabinet'?'visible':'hidden'}>
          <CabinetStock p={p} add={()=>setTab('cards')}/>
        </Activity>
        <Activity mode={tab==='stock'?'visible':'hidden'}>
          <StockPage shop={p} cards={cards}/>
        </Activity>
        {(tab==='cards'||tab==='graded')&&<div className="album-workspace">
          {spread}
          {panel==='bulk'?<BulkSale state={p.state} act={p.act} cards={cards} filtered={filtered}
            input={limit} setInput={setLimit} close={closePanel}/>:panel&&<section className="album-slip album-risk" aria-label="确认上架已知假卡">
            <h3>确认上架已知假卡？</h3>
            <p>「{displayName(panel.name,panel.language)}」已确认是假卡。售出扣 5 点信誉，被买家识破扣 18 点信誉并立即停售。</p>
            <div className="scene-modal-actions">
              <button autoFocus className="button secondary" onClick={closePanel}>留在卡册</button>
              <button className="button primary" onClick={()=>{if(p.list(panel))closePanel()}}>承担风险上架</button>
            </div>
          </section>}
        </div>}
      </>}
      price={card=><strong title="推荐售价">{money(recommendedCardQuote(card,p.state))}</strong>}
      actions={(card,name)=>{
        const hasSpace=displayGrade(card)===undefined?space.cards:space.graded
        return <>
          <button className="collection-price-trend" aria-label={`查看${name}价格走势`} onClick={()=>setPriceUid(card.uid)}>走势</button>
          <button className="pocket-list" disabled={!hasSpace} title={hasSpace?`上架 ${name}`:'柜位不足'} onClick={()=>listCard(card)}>
            {hasSpace?<>上架<ArrowUpRight size={12}/></>:'柜位不足'}
          </button>
        </>
      }}
      empty={tab=><>
        <h2>{tab==='graded'?'暂无评级卡':'暂无单卡收藏'}</h2>
        <button className="button primary" onClick={()=>p.navigate(tab==='graded'?'grading':'packs')}>{tab==='graded'?'查看评级委托':'前往开包桌'}</button>
      </>}/>
    {priceCard?<CardPriceHistory key={priceCard.uid} card={priceCard} state={p.state} onClose={()=>setPriceUid(undefined)}/>:null}
  </>
}
