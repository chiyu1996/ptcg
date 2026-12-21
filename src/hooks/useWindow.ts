import { createContext, useContext, useLayoutEffect, useRef } from 'react'

export interface WindowOptions {
  title?: string
  hasSubpage?: boolean
  closeLabel?: string
  className: string
  labelledBy: string
  data?: Record<string, string | boolean | number | undefined>
  onBack?: () => void
  onBackdrop?: () => void
  onKey?: (event: KeyboardEvent) => void
  onGesture?: () => void
  onEnter?: (dialog: HTMLDialogElement) => void
  returnFocusTo?: HTMLElement | null
}

export interface WindowPane {
  pane: HTMLDivElement
  options: WindowOptions
  focus: HTMLElement | null
  scroll: number
  offsets: Map<HTMLElement, { top: number; left: number }>
  backSteps: Set<() => void>
  refresh?: () => void
}

export const CurrentWindowContext = createContext<WindowPane | null>(null)
export const ActiveWindowContext = createContext<WindowPane | null>(null)
export const NavigationWindowContext = createContext<{ canBack: boolean; closeAll: () => void } | null>(null)

export const useWindowNavigation = () => useContext(NavigationWindowContext)!
export function useWindowActive(labelledBy?: string) {
  const current = useContext(CurrentWindowContext), active = useContext(ActiveWindowContext)
  return labelledBy ? active?.options.labelledBy === labelledBy : current === active
}

// Register by lifetime, not render order. The most recently opened inline
// operation handles Back before its parent, even when their callbacks change.
export function useWindowBack(back?: () => void) {
  const current = useContext(CurrentWindowContext)
  const handler = useRef(back)
  const enabled = !!back
  useLayoutEffect(() => { handler.current = back })
  useLayoutEffect(() => {
    if (!current || !enabled) return
    const step = () => handler.current?.()
    current.backSteps.add(step)
    current.refresh?.()
    return () => { current.backSteps.delete(step); current.refresh?.() }
  }, [current, enabled])
}

export const RoomLeaveContext = createContext<Set<() => void> | null>(null)

// Tab switches discard transient confirmations without resetting forms and lists.
export function useOnRoomLeave(callback: () => void) {
  const listeners = useContext(RoomLeaveContext)
  useLayoutEffect(() => {
    if (!listeners) return
    listeners.add(callback)
    return () => { listeners.delete(callback) }
  }, [listeners, callback])
}
