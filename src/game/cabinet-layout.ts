import { counterFootprint, paginateCounterGrid, type CabinetSize, type CounterGridItem } from '../lib/counter-grid'
import { displayName } from '../lib/locale'
import { displayGrade } from './authenticity'
import { cabinetItems } from './sale-cabinet'
import type { Listing } from './types'

export interface CabinetPosition { id: string; page: number; column: number; row: number; rotated: boolean }
export interface CabinetPlacement extends CabinetPosition { width: number; height: number }
export type CabinetSort = 'compact' | 'price-desc' | 'price-asc' | 'grade' | 'name' | 'type'

const byLocation = (a: CabinetPosition, b: CabinetPosition) => a.row - b.row || a.column - b.column
const positionOnly = ({ id, page, column, row, rotated }: CabinetPlacement): CabinetPosition =>
  ({ id, page, column, row, rotated })

export function cabinetPositions(pages: CabinetPlacement[][]) {
  return pages.flat().map(positionOnly)
}

function place(item: CounterGridItem, position: CabinetPosition): CabinetPlacement {
  const { width, height } = counterFootprint(item.graded)
  return { ...position, ...(position.rotated ? { width: height, height: width } : { width, height }) }
}

function fits(page: CabinetPlacement[], size: CabinetSize, p: CabinetPlacement) {
  return Number.isInteger(p.column) && Number.isInteger(p.row) && p.column >= 0 && p.row >= 0
    && p.column + p.width <= size.columns && p.row + p.height <= size.rows
    && page.every(q => p.id === q.id || p.column + p.width <= q.column || q.column + q.width <= p.column
      || p.row + p.height <= q.row || q.row + q.height <= p.row)
}

function defaultPages(items: CounterGridItem[], size: CabinetSize) {
  return paginateCounterGrid(items, size.columns, size.rows).map(({ placements }, page) =>
    placements.map(p => ({ ...p, page, rotated: false })))
}

/** Recompute each footprint from live stock. Never trust saved dimensions or card metadata. */
function restore(items: CounterGridItem[], size: CabinetSize, saved: CabinetPosition[]) {
  const remaining = new Map(items.map(item => [item.id, item]))
  const pages: CabinetPlacement[][] = [[]]
  for (const position of saved) {
    const item = remaining.get(position?.id)
    if (!item || typeof position.rotated !== 'boolean' || !Number.isInteger(position.page)
      || position.page < 0 || position.page >= items.length || Object.keys(position).length !== 5) continue
    const p = place(item, position)
    const page = pages[p.page] ?? []
    if (!fits(page, size, p)) continue
    page.push(p)
    pages[p.page] = page
    remaining.delete(p.id)
  }
  return { pages, remaining }
}

export function isCabinetLayout(listings: Listing[], size: CabinetSize, positions: unknown): positions is CabinetPosition[] {
  const items = cabinetItems(listings)
  if (!Array.isArray(positions) || positions.length !== items.length) return false
  const { pages, remaining } = restore(items, size, positions)
  if (remaining.size || pages.flat().length !== positions.length) return false
  return pages.length === 1 || (pages.filter(page => page.length).length === pages.length
    && pages.length <= defaultPages(items, size).length)
}

function firstFree(item: CounterGridItem, size: CabinetSize, page: CabinetPlacement[], index: number,
  orientations: boolean[], start = 0) {
  const options = orientations.map(rotated => place(item, { id: item.id, page: index, column: 0, row: 0, rotated }))
  for (let cell = start; cell < size.columns * size.rows; cell++) {
    for (const p of options) {
      p.column = cell % size.columns
      p.row = Math.floor(cell / size.columns)
      if (fits(page, size, p)) return p
    }
  }
}

export function cabinetPages(listings: Listing[], size: CabinetSize, saved?: CabinetPosition[]): CabinetPlacement[][] {
  const items = cabinetItems(listings)
  if (!Array.isArray(saved) || !saved.length || !items.length) return defaultPages(items, size)
  const { pages, remaining } = restore(items, size, saved)
  const active = pages.filter(page => page.length)
  active.forEach((page, index) => page.forEach(p => { p.page = index }))
  // Keep manual positions when stock changes. Repack only if the gaps would create an extra page.
  for (const item of remaining.values()) {
    let p: CabinetPlacement | undefined
    for (let i = 0; i < active.length && !p; i++) {
      p = firstFree(item, size, active[i], i, [false]) ?? firstFree(item, size, active[i], i, [true])
    }
    if (!p) return defaultPages(items, size)
    active[p.page].push(p)
  }
  if (active.length > 1) {
    const fallback = defaultPages(items, size)
    if (active.length > fallback.length) return fallback
  }
  return active.map(page => page.sort(byLocation))
}

export function moveCabinetItem(pages: CabinetPlacement[][], size: CabinetSize, target: CabinetPosition) {
  if (!Number.isInteger(target.page) || typeof target.rotated !== 'boolean') return null
  const page = pages[target.page]
  const current = page?.find(p => p.id === target.id)
  if (!current) return null
  const { width, height } = current
  const moved = { ...target, ...(target.rotated === current.rotated ? { width, height } : { width: height, height: width }) }
  if (!fits(page, size, moved)) return null
  return pages.flat().map(p => positionOnly(p.id === target.id ? moved : p))
}

/** Menu rotation keeps the anchor if possible, then looks for the nearest open spot on that page. */
export function rotateCabinetItem(pages: CabinetPlacement[][], size: CabinetSize, id: string) {
  const current = pages.flat().find(p => p.id === id)
  if (!current) return null
  const candidate = { ...current, rotated: !current.rotated, width: current.height, height: current.width }
  if (fits(pages[current.page], size, candidate)) return moveCabinetItem(pages, size, candidate)
  let best: CabinetPlacement | undefined, distance = Infinity
  for (let row = 0; row + candidate.height <= size.rows; row++) {
    for (let column = 0; column + candidate.width <= size.columns; column++) {
      const d = (column - current.column) ** 2 + (row - current.row) ** 2
      if (d >= distance || !fits(pages[current.page], size, { ...candidate, column, row })) continue
      distance = d
      best = { ...candidate, column, row }
    }
  }
  return best ? moveCabinetItem(pages, size, best) : null
}

function compareListings(sort: CabinetSort) {
  const grade = (l: Listing) => l.card ? displayGrade(l.card) ?? 0 : 0
  const kind = (l: Listing) => grade(l) ? 0 : l.card ? 1 : 2
  const name = (l: Listing) => displayName(l.name, l.card?.language)
  const collator = sort === 'name' ? new Intl.Collator('zh-CN', { numeric: true }) : undefined
  return (a: Listing, b: Listing) => {
    switch (sort) {
      case 'price-desc': return b.price - a.price
      case 'price-asc': return a.price - b.price
      case 'grade': return grade(b) - grade(a)
      case 'name': return collator!.compare(name(a), name(b))
      case 'type': return kind(a) - kind(b)
      case 'compact': return Number(!!grade(b)) - Number(!!grade(a))
    }
  }
}

/** Scan in reading order. Only compact mode lets a later small item jump ahead of a slab. */
function packOrdered(items: CounterGridItem[], size: CabinetSize, orientations: boolean[], fillGaps = false) {
  const pages: CabinetPlacement[][] = [[]]
  let index = 0, start = 0
  for (const item of items) {
    let p = firstFree(item, size, pages[index], index, orientations, start)
    if (!p) {
      pages.push([])
      index++
      p = firstFree(item, size, pages[index], index, orientations)!
    }
    pages[index].push(p)
    if (!fillGaps) start = p.row * size.columns + p.column + p.width
  }
  return pages
}

export function sortCabinet(listings: Listing[], size: CabinetSize, sort: CabinetSort): CabinetPosition[] {
  const items = cabinetItems([...listings].sort(compareListings(sort)))
  let best = packOrdered(items, size, [false])
  if (best.length === 1) return cabinetPositions(best)
  for (const orientations of [[false, true], [true, false]]) {
    const pages = packOrdered(items, size, orientations)
    if (pages.length < best.length) best = pages
    if (best.length === 1) return cabinetPositions(best)
  }
  // Dense stock: fill holes with smaller rectangles, retaining order within each footprint.
  const largeFirst = [...items].sort((a, b) => Number(b.graded) - Number(a.graded))
  for (const orientations of [[false, true], [true, false]]) {
    const compact = packOrdered(largeFirst, size, orientations, true)
    if (compact.length < best.length) best = compact
    if (best.length === 1) return cabinetPositions(best)
  }
  const original = defaultPages(cabinetItems(listings), size)
  if (original.length < best.length) {
    const large = items.filter(i => i.graded), small = items.filter(i => !i.graded)
    let a = 0, b = 0
    for (const p of original.flat()) p.id = (p.width === counterFootprint(true).width ? large[a++] : small[b++]).id
    best = original
  }
  return cabinetPositions(best)
}
