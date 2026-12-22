import { createContext, useContext, useLayoutEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ActiveWindowContext, RoomLeaveContext, CurrentWindowContext, type WindowPane, type WindowOptions } from '../hooks/useWindow'
import { WindowHeader, type Desk } from './WindowHeader'
import '../styles/components/window-host.css'

const Register = createContext<((view: WindowPane) => () => void) | null>(null)

function inlineBack(view?:WindowPane, button=false) {
  return view && Array.from(view.backSteps).reverse().find(step=>!button||step.showButton)?.run
}

function describe(dialog: HTMLDialogElement, options: WindowOptions) {
  dialog.className = options.className
  dialog.setAttribute('aria-labelledby', options.labelledBy)
  for (const [key, value] of Object.entries(options.data ?? {})) {
    if (value === undefined) delete dialog.dataset[key]
    else dialog.dataset[key] = String(value)
  }
}

// Each view owns a stable portal destination. Only the current destination is
// attached, so returning keeps local state without leaving any other UI behind.
export function WindowView({ children, ...options }: WindowOptions & { children: ReactNode }) {
  const register = useContext(Register)
  if (!register) throw new Error('WindowView requires a WindowHost')
  const [view] = useState<WindowPane>(() => {
    const pane = document.createElement('div')
    pane.className = 'window-view'
    return { pane, options, focus: null, scroll: 0, offsets: new Map(), backSteps:new Set() }
  })
  useLayoutEffect(() => {
    const changed = view.options.title !== options.title || view.options.hasSubpage !== options.hasSubpage
    view.options = options
    if (changed) view.refresh?.()
    const dialog = view.pane.parentElement
    if (dialog instanceof HTMLDialogElement) {
      describe(dialog, options)
      // Opening a pack can remove the focused button between two Space presses.
      if (document.activeElement === document.body) dialog.focus({preventScroll:true})
    }
  })
  useLayoutEffect(() => register(view), [register, view])
  return createPortal(<CurrentWindowContext.Provider value={view}>{children}</CurrentWindowContext.Provider>, view.pane)
}

export function WindowHost({ children, onHome, desk }: { children: ReactNode; onHome?: () => void; desk?:Desk }) {
  const [leaving] = useState(()=>new Set<() => void>())
  const [,refresh] = useReducer((n:number)=>n+1,0)
  const panel = useRef<HTMLDialogElement>(null)
  const [history, setHistory] = useState<WindowPane[]>([])
  const active = history.at(-1)
  const register = useMemo(() => (view: WindowPane) => {
    view.refresh = refresh
    setHistory(entries => [...entries, view])
    return () => {
      delete view.refresh
      setHistory(entries => entries.filter(entry => entry !== view))
    }
  }, [])
  const canBack = history.length > 1
  const close = () => {
    // An activity owns its own exit. Dismissing its inspector cannot end the night.
    if (!onHome || (!canBack && !active?.options.hasSubpage)) {
      (active?.options.onBack ?? onHome)?.()
      return
    }
    for (const view of [...history].reverse()) view.options.onBack?.()
    onHome()
  }

  useLayoutEffect(() => {
    const dialog = panel.current!
    if (!active) {
      dialog.close()
      dialog.querySelector(':scope > .window-view')?.remove()
      dialog.className = ''
      dialog.removeAttribute('aria-labelledby')
      return
    }
    const { pane, options, offsets } = active
    const opener = options.returnFocusTo ?? document.activeElement
    // React owns the persistent header. Only swap the content portal.
    dialog.querySelector(':scope > .window-view')?.remove()
    dialog.append(pane)
    describe(dialog, options)
    if (!dialog.open) dialog.showModal()
    const target = active.focus && pane.contains(active.focus) && !active.focus.matches(':disabled') ? active.focus :
      pane.querySelector<HTMLElement>('[data-window-focus]:enabled, .scene-modal-actions .secondary:enabled') ??
      pane.querySelector<HTMLElement>('button:enabled, input:enabled, select:enabled') ?? dialog
    target.focus({ preventScroll: true })
    dialog.scrollTop = active.scroll
    // Chromium resets nested scrollers when a pane is detached. Track only
    // elements that scroll, rather than walking every card on each switch.
    for (const [element, offset] of offsets) {
      if (pane.contains(element)) element.scrollTo({ ...offset, behavior: 'instant' })
      else offsets.delete(element)
    }
    options.onEnter?.(dialog)

    function saveOffset(target: EventTarget | null) {
      if (!(target instanceof HTMLElement) || !pane.contains(target)) return
      if (target.scrollTop || target.scrollLeft) offsets.set(target, { top: target.scrollTop, left: target.scrollLeft })
      else offsets.delete(target)
    }
    function rememberScroll(event: Event) { saveOffset(event.target) }
    function gesture() { active?.options.onGesture?.() }
    function keydown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing) return
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        if (!event.repeat) (inlineBack(active) ?? active?.options.onBack)?.()
        return
      }
      gesture()
      active?.options.onKey?.(event)
    }
    dialog.addEventListener('keydown', keydown)
    dialog.addEventListener('scroll', rememberScroll, true)
    dialog.addEventListener('pointerdown', gesture, true)
    dialog.addEventListener('pointerup', gesture, true)
    return () => {
      active.scroll = dialog.scrollTop
      active.focus = document.activeElement instanceof HTMLElement ? document.activeElement : null
      // Keyboard focus can scroll a list just before a click, before the
      // browser delivers the next scroll event.
      for (let el = active.focus?.parentElement; el && el !== dialog; el = el.parentElement) saveOffset(el)
      dialog.removeEventListener('keydown', keydown)
      dialog.removeEventListener('scroll', rememberScroll, true)
      dialog.removeEventListener('pointerdown', gesture, true)
      dialog.removeEventListener('pointerup', gesture, true)
      for (const key of Object.keys(dialog.dataset)) delete dialog.dataset[key]
      if (opener instanceof HTMLElement) queueMicrotask(() => {
        if (opener.isConnected && (!dialog.open || dialog.querySelector(':scope > .window-view')?.contains(opener)))
          opener.focus({ preventScroll: true })
      })
    }
  }, [active])

  const header = active?.options
  const back = active && (inlineBack(active,true) || canBack || header?.hasSubpage)
    ? () => (inlineBack(active,true) ?? active.options.onBack)?.() : undefined
  const select: Desk['select'] = next => {
    if (!desk || desk.locked) return
    for (const listener of leaving) listener()
    // A counter action (e.g. a conversation) has no notebook root to retain.
    for (const child of history.slice(desk.room ? 1 : 0).reverse()) child.options.onBack?.()
    desk.select(next)
  }
  return <Register.Provider value={register}>
    <RoomLeaveContext.Provider value={leaving}>
      <ActiveWindowContext.Provider value={active ?? null}>{children}</ActiveWindowContext.Provider>
    </RoomLeaveContext.Provider>
    <dialog ref={panel} onCancel={event => {
      event.preventDefault()
      event.stopPropagation()
      const back = inlineBack(active) ?? active?.options.onBack
      back?.()
    }} onClick={event => {
      const dialog = event.currentTarget
      if (event.target !== dialog) return
      const { left, right, top, bottom } = dialog.getBoundingClientRect()
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom)
        (inlineBack(active) ?? active?.options.onBackdrop)?.()
    }}>
      {header?.title && <WindowHeader title={header.title} titleId={header.labelledBy}
        desk={desk && {...desk,select}} back={back} closeLabel={header.closeLabel}
        close={close}/>}
    </dialog>
  </Register.Provider>
}
