import { memo, useEffect, useMemo, useState, type MouseEvent } from 'react'
import type { Listing, OwnedCard } from '../game/types'
import { cabinetPages, rotateCabinetItem, sortCabinet, type CabinetPosition, type CabinetSort } from '../game/cabinet-layout'
import { CounterGrid } from './CounterGrid'
import { CabinetMenu, type CabinetMenuTarget } from './CabinetMenu'
import type { CabinetSize } from '../lib/counter-grid'

export const ShopDisplay = memo(function ShopDisplay({ listings, cabinet, saved, arrange, blocked, detail, openInventory }: {
  listings: Listing[]; cabinet: CabinetSize; saved?: CabinetPosition[]; arrange: (positions: CabinetPosition[]) => boolean
  blocked: boolean; detail: (card: OwnedCard) => void; openInventory: (tab: 'cards' | 'cabinet') => void
}) {
  const pages = useMemo(() => cabinetPages(listings, cabinet, saved), [listings, cabinet, saved])
  const [page, setPage] = useState(0)
  const current = Math.min(page, pages.length - 1)
  const [menu, setMenu] = useState<CabinetMenuTarget>()
  const [noSpace, setNoSpace] = useState(false)
  useEffect(() => {
    if (blocked) setMenu(undefined)
  }, [blocked])
  useEffect(() => {
    if (!noSpace) return
    const timer = setTimeout(() => setNoSpace(false), 2200)
    return () => clearTimeout(timer)
  }, [noSpace])

  function openMenu(event: MouseEvent) {
    event.preventDefault()
    if (blocked || !pages[current].length) return
    const item = (event.target as Element).closest<HTMLElement>('[data-listing-id]')
    setMenu({ x: event.clientX, y: event.clientY, item })
  }
  function rotate(id: string) {
    const positions = rotateCabinetItem(pages, cabinet, id)
    setNoSpace(!positions)
    if (positions) arrange(positions)
  }
  function sort(order: CabinetSort) {
    setNoSpace(false)
    if (arrange(sortCabinet(listings, cabinet, order))) setPage(0)
  }

  return <section className="back-display sale-cabinet" aria-label="店内在售陈列柜">
    <header><strong>出售柜</strong>
      {!!pages[current].length && <span className="cabinet-hint" role="status">
        {noSpace ? '本页没有足够的空间旋转' : <>拖动时按 <kbd>R</kbd> 旋转　·　右键排序</>}
      </span>}
    </header>
    <CounterGrid listings={listings} cabinet={cabinet} pages={pages} current={current} arrange={arrange}
      blocked={blocked} detail={detail} openInventory={openInventory} openMenu={openMenu} rotate={rotate}/>
    {pages.length > 1 && <nav className="counter-grid-pages" aria-label="出售柜翻页">
      <button aria-label="上一页出售卡牌" disabled={blocked || current === 0} onClick={() => setPage(current - 1)}>◀</button>
      <span>{current + 1} / {pages.length}</span>
      <button aria-label="下一页出售卡牌" disabled={blocked || current === pages.length - 1} onClick={() => setPage(current + 1)}>▶</button>
    </nav>}
    {menu && !blocked && <CabinetMenu target={menu} sort={sort} rotate={rotate} close={() => setMenu(undefined)}/>}
    <i className="cabinet-handle handle-left" aria-hidden="true"/><i className="cabinet-handle handle-right" aria-hidden="true"/>
  </section>
})
