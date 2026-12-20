import { useState } from 'react'
import { trainerSpriteFor } from '../game/trainer-roster'

/** Guests have pre-cropped art. Legacy full-body NPC sprites still need a viewport. */
export function TrainerSpriteImage({visitorId,spriteId,className,framing='full'}:{visitorId:string;spriteId?:string;className?:string;framing?:'full'|'bust'|'avatar'}) {
  const original=trainerSpriteFor(visitorId,spriteId)
  const [failed,setFailed]=useState<string[]>([])
  const sprite=failed.includes(original.id)?trainerSpriteFor(visitorId,'rowan'):original
  if('avatarSrc' in sprite)return <img className={className?'guest-portrait '+className:'guest-portrait'}
    src={framing==='avatar'?sprite.avatarSrc:sprite.src} alt="" draggable={false}
    data-trainer-sprite={sprite.id} data-framing={framing} onError={()=>setFailed(ids=>ids.concat(sprite.id))}/>
  const [x,y,w,h]=sprite.bounds
  const visibleHeight=framing==='bust'?Math.round(h*.62):h
  return <svg viewBox={`${x} ${y} ${w} ${visibleHeight}`} className={className} aria-hidden="true" data-trainer-sprite={original.id} data-framing={framing} preserveAspectRatio="xMidYMax meet">
    {failed.includes(sprite.id)?<g transform={`translate(${x} ${y}) scale(${w/32} ${h/40})`} fill="#3d5545" shapeRendering="crispEdges"><path d="M10 2h12v3h3v14h-3v4H10v-4H7V5h3zm1 23h10v3h5v8h-5v4h-6v-9h-2v9H7v-4H3v-8h8z"/><path d="M11 10h3v3h-3m7-3h3v3h-3" fill="#fff2c8"/></g>:<image href={sprite.src} width={sprite.width} height={sprite.height} imageRendering="pixelated" onError={()=>setFailed(ids=>ids.includes(sprite.id)?ids:[...ids,sprite.id])}/>}
  </svg>
}
