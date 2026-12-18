import { ShieldCheck } from './PixelIcons'
import { TrainerPortrait } from './TrainerPortrait'
import type { CounterCustomer } from '../game/types'
import '../styles/components/counterfeit-encounter.css'

export function PoliceResponse({guest}:{guest:CounterCustomer}) {
  return <div className="police-response" role="img" aria-label="警察到场，带走售假卖家">
    <div className="police-escort-seller" aria-hidden="true"><TrainerPortrait visitorId={guest.id} spriteId={guest.trainerSprite}/></div>
    <img className="police-officer" src="/characters/police-officer.png" alt=""/>
    <div className="police-case-stamp"><ShieldCheck size={18}/><strong>售假事件已处理</strong><small>卖家已被警方带走</small></div>
  </div>
}
