import type { Card, OwnedCard } from '../game/types'
import { priceReference } from '../game/market-prices'
import { money } from '../game/catalog'
import { perfectGradeFloor } from '../game/agency-pricing'
import { cardValue, gradedCardValue } from '../game/valuation'
import { cardRarityLabel } from '../game/pull-rates'
import './price-reference.css'

export function PriceBasis({card}:{card:Card}) {
  const ref=priceReference(card)
  return ref.popularityMultiplier>1?<small className="price-basis" data-price-basis="rarity" title="人气溢价">×{ref.popularityMultiplier}</small>:null
}
export function PriceReferenceNote({card,current}:{card:Card;current?:number}) {
  const ref = priceReference(card), grade = (card as OwnedCard).grade
  return <span className="valuation-tip"><button aria-label="估值明细" type="button">?</button>
    <dl role="tooltip" className="price-reference-body">
      <div><dt>稀有度基础价</dt><dd>{cardRarityLabel(card)} · {money(ref.basePrice)}</dd></div>
      {ref.seriesMultiplier>1&&<div><dt>{card.setId} 系列收藏加成</dt><dd>×{ref.seriesMultiplier}</dd></div>}
      {ref.popularityMultiplier > 1 && <div><dt>{ref.popularPokemon.join('、')}</dt><dd>×{ref.popularityMultiplier}</dd></div>}
      <div><dt>未评级定价</dt><dd>{money(cardValue(card))}</dd></div>
      {grade && <><div><dt>{(card as OwnedCard).gradingAgency??'CCIC'} {grade} 分估值</dt><dd>{money(gradedCardValue(card,grade,(card as OwnedCard).gradingAgency))}</dd></div>{grade===10&&<div><dt>机构满分起价</dt><dd>{money(perfectGradeFloor((card as OwnedCard).gradingAgency??'CCIC'))}</dd></div>}</>}
      {current!==undefined&&<div><dt>品相与行情调整后</dt><dd>{money(current)}</dd></div>}
    </dl>
  </span>
}
