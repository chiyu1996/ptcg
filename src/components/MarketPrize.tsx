import { ConditionCard } from './ConditionCard'

import { cardRarityLabel } from '../game/pull-rates'
import { displayName } from '../lib/locale'
import { money } from '../game/catalog'
import type { OwnedCard } from '../game/types'

export function MarketPrize({card,detail,drawn=false,slab=false,value=card.value}:{card:OwnedCard;detail:(card:OwnedCard)=>void;drawn?:boolean;slab?:boolean;value?:number}) {
  return <button className={`night-prize-card${drawn?' is-drawn':''}${slab?' is-slab':''}`} onClick={()=>detail(card)} aria-label={`查看 ${displayName(card.name,card.language)}${drawn?' · 已抽出':''}`}>
    <span className="night-prize-art"><ConditionCard card={card}/>{drawn?<span className="night-drawn-stamp">已抽出</span>:null}</span>
    <strong title={displayName(card.name,card.language)}>{displayName(card.name,card.language)}</strong><small>{card.setId} · #{card.localId} · {cardRarityLabel(card)}</small>{slab?<span className="prize-grade">{card.gradingAgency} {card.grade}</span>:null}<b className="night-prize-value">{money(value)}</b>
  </button>
}
