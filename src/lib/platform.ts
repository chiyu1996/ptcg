export interface ToyCloudClient {
  get(keys: string[]): Promise<Record<string, unknown>>
  set(values: Record<string, unknown>): Promise<void>
  remove(keys: string[]): Promise<void>
}

type ToySdk = {
  available?: () => boolean | Promise<boolean>
  getCloudStorage?: (keys: string[]) => Promise<Record<string, unknown>>
  setCloudStorage?: (values: Record<string, unknown>) => Promise<unknown>
  removeCloudStorage?: (keys: string[]) => Promise<unknown>
  getContainerState?: () => Promise<ToyContainerState>
  onContainerChange?: (listener: (state: ToyContainerState) => void) => (() => void) | void
  setContainerMode?: (mode: { orientation?: 'portrait' | 'landscape'; immersive?: boolean }) => Promise<unknown>
}

export interface ToyContainerState {
  deviceType?: 'phone' | 'tablet' | 'desktop' | 'unknown'
  viewport?: { width: number; height: number }
  orientation?: 'portrait' | 'landscape'
  immersive?: boolean
  safeArea?: { top: number; right: number; bottom: number; left: number }
}

declare global {
  interface Window {
    toy?: ToySdk
  }
}

const target = import.meta.env.VITE_TARGET

/** The build target keeps Toy-only UI active while the injected SDK is starting. */
export function isToyRuntime() {
  return target === 'toy' || toyAvailable()
}

export function toyAvailable() {
  if (typeof window === 'undefined' || !window.toy) return false
  if (typeof window.toy.available !== 'function') return true
  try {
    const result = window.toy.available()
    // Some preview hosts expose a promise here. Presence is enough to expose
    // local-first UI; individual SDK calls still feature-detect their methods.
    return typeof result === 'boolean' ? result : true
  } catch {
    return false
  }
}

/** Adapts Bilibili's injected `window.toy` SDK to the save repository. */
export function toyCloudClient(): ToyCloudClient {
  return {
    async get(keys) {
      if (!toyAvailable() || typeof window.toy?.getCloudStorage !== 'function') return {}
      const result = await window.toy.getCloudStorage(keys)
      return result && typeof result === 'object' ? result : {}
    },
    async set(values) {
      if (!toyAvailable() || typeof window.toy?.setCloudStorage !== 'function') {
        throw new Error('Toy 云存档尚未就绪。')
      }
      await window.toy.setCloudStorage(values)
    },
    async remove(keys) {
      if (!keys.length) return
      if (!toyAvailable() || typeof window.toy?.removeCloudStorage !== 'function') {
        throw new Error('Toy 云存档尚未就绪。')
      }
      await window.toy.removeCloudStorage(keys)
    },
  }
}

/** Reads and follows Bilibili's actual content viewport; web browsers simply
 * skip these calls and retain their normal CSS viewport measurements. */
export function subscribeToyContainer(listener: (state: ToyContainerState) => void) {
  if (!isToyRuntime() || !toyAvailable() || typeof window.toy?.onContainerChange !== 'function') return () => {}
  try {
    const unsubscribe = window.toy.onContainerChange(listener)
    if (typeof window.toy.getContainerState === 'function') {
      void window.toy.getContainerState().then(listener).catch(() => {})
    }
    return typeof unsubscribe === 'function' ? unsubscribe : () => {}
  } catch {
    return () => {}
  }
}

/** App containers that support rotation can enter landscape for the phone UI. */
export async function requestToyLandscape() {
  if (!isToyRuntime() || !toyAvailable() || typeof window.toy?.setContainerMode !== 'function') return false
  try {
    await window.toy.setContainerMode({ orientation: 'landscape', immersive: true })
    return true
  } catch {
    return false
  }
}
