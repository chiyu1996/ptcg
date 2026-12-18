import { useEffect, useMemo, useState } from 'react'
import type { Texture } from 'three'
import { cardImageUrl } from '../lib/card-image'
import { wrapperTexture } from '../lib/pack-foil'
import type { OpeningSession } from '../lib/pack-reveal'

export function useWrapperArt(session: OpeningSession) {
  const base = useMemo(() => wrapperTexture(session.name), [session.name])
  const back = useMemo(() => wrapperTexture(session.name, true), [session.name])
  const [loaded, setLoaded] = useState<Texture>()
  useEffect(() => {
    let active = true, generated: Texture | undefined
    const product = session.image?.includes('tw_SV8aF_pkg.png') ? '/images/tw-sv8a-pack.png' : session.image
    const productUsable = product && !product.includes('www.pokemon-card.com/ex/sv8a/')
    const image = new Image(); image.crossOrigin = 'anonymous'
    const load = (src: string, isProduct: boolean) => {
      image.onload = () => {
        if (!active) return
        generated = wrapperTexture(session.name, false, image, isProduct); setLoaded(generated)
      }
      image.onerror = () => { if (active && isProduct && session.cover) load(session.cover, false) }
      image.src = cardImageUrl(src, true) || '/images/eevee.webp'
    }
    const source = productUsable ? product : session.cover
    if (source) load(source, !!productUsable)
    return () => { active = false; image.onload = null; image.onerror = null; image.src = ''; generated?.dispose() }
  }, [session])
  useEffect(() => () => { base.dispose(); back.dispose() }, [base, back])
  return { front: loaded || base, back }
}
