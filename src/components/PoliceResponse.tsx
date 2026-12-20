import { TrainerPortrait } from './TrainerPortrait'
import type { CounterCustomer } from '../game/types'
import '../styles/components/counterfeit-encounter.css'

export function PoliceResponse({guest}:{guest:CounterCustomer}) {
  return <div className="police-response" role="img" aria-label="两名警察到场，带走售假卖家">
    <div className="police-escort" aria-hidden="true">
      <img className="police-officer police-left" src="/characters/police/left.png" alt=""/>
      <img className="police-officer police-right" src="/characters/police/right.png" alt=""/>
      <TrainerPortrait visitorId={guest.id} spriteId={guest.trainerSprite}/>
    </div>
  </div>
}
