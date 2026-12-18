import { Box, Layers3, RectangleHorizontal } from './PixelIcons'
import { useState } from 'react'
import type { Language, ProductKind } from '../game/types'
import { curatedPack } from '../game/pack-catalog'
import { cardImageUrl } from '../lib/card-image'
import { PackArt } from './PackArt'
import '../styles/components/product-art.css'

interface ProductArtProps {
  kind: ProductKind
  image?: string
  productId?: string
  setId?: string
  language?: Language
  small?: boolean
}

export function ProductArt({ kind, image, productId, setId, language, small = false }: ProductArtProps) {
  const [failed, setFailed] = useState<string>()
  const source = image?.includes('tw_SV8aF_pkg.png') ? '/images/tw-sv8a-pack.png' : image
  const usable = source && !source.includes('www.pokemon-card.com/ex/sv8a/') && failed !== source
  if (kind === 'pack') {
    const identified = /^pack:(ja|zh-tw):([\w.-]+)$/.exec(productId ?? '')
    const pack = (language ?? identified?.[1]) === 'ja' ? curatedPack(setId ?? identified?.[2]) : undefined
    if (pack) return <div className={`product-art retail-pack-art ${small ? 'small' : ''}`}><PackArt setId={pack.id} name={pack.name}/></div>
    return <div className={`product-art pack-art ${small ? 'small' : ''}`}>
      {usable ? <img src={cardImageUrl(source, true)} alt="卡包商品图" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(source)} /> : <div className="pack-icon"><Layers3 strokeWidth={1.2} /><span>卡包</span></div>}
    </div>
  }
  const Icon = kind === 'sleeves' ? Layers3 : kind === 'box' ? Box : RectangleHorizontal
  return <div className={`product-art merch-art ${kind} ${small ? 'small' : ''}`}><Icon strokeWidth={1.3} /><span>{kind === 'sleeves' ? 'CARD SLEEVES' : kind === 'box' ? 'DECK BOX' : 'PLAYMAT'}</span></div>
}
