declare global {
  interface Window {pokemartDesktop?:{quit:()=>void}}
}
/** Returns false in an ordinary browser; those sessions show an exit screen. */
export function quitDesktopGame() {
  if(!window.pokemartDesktop)return false
  window.pokemartDesktop.quit()
  return true
}
