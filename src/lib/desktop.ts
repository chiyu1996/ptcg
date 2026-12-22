export type DisplaySettings = {
  fullscreen: boolean
  size: string
  screen: string
  options: string[]
}

declare global {
  interface Window {
    pokemartDesktop?: {
      quit: () => void
      getDisplay: () => Promise<DisplaySettings>
      setDisplay: (value: string | boolean) => Promise<DisplaySettings>
      onDisplayChange: (refresh: () => void) => () => void
    }
  }
}
/** Returns false in an ordinary browser; those sessions show an exit screen. */
export function quitDesktopGame() {
  if(!window.pokemartDesktop)return false
  window.pokemartDesktop.quit()
  return true
}
