import { useState } from 'react'
import { cardImageUrl } from '../lib/card-image'
import { curatedPack } from '../game/pack-catalog'
import '../styles/components/pack-wrapper.css'

interface PackArtProps {
  image?: string
  setId: string
  name: string
}

export function PackArt({ image, setId, name }: PackArtProps) {
  const [failed, setFailed] = useState<string>()
  const pack = curatedPack(setId)
  const source = pack ? `/images/pack-art/${pack.id}.webp?v=2` : cardImageUrl(image, true)
  if (source && failed !== source) {
    return <img className="pack-product-image" src={source} alt={name} draggable={false} onError={() => setFailed(source)}/>
  }
  return <div className="shop-pack-wrapper" role="img" aria-label={`${name} · 游戏包装`}>
    <i className="wrapper-crimp wrapper-crimp-top"/>
    <div className="wrapper-header"><i/><small>{setId}</small></div>
    <div className="wrapper-picture"><img src="/images/eevee.webp" alt="" draggable={false}/></div>
    <strong className="wrapper-name">{pack?.name ?? name}</strong>
    <div className="wrapper-barcode" aria-hidden="true"/>
    <i className="wrapper-crimp wrapper-crimp-bottom"/>
  </div>
}
