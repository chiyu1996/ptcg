import { knownFraud, displayGrade } from '../game/authenticity'
import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { bulkQuote, bulkRules } from '../game/bulk-sale'
import { newId } from '../lib/crypto-random'
import type { OwnedCard } from '../game/types'
import { Coins, ArrowUpRight, Package, Search, SlidersHorizontal } from '../components/PixelIcons'
import { money } from '../game/catalog'
import { ConditionCard } from '../components/ConditionCard'

import { Modal } from '../components/Modal'
import { useWindowBack } from '../hooks/useWindow'
import { BookPager } from '../components/SceneFurniture'
import { CardPriceHistory } from '../components/CardPriceHistory'
import { cardSeriesKey, DEFAULT_COLLECTION_FILTERS, selectCollection } from '../lib/collection'
import type { CollectionFilters, CollectionSort } from '../lib/collection'
import { cardRarityLabel } from '../game/pull-rates'
import { recommendedCardQuote } from '../game/counter-pricing'
import { canPlaceInCabinet } from '../game/sale-cabinet'
import { authenticityLabel } from '../game/owner'
import { displayName, displaySetName } from '../lib/locale'
import type { ViewProps } from '../ui-types'
import '../styles/pages/card-desk.css'
import { featureUnlocked } from '../game/unlocks'
import { StockDesk } from '../components/CardDecisions'

function BulkSale({state,act,cards,filtered,close}:Pick<ViewProps,'state'|'act'> & {cards:OwnedCard[];filtered:boolean;close:()=>void}){
  const [input,setInput]=useState('10')
  const [includeUnchecked,setIncludeUnchecked]=useState(false)
  const [keepOne,setKeepOne]=useState(false)
  const limit=Number(input)
  const {rows,total,marketTotal,available,budget,experience,deferred,kept}=useMemo(
    ()=>bulkQuote(state,limit,cards,includeUnchecked,keepOne),[state,limit,cards,includeUnchecked,keepOne])
  const sell=()=>{
    if(rows.length&&act({type:'SELL_LOW_CARDS',id:newId(),limit,total,includeUnchecked,uids:rows.map(r=>r.card.uid)},''))close()
  }
  return <Modal title="一键出售" onClose={close}>
    <section className="bulk-sale">
      <label>{filtered?'筛选结果':'全册单卡'} · 参考价低于 ¥
        <input type="number" min="1" max="1000000" step="1" aria-label="出售价格上限" value={input} onChange={e=>setInput(e.target.value)}/>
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
  </Modal>
}

export default function Inventory(p: ViewProps & { compact?: boolean }) {
  const [selling,setSelling]=useState(false)
  const [stocking,setStocking]=useState(false)
  const [riskCard,setRiskCard]=useState<OwnedCard>()
  const listCard=(card:OwnedCard)=>knownFraud(card)?setRiskCard(card):p.list(card)
  const [selectedTab,setTab]=useState<'cards'|'graded'>('cards'),[page,setPage]=useState(1)
  const showGraded=featureUnlocked(p.state,'grading')||p.state.cards.some(c=>displayGrade(c)!==undefined)
  const tab=showGraded?selectedTab:'cards'
  const [filters,setFilters]=useState<CollectionFilters>(DEFAULT_COLLECTION_FILTERS)
  const [filtersOpen,setFiltersOpen]=useState(false),[priceUid,setPriceUid]=useState<string>()
  const filterButton=useRef<HTMLButtonElement>(null)
  const closeFilters=()=>{
    setFiltersOpen(false)
    filterButton.current?.focus({preventScroll:true})
  }
  useWindowBack(filtersOpen?closeFilters:undefined)
  const hasSpace=canPlaceInCabinet(p.state,tab==='graded')
  const cards=useMemo(()=>selectCollection(p.state,{...filters,grading:tab==='graded'?'graded':'ungraded'}),[p.state,filters,tab])
  const size=p.compact?4:8,pages=Math.max(1,Math.ceil(cards.length/size)),sheet=Math.min(page,pages),visible=cards.slice((sheet-1)*size,sheet*size)
  const filterCount=(['language','series','rarity','authenticity','restoration'] as const).filter(k=>filters[k]!=='all').length
  const series=[...new Map(p.state.cards.map(c=>[cardSeriesKey(c),{key:cardSeriesKey(c),label:`${c.setId} · ${displaySetName(c.setName)}`}])).values()]
  const rarities=[...new Set(p.state.cards.map(cardRarityLabel))].sort()
  const fields=([
    {key:'language',label:'卡牌语言',options:[['all','全部语言'],['ja','日文'],...(p.state.cards.some(c=>c.language==='zh-tw')?[['zh-tw','繁体中文（旧收藏）']]:[])]},
    {key:'series',label:'所属系列',options:[['all','全部系列'],...series.map(s=>[s.key,s.label])]},
    {key:'rarity',label:'稀有度',options:[['all','全部稀有度'],...rarities.map(r=>[r,r])]},
    {key:'authenticity',label:'真伪状态',options:[['all','全部真伪状态'],['genuine','已确认真卡'],['counterfeit','已识别假卡'],['unverified','尚未鉴定'],['uncertain','鉴定存疑']]},
    {key:'restoration',label:'修复状态',options:[['all','全部修复状态'],['untouched','未修复'],['restored','有修复记录']]},
  ] as const).filter(f=>f.key!=='restoration'||featureUnlocked(p.state,'restoration')||p.state.cards.some(c=>c.restoration?.length))
  const reset=()=>{setFilters({...DEFAULT_COLLECTION_FILTERS});setPage(1)}
  const priceCard=p.state.cards.find(c=>c.uid===priceUid)
  const handleKeys=(event:KeyboardEvent<HTMLDivElement>)=>{
    if(event.defaultPrevented||event.nativeEvent.isComposing||!event.currentTarget.contains(event.target as Node))return
    if((event.key==='PageDown'||event.key==='PageUp')&&pages>1&&!(event.target instanceof HTMLSelectElement||event.target instanceof HTMLInputElement)){
      event.preventDefault()
      const next=Math.min(pages,Math.max(1,sheet+(event.key==='PageDown'?1:-1)))
      if(next===sheet)return
      const album=event.currentTarget
      setPage(next)
      requestAnimationFrame(()=>album.querySelector<HTMLButtonElement>('.collection-image')?.focus({preventScroll:true}))
    }
  }
  return <div className={`collection-room page-enter${p.compact?' compact-album':''}`} onKeyDown={handleKeys}>
    <header className="room-tools album-toolbar">
      <nav className="storage-labels" aria-label="卡册分类">{([{id:'cards',name:'单卡收藏'},{id:'graded',name:'评级收藏'}] as const).filter(t=>t.id==='cards'||showGraded).map(t=><button key={t.id} aria-pressed={tab===t.id} onClick={()=>{setTab(t.id);setPage(1)}}>{t.name}<small>{p.state.cards.filter(c=>t.id==='graded'?displayGrade(c)!==undefined:displayGrade(c)===undefined).length}</small></button>)}</nav>
      <label className="search-field"><Search size={15}/><input type="search" aria-label="搜寻库存" placeholder="卡名、编号…" value={filters.query} onChange={e=>{setFilters(f=>({...f,query:e.target.value}));setPage(1)}}/></label>
      <button className="button secondary" ref={filterButton} aria-expanded={filtersOpen} onClick={()=>setFiltersOpen(!filtersOpen)}><SlidersHorizontal size={14}/>筛选{filterCount?` · ${filterCount}`:''}</button>
      <select aria-label="收藏排序" value={filters.sort} onChange={e=>{setFilters(f=>({...f,sort:e.target.value as CollectionSort}));setPage(1)}}><option value="newest">最新入库</option><option value="oldest">最早入库</option><option value="price-desc">价格从高到低</option><option value="price-asc">价格从低到高</option><option value="condition-desc">品相从高到低</option><option value="condition-asc">品相从低到高</option><option value="name">名称排序</option></select>
      {tab==='cards'&&<button className="button primary" onClick={()=>setSelling(true)}><Coins size={15}/>一键出售</button>}
      {tab==='cards'&&<button className="button secondary" onClick={()=>setStocking(true)}>{p.state.pickup?'已预约 · 理货':'理货与预约'}</button>}
    </header>
    {filtersOpen&&<section className="album-index" aria-label="整理收藏册">
      {fields.map(field=><label key={field.key}>{field.label}
        <select aria-label={field.label} value={filters[field.key]} onChange={e=>{setFilters(f=>({...f,[field.key]:e.target.value}));setPage(1)}}>
          {field.options.map(([value,label])=><option key={value} value={value}>{label}</option>)}
        </select>
      </label>)}
      <div><output>{cards.length} 张</output><button className="text-button" onClick={reset}>重置</button><button className="button primary" onClick={closeFilters}>完成</button></div>
    </section>}
    {selling&&<BulkSale state={p.state} act={p.act} cards={cards} filtered={!!(filters.query.trim()||filterCount)} close={()=>setSelling(false)}/>}
    {stocking&&<StockDesk shop={p} cards={cards} close={()=>setStocking(false)}/>}
    {riskCard&&<Modal title="确认上架已知假卡？" onClose={()=>setRiskCard(undefined)}>
      <p>「{displayName(riskCard.name,riskCard.language)}」已确认是假卡。售出扣 5 点信誉，被买家识破扣 18 点信誉并立即停售。</p>
      <div className="scene-modal-actions">
        <button className="button secondary" onClick={()=>setRiskCard(undefined)}>留在卡册</button>
        <button className="button primary" onClick={()=>{p.list(riskCard);setRiskCard(undefined)}}>承担风险上架</button>
      </div>
    </Modal>}
    <section className="open-album" aria-label="双页收藏册">
      <div className="album-spine" aria-hidden="true"><i/><i/><i/></div>
      <div className="collection-grid album-pockets" key={tab+sheet}>{visible.map(c=><article className="collection-item album-pocket" key={c.uid} data-card-uid={c.uid}>
        <button className={`collection-image ${displayGrade(c)?'graded':''}`} onClick={()=>p.detail(c)} aria-label={`鉴赏 ${displayName(c.name,c.language)}`}><ConditionCard card={c}/></button>
        <div className="collection-info">
          <h3 title={displayName(c.name,c.language)}>{displayName(c.name,c.language)}</h3>
          <div className="pocket-caption"><small>#{c.localId} · {cardRarityLabel(c)}</small><span title={authenticityLabel(c)}>{knownFraud(c)?'假卡':c.authenticity?.assessment==='genuine'?'':'未鉴定'}{c.restoration?.length?' · 修复':''}</span></div>
          <div className="pocket-price">
            <strong title="推荐售价">{money(recommendedCardQuote(c,p.state))}</strong>
            <button className="text-button collection-price-trend" aria-label={`查看${displayName(c.name,c.language)}价格走势`} onClick={()=>setPriceUid(c.uid)}>走势</button>
            <button className="text-button pocket-list" disabled={!hasSpace} onClick={()=>listCard(c)}>{hasSpace?<>上架<ArrowUpRight size={12}/></>:'柜位不足'}</button>
          </div>
        </div>
      </article>)}{Array.from({length:size-visible.length},(_,i)=><div className="album-pocket empty-pocket" aria-hidden="true" key={`empty-${i}`}><span>✦</span></div>)}</div>{!cards.length?<div className="album-empty"><Package size={40}/><h2>{filters.query||filterCount?'没有符合条件的卡牌':tab==='graded'?'暂无评级卡':'暂无单卡收藏'}</h2>{filters.query||filterCount?<button className="button secondary" onClick={reset}>清除筛选条件</button>:<button className="button primary" onClick={()=>p.navigate(tab==='graded'?'grading':'packs')}>{tab==='graded'?'查看评级委托':'前往开包桌'}</button>}</div>:null}
      <BookPager page={sheet} pages={pages} onChange={setPage} label="收藏册翻页"/>
    </section>
    {priceCard?<CardPriceHistory key={priceCard.uid} card={priceCard} state={p.state} onClose={()=>setPriceUid(undefined)}/>:null}
  </div>
}
