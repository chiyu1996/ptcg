import { useState } from 'react'
import { Modal } from './Modal'
import { TrendChart } from './TrendChart'

import { ConditionCard } from './ConditionCard'
import { cardPriceSeries } from '../game/finance'
import { marketEvents, marketValue } from '../game/business'
import { money } from '../game/catalog'
import { displayName, simplifiedChinese } from '../lib/locale'
import type { GameState, OwnedCard } from '../game/types'
import { PriceReferenceNote } from './PriceReferenceNote'

export function CardPriceHistory({card,state,onClose}:{card:OwnedCard;state:GameState;onClose:()=>void}) {
  const [range,setRange]=useState(30),all=cardPriceSeries(card,state),points=all.filter(p=>range===0||p.day>state.day-range)
  const events=marketEvents(card,state),first=points[0]?.value??card.value,change=marketValue(card,state)-first
  return <Modal title="单卡价格走势" onClose={onClose} wide>
    <div className="card-price-heading"><div className="card-price-thumbnail"><ConditionCard card={card}/></div><div><span>{card.setId} · #{card.localId}{card.gradingAgency?` · ${card.gradingAgency} ${card.grade} 分`:''}</span><h3>{displayName(card.name,card.language)}</h3><strong>{money(marketValue(card,state))}</strong><small className={change<0?'finance-loss':'finance-gain'}>较区间首日 {change>0?'+':change<0?'−':''}{money(Math.abs(change))}</small></div></div>
    <div className="card-price-controls"><span>店内估值</span><div className="finance-range" aria-label="单卡价格范围">{[{n:7,label:'近 7 天'},{n:30,label:'近 30 天'},{n:0,label:'全部'}].map(r=><button key={r.n} aria-pressed={range===r.n} onClick={()=>setRange(r.n)}>{r.label}</button>)}</div></div>
    <TrendChart points={points} label="单卡价格走势"/>
    <PriceReferenceNote card={card}/>
    {events.length ? <div className="card-market-influences">
      <strong>行情事件</strong>
      {events.map(e => <div key={e.id}>
        <p>
          <span>{simplifiedChinese(e.title)} · {simplifiedChinese(e.target.label)}</span>
          <b className={e.multiplier < 1 ? 'finance-loss' : 'finance-gain'}>{e.multiplier > 1 ? '+' : ''}{Math.round((e.multiplier - 1) * 100)}%</b>
          <small>至第 {e.endDay} 天</small>
        </p>
        <p>{simplifiedChinese(e.description)}</p>
      </div>)}
    </div> : null}
  </Modal>
}
