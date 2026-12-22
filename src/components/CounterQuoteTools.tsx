import { money } from '../game/catalog'
import { adjustCounterQuote } from '../game/counter-pricing'
import '../styles/components/counter-quote-tools.css'

export function CounterQuoteTools({ value, change, recommendation, disabled }: {
  value: number
  change: (price: number) => void
  recommendation?: { price: number; basis: string }
  disabled: boolean
}) {
  return <div className="counter-quote-tools" role="group" aria-label="售价快捷调整">
    <button type="button" disabled={disabled} onClick={() => change(adjustCounterQuote(value, 10))}>+10%</button>
    <button type="button" disabled={disabled} onClick={() => change(adjustCounterQuote(value, -10))}>−10%</button>
    <button className="recommended-quote" type="button" disabled={disabled||!recommendation}
      aria-label={recommendation?`采用推荐售价 ${money(recommendation.price)}`:'未验品，放大检查后可采用推荐售价'}
      title={recommendation?.basis??'点击放大检查，查看卡牌正反面后获取推荐售价'}
      onClick={() => recommendation && change(recommendation.price)}>
      <span>推荐售价</span><strong>{recommendation?money(recommendation.price):'？'}</strong>
    </button>
  </div>
}
