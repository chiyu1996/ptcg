import { useLayoutEffect, useRef, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import type { CabinetSort } from '../game/cabinet-layout'
import { BadgeCheck, BookOpen, Coins, Grid2X2, Layers3, RefreshCw } from './PixelIcons'

export interface CabinetMenuTarget { x: number; y: number; item: HTMLElement | null }

const options = [
  ['compact', Grid2X2, '紧凑摆放'],
  ['price-desc', Coins, '售价从高到低'],
  ['price-asc', Coins, '售价从低到高'],
  ['grade', BadgeCheck, '评级从高到低'],
  ['type', Layers3, '按商品类型'],
  ['name', BookOpen, '按名称'],
] as const

export function CabinetMenu({ target, sort, rotate, close }: {
  target: CabinetMenuTarget; sort: (order: CabinetSort) => void; rotate: (id: string) => void; close: () => void
}) {
  const menu = useRef<HTMLDivElement>(null)
  const id = target.item?.dataset.listingId
  useLayoutEffect(() => {
    const node = menu.current!
    const { x, y } = target
    node.style.left = Math.max(6, x + node.offsetWidth + 6 > innerWidth ? x - node.offsetWidth : x) + 'px'
    node.style.top = Math.max(6, y + node.offsetHeight + 6 > innerHeight ? y - node.offsetHeight : y) + 'px'
    node.querySelector('button')?.focus({ preventScroll: true })
  }, [target])
  useLayoutEffect(() => {
    function outside(event: PointerEvent) {
      if (!menu.current?.contains(event.target as Node)) close()
    }
    window.addEventListener('pointerdown', outside, true)
    window.addEventListener('blur', close)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('pointerdown', outside, true)
      window.removeEventListener('blur', close)
      window.removeEventListener('resize', close)
    }
  }, [close])

  function dismiss() {
    close()
    target.item?.focus({ preventScroll: true })
  }
  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    const buttons = Array.from(event.currentTarget.querySelectorAll('button'))
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
    switch (event.key) {
      case 'Escape': case 'Tab': dismiss(); break
      case 'ArrowDown': buttons[(index + 1) % buttons.length].focus(); break
      case 'ArrowUp': buttons[(index + buttons.length - 1) % buttons.length].focus(); break
      case 'Home': buttons[0].focus(); break
      case 'End': buttons[buttons.length - 1].focus(); break
      default: return
    }
    event.preventDefault()
    event.stopPropagation()
  }

  return createPortal(<div className="cabinet-menu" role="menu" aria-label="出售柜排序" ref={menu}
    onKeyDown={navigate} onContextMenu={event => event.preventDefault()}>
    <strong>出售柜排序</strong>
    {options.map(([order, Icon, label]) => <button role="menuitem" tabIndex={-1} key={order}
      onClick={() => { dismiss(); sort(order) }}><Icon size={15}/>{label}</button>)}
    {id && <button role="menuitem" tabIndex={-1} className="cabinet-rotate" title="原位放不下时就近摆放"
      onClick={() => { dismiss(); rotate(id) }}><RefreshCw size={15}/>旋转 90°</button>}
  </div>, document.body)
}
