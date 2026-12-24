import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { displayAgency, displayGrade, knownFraud } from '../game/authenticity'
import type { GameState, OwnedCard } from '../game/types'
import { featureUnlocked } from '../game/unlocks'
import { cardRarityLabel } from '../game/pull-rates'
import { authenticityLabel } from '../game/owner'
import { cardSeriesKey, DEFAULT_COLLECTION_FILTERS, selectCollection } from '../lib/collection'
import type { CollectionFilters, CollectionSort } from '../lib/collection'
import { displayName, displaySetName } from '../lib/locale'
import { useWindowBack } from '../hooks/useWindow'
import { ConditionCard } from './ConditionCard'
import { BookPager } from './SceneFurniture'
import { GamePage } from './GameNotebook'
import { Check, Package, Search, SlidersHorizontal } from './PixelIcons'
import '../styles/pages/card-desk.css'

type AlbumTab = 'cards' | 'graded'
type AlbumProps = {
  state: GameState
  source: OwnedCard[]
  tabs: readonly [AlbumTab, ...AlbumTab[]]
  initialFilters?: Partial<CollectionFilters>
  presetFilterLabel?: string
  navigation?: ReactNode
  inert?: boolean
  hideFilters?: boolean
  renderBody?: (spread:ReactNode, cards:OwnedCard[], filtered:boolean)=>ReactNode
  detail: (card:OwnedCard)=>void
  actions: (card:OwnedCard, name:string)=>ReactNode
  price: (card:OwnedCard)=>ReactNode
  tools?: (tab:AlbumTab, cards:OwnedCard[], filtered:boolean)=>ReactNode
  empty: (tab:AlbumTab)=>ReactNode
}

function AlbumPocket({card,detail,actions,price}:Pick<AlbumProps,'detail'|'actions'|'price'> & {card:OwnedCard}) {
  const name=displayName(card.name,card.language)
  const grade=displayGrade(card)
  const status=knownFraud(card)?'假卡':card.authenticity?.assessment==='genuine'?'':'未鉴定'
  return <article className="collection-item album-pocket" data-card-uid={card.uid}>
    <div className="pocket-art">
      <button className={`collection-image${grade!==undefined?' graded':''}`} onClick={()=>detail(card)} aria-label={`鉴赏 ${name}`}>
        <ConditionCard card={card}/>
      </button>
      <div className="pocket-actions">{actions(card,name)}</div>
    </div>
    <div className="collection-info">
      <h3 title={name}>{name}</h3>
      <div className="pocket-caption">
        <small>#{card.localId} · {cardRarityLabel(card)}</small>
        {grade!==undefined&&<b>{displayAgency(card)??'CCIC'} {grade}</b>}
        {(status||!!card.restoration?.length)&&<span title={authenticityLabel(card)}>{[status,card.restoration?.length?'修复':''].filter(Boolean).join(' · ')}</span>}
      </div>
      <div className="pocket-price">{price(card)}</div>
    </div>
  </article>
}

// Filtering, pagination and focus belong to this instance. The caller owns all card operations.
export function CardAlbum({state,source,tabs,initialFilters,presetFilterLabel,navigation,inert,hideFilters,renderBody,detail,actions,price,tools,empty}:AlbumProps) {
  const [selectedTab,setTab]=useState<AlbumTab>(tabs[0])
  const [pageByTab,setPageByTab]=useState({cards:1,graded:1})
  const tab=tabs.includes(selectedTab)?selectedTab:tabs[0]
  const page=pageByTab[tab]
  const setPage=(page:number)=>setPageByTab(prev=>({...prev,[tab]:page}))
  const [filters,setFilters]=useState<CollectionFilters>(()=>({...DEFAULT_COLLECTION_FILTERS,...initialFilters}))
  const [filtersOpen,setFiltersOpen]=useState(false)
  const filterButton=useRef<HTMLButtonElement>(null)
  const closeFilters=()=>{
    setFiltersOpen(false)
    filterButton.current?.focus({preventScroll:true})
  }
  useWindowBack(filtersOpen&&!hideFilters?closeFilters:undefined)
  const cards=useMemo(()=>selectCollection(state,{...filters,grading:tab==='graded'?'graded':'ungraded'},false,source),[state,source,filters,tab])
  const size=8,pages=Math.max(1,Math.ceil(cards.length/size)),sheet=Math.min(page,pages),visible=cards.slice((sheet-1)*size,sheet*size)
  const selectedFilterCount=(['language','series','rarity','authenticity','restoration'] as const).filter(k=>filters[k]!=='all').length
  const filterCount=selectedFilterCount+(presetFilterLabel?1:0)
  const series=[...new Map(source.map(c=>[cardSeriesKey(c),{key:cardSeriesKey(c),label:`${c.setId} · ${displaySetName(c.setName)}`}])).values()]
  const rarities=[...new Set(source.map(cardRarityLabel))].sort()
  const fields=([
    {key:'language',label:'卡牌语言',options:[['all','全部语言'],['ja','日文'],...(source.some(c=>c.language==='zh-tw')?[['zh-tw','繁体中文（旧收藏）']]:[])]},
    {key:'series',label:'所属系列',options:[['all','全部系列'],...series.map(s=>[s.key,s.label])]},
    {key:'rarity',label:'稀有度',options:[['all','全部稀有度'],...rarities.map(r=>[r,r])]},
    {key:'authenticity',label:'真伪状态',options:[['all','全部真伪状态'],['genuine','已确认真卡'],['counterfeit','已识别假卡'],['unverified','尚未鉴定'],['uncertain','鉴定存疑']]},
    {key:'restoration',label:'修复状态',options:[['all','全部修复状态'],['untouched','未修复'],['restored','有修复记录']]},
  ] as const).filter(f=>f.key!=='restoration'||featureUnlocked(state,'restoration')||source.some(c=>c.restoration?.length))
  const reset=()=>{setFilters({...DEFAULT_COLLECTION_FILTERS,...initialFilters});setPage(1)}
  const handleKeys=(event:KeyboardEvent<HTMLDivElement>)=>{
    if(event.defaultPrevented||event.nativeEvent.isComposing||!event.currentTarget.contains(event.target as Node))return
    if((event.key==='PageDown'||event.key==='PageUp')&&pages>1&&!(event.target instanceof HTMLSelectElement||event.target instanceof HTMLInputElement)){
      if(!event.currentTarget.querySelector('.open-album'))return
      event.preventDefault()
      const next=Math.min(pages,Math.max(1,sheet+(event.key==='PageDown'?1:-1)))
      if(next===sheet)return
      const album=event.currentTarget
      setPage(next)
      requestAnimationFrame(()=>album.querySelector<HTMLButtonElement>('.collection-image')?.focus({preventScroll:true}))
    }
  }
  const filtered=!!(filters.query.trim()||selectedFilterCount)
  const spread=(
    <section className="open-album" aria-label="双页收藏册">
      <div className="album-spine" aria-hidden="true"><i/><i/><i/></div>
      <div className="collection-grid album-pockets" key={tab+sheet}>
        {visible.map(card=><AlbumPocket key={card.uid} card={card} detail={detail} actions={actions} price={price}/>)}
        {Array.from({length:size-visible.length},(_,i)=><div className="album-pocket empty-pocket" aria-hidden="true" key={`empty-${i}`}><span>✦</span></div>)}
      </div>
      {!cards.length&&<div className="album-empty"><Package size={40}/>
        {filters.query||filterCount?<><h2>没有符合条件的卡牌</h2><button className="button secondary" onClick={reset}>清除筛选条件</button></>:empty(tab)}
      </div>}
      <BookPager page={sheet} pages={pages} onChange={setPage} label="收藏册翻页"/>
    </section>
  )
  return <div className="collection-room page-enter" inert={inert} onKeyDown={handleKeys}>
    <header className="room-tools album-toolbar">
      {navigation??<nav className="storage-labels" aria-label="卡册分类">{([{id:'cards',name:'单卡收藏'},{id:'graded',name:'评级收藏'}] as const).filter(t=>tabs.includes(t.id)).map(t=><button key={t.id} aria-pressed={tab===t.id} onClick={()=>{setTab(t.id);setPage(1)}}>{t.name}<small>{source.filter(c=>t.id==='graded'?displayGrade(c)!==undefined:displayGrade(c)===undefined).length}</small></button>)}</nav>}
      {!hideFilters&&<>
        {presetFilterLabel&&<span className="collector-filter-preset" title="按委托目标自动筛选">{presetFilterLabel}</span>}
        <label className="search-field"><Search size={15}/><input type="search" aria-label="搜寻库存" placeholder="卡名、编号…" value={filters.query} onChange={e=>{setFilters(f=>({...f,query:e.target.value}));setPage(1)}}/></label>
        <button className="button secondary" ref={filterButton} aria-expanded={filtersOpen} onClick={()=>setFiltersOpen(!filtersOpen)}><SlidersHorizontal size={14}/>筛选{filterCount?` · ${filterCount}`:''}</button>
        <select aria-label="收藏排序" value={filters.sort} onChange={e=>{setFilters(f=>({...f,sort:e.target.value as CollectionSort}));setPage(1)}}><option value="newest">最新入库</option><option value="oldest">最早入库</option><option value="price-desc">价格从高到低</option><option value="price-asc">价格从低到高</option><option value="condition-desc">品相从高到低</option><option value="condition-asc">品相从低到高</option><option value="name">名称排序</option></select>
      </>}
      {tools?.(tab,cards,filtered)}
    </header>
    {!hideFilters&&filtersOpen&&<section className="album-index" aria-label="整理收藏册">
      {presetFilterLabel&&<p className="collector-filter-lock"><strong>委托条件</strong>{presetFilterLabel.replace(/^委托：/,'')}<small>已自动筛选，重置时保留</small></p>}
      {fields.map(field=><label key={field.key}>{field.label}
        <select aria-label={field.label} value={filters[field.key]} onChange={e=>{setFilters(f=>({...f,[field.key]:e.target.value}));setPage(1)}}>
          {field.options.map(([value,label])=><option key={value} value={value}>{label}</option>)}
        </select>
      </label>)}
      <div><output>{cards.length} 张</output><button className="text-button" onClick={reset}>重置</button><button className="button primary" onClick={closeFilters}>完成</button></div>
    </section>}
    {renderBody?renderBody(spread,cards,filtered):spread}
  </div>
}

type PickerProps = Pick<AlbumProps,'state'|'source'|'detail'|'price'|'initialFilters'|'presetFilterLabel'> & {
  title: string
  emptyMessage: string
  actionLabel: string
  selected?: ReadonlySet<string>
  onPick: (card:OwnedCard)=>void
  onDone: ()=>void
  summary?: ReactNode
}

export function CardPicker({title,state,source,detail,price,emptyMessage,actionLabel,selected,onPick,onDone,summary,initialFilters,presetFilterLabel}:PickerProps) {
  const graded=source.some(c=>displayGrade(c)!==undefined)
  const singles=source.some(c=>displayGrade(c)===undefined)
  return <GamePage scene="inventory" title={title} state={state} back={onDone}>
    <CardAlbum state={state} source={source} detail={detail} price={price} initialFilters={initialFilters} presetFilterLabel={presetFilterLabel}
      tabs={graded?(singles?['cards','graded']:['graded']):['cards']}
      empty={()=><h2>{emptyMessage}</h2>}
      tools={()=><>
        <output aria-live="polite">{selected&&<>已选 {selected.size} 张</>}{summary}</output>
        {selected&&<button className="button primary" onClick={onDone}>完成选卡</button>}
      </>}
      actions={(card,name)=>{
        const picked=selected?.has(card.uid)
        return <button className="pocket-pick" aria-pressed={picked} title={(picked?'撤回':actionLabel)+' '+name}
          onClick={()=>onPick(card)}>{picked&&<Check size={12}/>}{picked?'已'+actionLabel:actionLabel}</button>
      }}/>
  </GamePage>
}
