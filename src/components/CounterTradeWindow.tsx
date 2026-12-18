import { useEffect, useLayoutEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import { X } from './PixelIcons'

/** Non-modal: moving or hiding the negotiation never changes its draft or the transaction. */
export function CounterTradeWindow({title, blocked, children,open,onClose }: {
  visitId: string; title: string; blocked: boolean; children: ReactNode;open:boolean;onClose:()=>void
}) {
  const frame = useRef<HTMLElement>(null)
  const visible = open && !blocked
  const position = useRef<{ x: number; y: number } | null>(null)
  const drag = useRef<{ id: number; x: number; y: number; left: number; top: number } | null>(null)

  function place(x?: number, y?: number) {
    const el = frame.current, parent = el?.offsetParent
    if (!el || !(parent instanceof HTMLElement) || el.hidden) return
    const width = parent.clientWidth, height = parent.clientHeight
    const next = {
      x: Math.max(12, Math.min(x ?? position.current?.x ?? width - el.offsetWidth - 28, width - el.offsetWidth - 12)),
      y: Math.max(12, Math.min(y ?? position.current?.y ?? Math.max(132, height * .22), height - el.offsetHeight - 12)),
    }
    position.current = next
    el.style.left = `${next.x}px`
    el.style.top = `${next.y}px`
  }

  useLayoutEffect(() => {
    if (!visible) return
    place()
    const observer = new ResizeObserver(() => place())
    observer.observe(frame.current!)
    if (frame.current?.parentElement) observer.observe(frame.current.parentElement)
    return () => observer.disconnect()
  }, [visible])
  function close() {
    const focused = frame.current?.contains(document.activeElement)
    onClose()
    if (focused) requestAnimationFrame(() => document.querySelector<HTMLElement>('.settlement-card[aria-current=step], .resident-character')?.focus({ preventScroll: true }))
  }
  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.repeat || event.isComposing || event.defaultPrevented || document.querySelector('dialog[open]') || blocked) return
      if(open)close()
    }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [blocked,open,onClose])

  function start(event: PointerEvent<HTMLButtonElement>) {
    if (blocked || event.button !== 0) return
    place()
    const p = position.current
    if (!p) return
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, left: p.x, top: p.y }
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  return <>
    <section ref={frame} id="counter-trade-window" className="counter-trade-window" role="region" aria-label={title} hidden={!visible}>
      <header className="trade-window-titlebar">
        <button className="trade-window-drag" aria-label="拖动交易窗口，方向键移动，Home 复位" disabled={blocked}
          onPointerDown={start} onPointerMove={event => {
            const d = drag.current
            if (d?.id === event.pointerId) place(d.left + event.clientX - d.x, d.top + event.clientY - d.y)
          }} onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }} onLostPointerCapture={() => { drag.current = null }}
          onKeyDown={event => {
            const p = position.current
            if (!p) return
            const step = event.shiftKey ? 40 : 12
            if (event.key === 'Home') { position.current = null; place(); event.preventDefault() }
            else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
              place(p.x + (event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0), p.y + (event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0))
              event.preventDefault()
            }
          }}><span aria-hidden="true">⠿</span><strong>{title}</strong></button>
        <button className="trade-window-close" aria-label="收起交易窗口" disabled={blocked} onClick={close}><X size={18}/></button>
      </header>
      <div className="trade-window-body">{children}</div>
    </section>
  </>
}
