import { useCardImageRequest } from '../hooks/useCardImageRequest'
import { cardImageSources } from '../lib/card-image'
import { ImageOff } from './PixelIcons'

type CardImageProps = { src?: string; name: string; className?: string; eager?: boolean; highResolution?: boolean; onSettled?: (src:string, success:boolean)=>void }
export function CardImage(props: CardImageProps) {
  const sources = cardImageSources(props.src, props.highResolution)
  return <CardImageRequest key={sources[0]} {...props} sources={sources}/>
}

function CardImageRequest({ sources, name, className = '', eager = false, onSettled }: CardImageProps & { sources: string[] }) {
  const { url, failed, last, fail } = useCardImageRequest(sources)
  if (!url || failed) return <div className={`missing-image ${className}`} role="img" aria-label={`${name}卡图暂无法载入`}><ImageOff size={28} /><span>{name}</span><small>卡图暂无法载入</small></div>
  return <img key={url} className={`card-image ${className}`} src={url} alt={name} loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : 'auto'} decoding="async" referrerPolicy="no-referrer"
    ref={node=>{if(node?.complete&&node.naturalWidth)onSettled?.(sources[0],true)}}
    onLoad={()=>onSettled?.(sources[0],true)}
    onError={() => {fail(); if (last) onSettled?.(sources[0],false)}} />
}
