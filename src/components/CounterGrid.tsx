import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ConditionCard } from './ConditionCard'
import { ProductArt } from './ProductArt'
import { paginateCounterGrid, type CabinetSize } from '../lib/counter-grid'
import { cabinetItems, isSalePaused } from '../game/sale-cabinet'
import { displayName } from '../lib/locale'
import { money } from '../game/catalog'
import type { Listing, OwnedCard } from '../game/types'

/** The owner's live sale stock, separate from the current visitor's settlement tray. */
export function CounterGrid({ listings, cabinet, blocked, detail, shelves }: {
  listings: Listing[]; cabinet: CabinetSize; blocked: boolean; detail: (card: OwnedCard) => void; shelves: () => void
}) {
  const stocked = listings.filter(l => l.quantity > 0)
  const container=useRef<HTMLDivElement>(null)
  const [size,setSize]=useState({width:1100,height:160}),[page,setPage]=useState(0)
  useEffect(()=>{
    const node=container.current!
    const observer=new ResizeObserver(([entry])=>{const {width,height}=entry.contentRect;setSize(old=>old.width===width&&old.height===height?old:{width,height})})
    observer.observe(node);return()=>observer.disconnect()
  },[])
  const {columns,rows}=cabinet
  const cell=Math.max(1,Math.min(size.width/columns,size.height/rows))
  const pages = useMemo(() => paginateCounterGrid(cabinetItems(listings),columns,rows), [listings,columns,rows])
  const current=Math.min(page,pages.length-1),layout=pages[current],byId=new Map(stocked.map(l=>[l.id,l]))
  return <><div className="counter-grid-scroll" ref={container}>
    <div className="counter-storage-grid" role="group" aria-label="店主摆放出售的卡牌与卡包" style={{ '--counter-cell':`${cell}px`,'--grid-columns': layout.columns, '--grid-rows':rows } as CSSProperties}>
      {layout.placements.map(position => {
        const listing=byId.get(position.id)!,name = displayName(listing.name, listing.card?.language)
        const paused=isSalePaused(listing)
        return <button key={listing.id} className={`counter-grid-item display-merchandise${(listing.card?.fakeSlab||listing.card?.grade) ? ' is-slab' : ''}`}
          data-paused={paused}
          data-listing-id={listing.id} data-grid-width={position.width} data-grid-height={position.height}
          style={{ gridColumn: `${position.column + 1} / span ${position.width}`, gridRow: `${position.row + 1} / span ${position.height}` }}
          aria-label={paused?`假卡停售 ${name}，打开理货`:`在售 ${name}，${money(listing.price)}，${listing.quantity} 件`}
          title={paused?`${name} · 假卡停售，点击理货`:`${name} · ${money(listing.price)} · ${position.width}×${position.height} 格`}
          disabled={blocked} onClick={() => listing.card&&!paused ? detail(listing.card) : shelves()}>
          <span className="counter-grid-card-surface">{listing.card ? <ConditionCard card={listing.card}/> : <ProductArt kind="pack" productId={listing.productId} image={listing.image}/>}</span>
          <span className="display-price">{paused?'停售':money(listing.price)}{listing.quantity > 1 ? <small>×{listing.quantity}</small> : null}</span>
        </button>
      })}
      {!stocked.length ? <button className="display-empty" disabled={blocked} onClick={shelves}>＋ 补货</button> : null}
    </div>
  </div>{pages.length>1?<nav className="counter-grid-pages" aria-label="出售柜翻页"><button aria-label="上一页出售卡牌" disabled={blocked||current===0} onClick={()=>setPage(current-1)}>◀</button><span>{current+1} / {pages.length}</span><button aria-label="下一页出售卡牌" disabled={blocked||current===pages.length-1} onClick={()=>setPage(current+1)}>▶</button></nav>:null}</>
}
