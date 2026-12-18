import { useMemo } from 'react'
import { cardRarityLabel, classifyPullCard, sealedPackRates, treasurePackRates, PULL_TIERS } from '../game/pull-rates'
import type { Card } from '../game/types'
import '../styles/components/pack-pull-rates.css'

const percent = (probability: number) => `${Number((probability * 100).toFixed(3))}%`

export function PackPullRates({ cards, size }: { cards: readonly Card[]; size: number }) {
  const rates = useMemo(() => sealedPackRates(cards, size), [cards, size])
  const treasure = useMemo(() => treasurePackRates(cards), [cards])
  return <section className="pack-pull-rates" aria-label="当前卡包概率说明">
    <div className="pull-rates-facts">
      <div><span>普通包 · 普通位</span><strong>{rates.ordinarySlots}<small> 张</small></strong></div>
      <div><span>普通包 · 稀有位</span><strong>{rates.rareSlots}<small> 张</small></strong></div>
      <div className="pull-rates-treasure"><span>宝藏包概率</span><strong>{percent(treasure.chance)}</strong></div>
    </div>
    <div className="pull-rates-content">
      <table aria-label="当前卡包游戏稀有度概率">
        <thead><tr><th scope="col">游戏档位</th><th scope="col">条目</th><th scope="col">普通位</th><th scope="col">稀有位</th><th scope="col">宝藏位</th></tr></thead>
        <tbody>{rates.tiers.map(t => <tr key={t.id} data-tier={t.id} className={t.cards.length ? '' : 'pull-tier-unavailable'}>
          <th scope="row"><span className="pull-tier-name"><i />{t.label}</span><small>{t.codes}</small></th>
          <td>{t.cards.length}</td><td>{t.cards.length ? percent(t.probability) : '—'}</td><td>{t.cards.length ? percent(t.rareProbability) : '—'}</td><td>{t.cards.length ? percent(treasure.tiers.find(tier => tier.id === t.id)!.treasureProbability) : '—'}</td>
        </tr>)}</tbody>
      </table>
      {!treasure.chance ? <p className="pull-rates-inferred">当前卡池无宝藏档卡牌。</p> : null}
      {rates.fallback ? <p className="pull-rates-inferred">稀有位采用本卡池最高档。</p> : null}
      {rates.inferredCount ? <p className="pull-rates-inferred">{rates.inferredCount} 张卡使用推定档位。</p> : null}
    </div>
  </section>
}

export function PullTierBadge({ card }: { card: Card }) {
  const classification = classifyPullCard(card)
  const tier = PULL_TIERS.find(t => t.id === classification.tier)!
  const inferred = classification.basis !== 'rarity'
  return <span className="pull-tier-badge" data-tier={tier.id} title={inferred ? '来源未提供可识别稀有度，此为按系列编号或卡名推定的游戏档位；无法判断时归普通档。' : `来源稀有度：${cardRarityLabel(card)}`}>
    {cardRarityLabel(card)}
  </span>
}
