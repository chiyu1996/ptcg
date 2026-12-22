import { useState } from 'react'
import { trainerSpriteFor } from '../game/trainer-roster'
import '../styles/components/trainer-sprites.css'

export function TrainerSpriteImage({visitorId,spriteId,className,framing='full'}:{visitorId:string;spriteId?:string;className?:string;framing?:'full'|'bust'|'avatar'}) {
  const sprite=trainerSpriteFor(visitorId,spriteId)
  const [failed,setFailed]=useState<string>()
  const src=framing==='avatar'?sprite.avatarSrc:sprite.src
  const fallback=framing==='avatar'?sprite.src:sprite.avatarSrc
  return <img className={className?'guest-portrait '+className:'guest-portrait'}
    src={failed===src?fallback:src} alt="" draggable={false}
    data-trainer-sprite={sprite.id} data-framing={framing} onError={()=>setFailed(src)}/>
}
