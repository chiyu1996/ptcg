import { TrainerSpriteImage } from './TrainerSpriteImage'
import '../styles/components/trainer-sprites.css'

export function CustomerAvatar({visitorId,spriteId,bag=false}:{visitorId:string;spriteId?:string;bag?:boolean}) {
  return <div className="trainer-sprite local-trainer-avatar" title="像素训练家来客" data-carrying-cards={bag||undefined}>
    <TrainerSpriteImage visitorId={visitorId} spriteId={spriteId} className="customer-avatar pixel-trainer" framing="avatar"/>
  </div>
}
