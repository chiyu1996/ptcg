import { money } from '../game/catalog'
import { adjustCounterQuote } from '../game/counter-pricing'
import '../styles/components/counter-quote-tools.css'

export function CounterQuoteTools({ value, change, recommendation, disabled }: {
  value: number
  change: (price: number) => void
  recommendation: { price: number; basis: string }
  disabled: boolean
}) {
  return <div className="counter-quote-tools" role="group" aria-label="售价快捷调整">
    <button type="button" disabled={disabled} onClick={() => change(adjustCounterQuote(value, 10))}>+10%</button>
    <button type="button" disabled={disabled} onClick={() => change(adjustCounterQuote(value, -10))}>−10%</button>
    <button className="recommended-quote" type="button" disabled={disabled} aria-label={`采用推荐售价 ${money(recommendation.price)}`} title={recommendation.basis} onClick={() => change(recommendation.price)}><span>推荐售价</span><strong>{money(recommendation.price)}</strong></button>
  </div>
}
