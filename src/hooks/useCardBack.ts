import { useEffect, useMemo, useState } from 'react'
import { CanvasTexture, SRGBColorSpace, Texture } from 'three'
import { cardBackFor } from '../lib/card-back'
import type { OpeningSession } from '../lib/pack-reveal'

export function useCardBack(session: OpeningSession) {
  const src = cardBackFor(session.cards[0]).image
  const [loaded, setLoaded] = useState<{ src: string; map: Texture }>()
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 358
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#e2bd69'; ctx.fillRect(0, 0, 256, 358); ctx.fillStyle = '#21465d'; ctx.fillRect(10, 10, 236, 338)
    ctx.textAlign = 'center'; ctx.fillStyle = '#fff0bd'; ctx.font = 'bold 24px Georgia'; ctx.fillText('POKÉ MART', 128, 170)
    const map: Texture = new CanvasTexture(canvas); map.colorSpace = SRGBColorSpace; return map
  }, [])
  useEffect(() => {
    let active = true, generated: Texture | undefined
    const image = new Image()
    if (src) {
      image.onload = () => {
        if (!active) return
        generated = new Texture(image); generated.colorSpace = SRGBColorSpace; generated.needsUpdate = true
        setLoaded({ src, map: generated })
      }
      image.src = src
    }
    return () => { active = false; image.onload = null; generated?.dispose() }
  }, [src])
  useEffect(() => () => texture.dispose(), [texture])
  return loaded && loaded.src === src ? loaded.map : texture
}
