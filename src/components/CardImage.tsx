import { useEffect, useState } from 'react'
import { ImageOff } from './PixelIcons'

export function cardImageUrl(src?: string, highResolution = false) {
  if (!src || !src.startsWith('https://')) return src
  const url = src.startsWith('https://assets.tcgdex.net/') ? src.replace(/\/(?:low|high)\.webp$/, highResolution ? '/high.webp' : '/low.webp') : src
  return `/api/image?url=${encodeURIComponent(url)}`
}

export function CardImage({ src, name, className = '', eager = false, highResolution = false, onSettled }: { src?: string; name: string; className?: string; eager?: boolean; highResolution?: boolean;onSettled?:(src:string,success:boolean)=>void }) {
  const [failed, setFailed] = useState<string>()
  useEffect(() => {
    if (!failed) return
    const recover = () => setFailed(undefined)
    window.addEventListener('online', recover)
    return () => window.removeEventListener('online', recover)
  }, [failed])
  const image = cardImageUrl(src, highResolution)
  if (!image || failed === image) return <div className={`missing-image ${className}`} role="img" aria-label={`${name}卡图未提供`}><ImageOff size={28} /><span>{name}</span><small>卡图暂无法载入</small></div>
  return <img className={`card-image ${className}`} src={image} alt={name} loading={eager ? 'eager' : 'lazy'} decoding="async" referrerPolicy="no-referrer" ref={node=>{if(node?.complete&&node.naturalWidth)onSettled?.(image,true)}} onLoad={()=>onSettled?.(image,true)} onError={() => {setFailed(image);onSettled?.(image,false)}} />
}
