import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { ConditionCard } from './ConditionCard'
import { ProductArt } from './ProductArt'
import type { CabinetSize } from '../lib/counter-grid'
import { isSalePaused } from '../game/sale-cabinet'
import type { CabinetPlacement, CabinetPosition } from '../game/cabinet-layout'
import { useCabinetDrag } from '../hooks/useCabinetDrag'
import { displayName } from '../lib/locale'
import { money } from '../game/catalog'
import type { Listing, OwnedCard } from '../game/types'
import type { CabinetMenuTarget } from './CabinetMenu'

function gridArea(position: CabinetPlacement) {
  return {
    gridColumn: `${position.column + 1} / span ${position.width}`,
    gridRow: `${position.row + 1} / span ${position.height}`,
  }
}

/** The owner's live sale stock, separate from the current visitor's settlement tray. */
export function CounterGrid({ listings, cabinet, pages, current, arrange, blocked, detail, openInventory, openMenu, rotate }: {
  listings: Listing[]; cabinet: CabinetSize; pages: CabinetPlacement[][]; current: number
  arrange: (positions: CabinetPosition[]) => void; blocked: boolean; detail: (card: OwnedCard) => void
  openInventory: (tab: 'cards' | 'cabinet') => void; openMenu: (target: CabinetMenuTarget) => void; rotate: (id: string) => void
}) {
  const container = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 1100, height: 160 })
  const [arranging, setArranging] = useState(false)
  const [selected, setSelected] = useState<string>()
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setSize(old => old.width === width && old.height === height ? old : { width, height })
    })
    observer.observe(container.current!)
    return () => observer.disconnect()
  }, [])
  const { columns, rows } = cabinet
  const cell = Math.max(1, Math.min(size.width / columns, size.height / rows))
  const byId = new Map(listings.map(l => [l.id, l]))
  const drag = useCabinetDrag(cabinet, pages, blocked, arrange)
  const preview = drag.preview
  const layout = pages[current]
  const origin = preview && layout.find(p => p.id === preview.id)
  useEffect(() => {
    if (blocked) setArranging(false)
    if (selected && !layout.some(item => item.id === selected)) setSelected(undefined)
  }, [blocked, current, layout, selected])
  const selectedElement = () => selected ? container.current?.querySelector<HTMLElement>(`[data-listing-id="${CSS.escape(selected)}"]`) ?? null : null
  const openAtCenter = () => {
    const item = selectedElement()
    openMenu({ x: Math.max(6, window.innerWidth - 190), y: 54, item })
  }
  return <>{layout.length > 0 && <div className="cabinet-touch-tools">
    {!arranging ? <button type="button" className="cabinet-touch-toggle" disabled={blocked} onClick={() => setArranging(true)}>整理出售柜</button> : <>
      <span>{selected ? '已选一件，可排序或旋转' : '点选一件商品'}</span>
      <button type="button" disabled={blocked || !selected} onClick={() => selected && rotate(selected)}>旋转 90°</button>
      <button type="button" disabled={blocked} onClick={openAtCenter}>排序</button>
      <button type="button" disabled={blocked} onClick={() => { setSelected(undefined); setArranging(false) }}>完成</button>
    </>}
  </div>}
  <div className="counter-grid-scroll" ref={container}
    onContextMenu={event => {
      event.preventDefault()
      drag.cancel()
      openMenu({ x: event.clientX, y: event.clientY, item: (event.target as Element).closest<HTMLElement>('[data-listing-id]') })
    }}>
    <div className="counter-storage-grid" ref={drag.grid} role="group" aria-label="店主摆放出售的卡牌与卡包"
      style={{ '--counter-cell': `${cell}px`, '--grid-columns': columns, '--grid-rows': rows } as CSSProperties}>
      {origin && <span className="cabinet-origin" aria-hidden="true" style={gridArea(origin)}/>}
      {layout.map(item => {
        const listing = byId.get(item.id)!
        const name = displayName(listing.name, listing.card?.language)
        const paused = isSalePaused(listing)
        const moving = preview?.id === item.id
        const position = moving ? preview : item
        return <button key={item.id} className={`counter-grid-item display-merchandise${listing.card?.fakeSlab || listing.card?.grade ? ' is-slab' : ''}`}
          data-paused={paused} data-rotated={position.rotated} data-drop={moving ? (preview.positions ? 'valid' : 'invalid') : undefined}
          data-listing-id={item.id} data-grid-width={position.width} data-grid-height={position.height}
          data-selected={arranging && selected === item.id}
          style={gridArea(position)} aria-keyshortcuts="R Shift+F10"
          aria-label={paused ? `假卡停售 ${name}，管理出售柜` : `在售 ${name}，${money(listing.price)}，${listing.quantity} 件`}
          title={moving ? undefined : paused ? `${name} · 假卡停售，点击管理` : `${name} · ${money(listing.price)} · ${position.width}×${position.height} 格`}
          disabled={blocked} onPointerDown={event => drag.start(event, item)} onPointerMove={drag.move}
          onPointerUp={drag.finish} onLostPointerCapture={drag.cancel} onPointerCancel={drag.cancel}
          onKeyDown={event => {
            if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.repeat && event.key.toLowerCase() === 'r') {
              event.preventDefault()
              rotate(item.id)
            }
          }}
          onClick={event => {
            if (event.detail && drag.moved.current) return
            if (arranging) { setSelected(item.id); return }
            if (listing.card && !paused) detail(listing.card)
            else openInventory('cabinet')
          }}>
          <span className="counter-grid-card-surface">{listing.card ? <ConditionCard card={listing.card}/> : <ProductArt kind="pack" productId={listing.productId} image={listing.image}/>}</span>
          {paused && <span className="cabinet-paused">停售</span>}
          {listing.quantity > 1 && <span className="cabinet-quantity">×{listing.quantity}</span>}
        </button>
      })}
      {!layout.length && <button className="display-empty" disabled={blocked} onClick={()=>openInventory('cards')}>＋ 补货</button>}
    </div>
  </div>
  </>
}
