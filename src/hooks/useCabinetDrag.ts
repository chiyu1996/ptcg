import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { moveCabinetItem, type CabinetPlacement, type CabinetPosition } from '../game/cabinet-layout'
import type { CabinetSize } from '../lib/counter-grid'

interface Drag {
  pointerId: number
  origin: CabinetPlacement
  startX: number
  startY: number
  grid: DOMRect
  x: number
  y: number
  turned: boolean
}

function project(drag: Drag, cabinet: CabinetSize, pages: CabinetPlacement[][]) {
  const { origin, grid, x, y, startX, startY, turned } = drag
  const width = turned ? origin.height : origin.width
  const height = turned ? origin.width : origin.height
  // Use viewport distances so the grip stays stable even in a scaled game window.
  const dx = (x - startX) * cabinet.columns / grid.width
  const dy = (y - startY) * cabinet.rows / grid.height
  const column = Math.round(origin.column + dx + (origin.width - width) / 2)
  const row = Math.round(origin.row + dy + (origin.height - height) / 2)
  const target = { id: origin.id, page: origin.page, rotated: turned !== origin.rotated, column, row }
  const inside = x >= grid.left && x < grid.right && y >= grid.top && y < grid.bottom
  const positions = inside ? moveCabinetItem(pages, cabinet, target) : null
  // Keep the preview inside the explicit CSS grid even for an invalid drop.
  return { ...target, width, height, positions,
    column: Math.max(0, Math.min(column, cabinet.columns - width)),
    row: Math.max(0, Math.min(row, cabinet.rows - height)),
  }
}

export function useCabinetDrag(cabinet: CabinetSize, pages: CabinetPlacement[][], blocked: boolean,
  arrange: (positions: CabinetPosition[]) => void) {
  const grid = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const moved = useRef(false)
  const [preview, setPreview] = useState<ReturnType<typeof project> | null>(null)

  function cancel() {
    drag.current = null
    setPreview(null)
  }
  useEffect(() => {
    cancel()
    if (blocked) return
    function key(event: KeyboardEvent) {
      const d = drag.current
      if (!d || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return
      if (event.key === 'Escape') {
        moved.current = true
        cancel()
      } else if (event.key.toLowerCase() === 'r') {
        if (!event.repeat) {
          moved.current = true
          d.turned = !d.turned
          setPreview(project(d, cabinet, pages))
        }
      } else return
      event.preventDefault()
      event.stopPropagation()
    }
    window.addEventListener('keydown', key, true)
    window.addEventListener('blur', cancel)
    window.addEventListener('resize', cancel)
    return () => {
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('blur', cancel)
      window.removeEventListener('resize', cancel)
    }
  }, [cabinet, pages, blocked])

  function start(event: PointerEvent<HTMLButtonElement>, origin: CabinetPlacement) {
    if (blocked || !event.isPrimary || event.button !== 0) return
    moved.current = false
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { pointerId: event.pointerId, origin, grid: grid.current!.getBoundingClientRect(),
      startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY, turned: false }
  }
  function move(event: PointerEvent<HTMLButtonElement>) {
    const d = drag.current
    if (!d || d.pointerId !== event.pointerId || blocked) return
    d.x = event.clientX
    d.y = event.clientY
    if (!moved.current && Math.hypot(d.x - d.startX, d.y - d.startY) < 4) return
    moved.current = true
    const next = project(d, cabinet, pages)
    if (next.column !== preview?.column || next.row !== preview.row || next.rotated !== preview.rotated ||
        !!next.positions !== !!preview.positions) setPreview(next)
  }
  function finish(event: PointerEvent<HTMLButtonElement>) {
    const d = drag.current
    if (!d || d.pointerId !== event.pointerId) return
    cancel()
    if (!moved.current || blocked) return
    const drop = project({ ...d, x: event.clientX, y: event.clientY }, cabinet, pages)
    if (drop.positions && (d.turned || drop.column !== d.origin.column || drop.row !== d.origin.row)) arrange(drop.positions)
  }
  return { grid, preview, start, move, finish, cancel, moved }
}
