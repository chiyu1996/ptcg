import { createContext, useContext, useLayoutEffect } from 'react'

export interface WindowOptions {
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
  backWithinPage?: () => void
}

export const CurrentWindowContext = createContext<WindowPane | null>(null)
export const ActiveWindowContext = createContext<WindowPane | null>(null)
export const NavigationWindowContext = createContext<{ canBack: boolean; closeAll: () => void } | null>(null)

export const useWindowNavigation = () => useContext(NavigationWindowContext)!
export function useWindowActive(labelledBy?: string) {
  const current = useContext(CurrentWindowContext), active = useContext(ActiveWindowContext)
  return labelledBy ? active?.options.labelledBy === labelledBy : current === active
}

// A room can change its own content without replacing the whole window.
// Its Back action applies only while that room is the active view.
export function useWindowBack(back?: () => void) {
  const current = useContext(CurrentWindowContext)
  useLayoutEffect(() => {
    if (!current || !back) return
    current.backWithinPage = back
    return () => { delete current.backWithinPage }
  }, [current, back])
}
