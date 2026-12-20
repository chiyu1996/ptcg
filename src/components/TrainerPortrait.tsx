import type { CSSProperties } from 'react'
import { trainerSpriteFor } from '../game/trainer-roster'
import { TrainerSpriteImage } from './TrainerSpriteImage'
import '../styles/components/trainer-sprites.css'

export function TrainerPortrait({visitorId,spriteId,happy=false}:{visitorId:string;spriteId?:string;happy?:boolean}) {
  const p=trainerSpriteFor(visitorId,spriteId)
  const style='bounds' in p?{'--sprite-width':`${p.bounds[2]}px`,'--sprite-height':`${p.bounds[3]}px`} as CSSProperties:undefined
  return <div className={`trainer-portrait pixel-portrait${happy?' is-happy':''}`} style={style} role="img" aria-label="正面站立的像素训练家顾客" data-art-style="trainer-pixel" data-pose={p.pose} data-portrait-id={p.id}>
    <TrainerSpriteImage visitorId={visitorId} spriteId={spriteId} framing="bust"/>
    {happy?<span className="trainer-trade-spark" aria-hidden="true">✦</span>:null}
  </div>
}
