import { memo } from 'react'
import type { Listing, OwnedCard } from '../game/types'
import { CounterGrid } from './CounterGrid'
import type { CabinetSize } from '../lib/counter-grid'

export const ShopDisplay = memo(function ShopDisplay({ listings, cabinet, blocked, detail, shelves }: {
  listings: Listing[]; cabinet: CabinetSize; blocked: boolean; detail: (card: OwnedCard) => void; shelves: () => void
}) {
  return <section className="back-display sale-cabinet" aria-label="店内在售陈列柜">
    <header><strong>出售柜</strong><button disabled={blocked} onClick={shelves}>理货 ↗</button></header>
    <CounterGrid listings={listings} cabinet={cabinet} blocked={blocked} detail={detail} shelves={shelves}/>
    <i className="cabinet-handle handle-left" aria-hidden="true"/><i className="cabinet-handle handle-right" aria-hidden="true"/>
  </section>
})
