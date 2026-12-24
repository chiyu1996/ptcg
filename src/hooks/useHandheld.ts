import { useEffect, useState } from 'react'
import { subscribeToyContainer, type ToyContainerState } from '../lib/platform'

export interface HandheldState {
  handheld: boolean
  portrait: boolean
}

function measure(container?: ToyContainerState): HandheldState {
  if (typeof window === 'undefined') return { handheld: false, portrait: false }
  const viewport = window.visualViewport
  const containerWidth = container?.viewport?.width ?? 0
  const containerHeight = container?.viewport?.height ?? 0
  const width = containerWidth > 0 ? Math.round(containerWidth) : Math.round(viewport?.width ?? window.innerWidth)
  const height = containerHeight > 0 ? Math.round(containerHeight) : Math.round(viewport?.height ?? window.innerHeight)
  const touch = container?.deviceType === 'phone' || navigator.maxTouchPoints > 0 || window.matchMedia('(pointer: coarse)').matches
  return {
    handheld: touch && Math.min(width, height) <= 600,
    portrait: height > width,
  }
}

/** A phone-sized touch viewport, independent of user-agent strings and Bilibili chrome. */
export function useHandheld() {
  const [state, setState] = useState<HandheldState>(() => ({ handheld: false, portrait: false }))
  useEffect(() => {
    let frame = 0
    let container: ToyContainerState | undefined
    const update = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const next = measure(container)
        document.documentElement.classList.toggle('handheld-device', next.handheld)
        document.documentElement.classList.toggle('handheld-portrait', next.handheld && next.portrait)
        document.documentElement.dataset.handheldOrientation = next.handheld ? (next.portrait ? 'portrait' : 'landscape') : 'desktop'
        setState(previous => previous.handheld === next.handheld && previous.portrait === next.portrait ? previous : next)
      })
    }
    const unsubscribeContainer = subscribeToyContainer(next => {
      container = next
      const root = document.documentElement.style
      for (const edge of ['top', 'right', 'bottom', 'left'] as const) {
        const value = next.safeArea?.[edge]
        if (Number.isFinite(value)) root.setProperty(`--safe-${edge}`, `${Math.max(0, value!)}px`)
      }
      update()
    })
    update()
    window.addEventListener('resize', update)
    window.addEventListener('orientationchange', update)
    window.visualViewport?.addEventListener('resize', update)
    const pointer = window.matchMedia('(pointer: coarse)')
    pointer.addEventListener?.('change', update)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', update)
      window.removeEventListener('orientationchange', update)
      window.visualViewport?.removeEventListener('resize', update)
      pointer.removeEventListener?.('change', update)
      unsubscribeContainer()
      document.documentElement.classList.remove('handheld-device', 'handheld-portrait')
      delete document.documentElement.dataset.handheldOrientation
      for (const edge of ['top', 'right', 'bottom', 'left'] as const) document.documentElement.style.removeProperty(`--safe-${edge}`)
    }
  }, [])
  return state
}
