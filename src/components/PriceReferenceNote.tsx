import type { Card, OwnedCard } from '../game/types'
import { useRef, useState } from 'react'
import { useWindowBack } from '../hooks/useWindow'
import { priceReference } from '../game/market-prices'
import { money } from '../game/catalog'
import { GEM_PREMIUM } from '../game/agency-pricing'
import { cardValue, gradedCardValue } from '../game/valuation'
import { cardRarityLabel } from '../game/pull-rates'
import { hasCardEstimate } from '../game/counter-pricing'
import '../styles/components/price-reference.css'

export function PriceBasis({card}:{card:Card}) {
  const ref=priceReference(card)
  return ref.popularityMultiplier>1?<small className="price-basis" data-price-basis="rarity" title="人气溢价">×{ref.popularityMultiplier}</small>:null
}
export function PriceReferenceNote({card,current}:{card:Card;current?:number}) {
  const ref = priceReference(card), {grade,gradingAgency:agency='CCIC'} = card as OwnedCard
  const [expanded,expand]=useState(false)
  const trigger=useRef<HTMLButtonElement>(null)
  useWindowBack(expanded?()=>{expand(false);trigger.current?.focus()}:undefined,{showButton:false})
  return <div className="price-reference">
    <button ref={trigger} type="button" aria-label="估值明细" aria-expanded={expanded} onClick={()=>expand(!expanded)}>估值明细</button>
    {expanded && <dl className="price-reference-body">
      <div><dt>稀有度基础价</dt><dd>{cardRarityLabel(card)}{ref.tierBasis==='rarity'?'':'（推定）'} · {money(ref.basePrice)}</dd></div>
      {ref.seriesMultiplier>1&&<div><dt>{card.setId} 系列收藏加成</dt><dd>×{ref.seriesMultiplier}</dd></div>}
      {ref.subjectFactors.map(({label,multiplier})=><div key={label}><dt>{label}</dt><dd>×{multiplier}</dd></div>)}
      {ref.popularityMultiplier > 1 && <div><dt>{ref.popularPokemon.join('、')}</dt><dd>×{ref.popularityMultiplier}</dd></div>}
      <div><dt>未评级定价</dt><dd>{money(cardValue(card))}</dd></div>
      {grade!==undefined&&grade>9&&<div><dt>{agency} 满分溢价系数</dt><dd>{GEM_PREMIUM[agency]*100}%</dd></div>}
      {grade===9.5&&<div><dt>9.5 分估值方式</dt><dd>9 分与 10 分均价</dd></div>}
      {grade!==undefined&&<div><dt>{agency} {grade} 分估值</dt><dd>{money(gradedCardValue(card,grade,agency))}</dd></div>}
      {current!==undefined&&<div><dt>{'uid' in card&&!hasCardEstimate(card as OwnedCard)?'裸卡行情（未验品）':'品相与行情调整后'}</dt><dd>{money(current)}</dd></div>}
    </dl>}
  </div>
}
