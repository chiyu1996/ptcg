import { LANGUAGE_LABELS, money } from '../game/catalog'
import { cardRarityLabel, classifyPullCard } from '../game/pull-rates'
import type { Card } from '../game/types'
import { cardValue } from '../game/valuation'
import { displayName, displaySetName } from '../lib/locale'
import { CardBackSource } from './CardBackArtwork'
import { CardViewer3D } from './CardViewer3D'
import { PriceReferenceNote } from './PriceReferenceNote'

export function CardArtworkDetail({card}: {card: Card}) {
  return <div className="card-detail">
    <CardViewer3D card={card} condition={{ version: 1, defects: [] }}/>
    <div>
      <span className="card-meta">{LANGUAGE_LABELS[card.language]} · #{card.localId}</span>
      <h2>{displayName(card.name, card.language)}</h2>
      <p>{displaySetName(card.setName)}</p>
      <dl>
        <div><dt>卡号</dt><dd>{card.localId}</dd></div>
        <div><dt>稀有度</dt><dd>{cardRarityLabel(card)}{classifyPullCard(card).basis==='rarity'?'':'（推定）'}</dd></div>
        <div><dt>资料来源</dt><dd>{card.source}</dd></div>
        <div><dt>流通品相定价</dt><dd>{money(cardValue(card))}</dd></div>
      </dl>
      <PriceReferenceNote card={card}/>
      <CardBackSource card={card}/>
    </div>
  </div>
}
