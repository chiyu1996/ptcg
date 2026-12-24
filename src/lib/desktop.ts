export type DisplaySettings = {
  fullscreen: boolean
  size: string
  screen: string
  options: string[]
}

export type CardArtExtension = {
  id: string
  setId: string
  title: string
  bytes: number
  sha256: string
  installed: boolean
  updateAvailable: boolean
}

export type CardArtExtensionState = {
  available: boolean
  packs: CardArtExtension[]
  downloads?: CardArtExtensionProgress[]
  error?: string
}

export type CardArtExtensionProgress = { id: string; completed: number; total: number }
export type CardArtExtensionFinished = { id: string; title: string; status: 'installed' | 'failed'; error?: string; sequence: number }

declare global {
  interface Window {
    pokemartDesktop?: {
      quit: () => void
      getDisplay: () => Promise<DisplaySettings>
      setDisplay: (value: string | boolean) => Promise<DisplaySettings>
      onDisplayChange: (refresh: () => void) => () => void
      getCardArtExtensions?: () => Promise<CardArtExtensionState>
      installCardArtExtension?: (id: string) => Promise<CardArtExtensionState>
      removeCardArtExtension?: (id: string) => Promise<CardArtExtensionState>
      onCardArtExtensionProgress?: (callback: (progress: CardArtExtensionProgress) => void) => () => void
      getCardArtExtensionEvents?: () => Promise<CardArtExtensionFinished[]>
      ackCardArtExtensionEvents?: (sequence: number) => Promise<void>
      onCardArtExtensionFinished?: (callback: (result: CardArtExtensionFinished) => void) => () => void
    }
  }
}
/** Returns false in an ordinary browser; those sessions show an exit screen. */
export function quitDesktopGame() {
  if(!window.pokemartDesktop)return false
  window.pokemartDesktop.quit()
  return true
}
