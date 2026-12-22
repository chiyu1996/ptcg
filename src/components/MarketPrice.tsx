import { money } from '../game/catalog'
import type { cardQuoteDetails } from '../game/counter-pricing'
import '../styles/components/market-price.css'

export function MarketPrice({quote,unchecked=false}:{quote:ReturnType<typeof cardQuoteDetails>;unchecked?:boolean}) {
  const {base, price, multiplier} = quote
  const percent = Number((Math.abs(multiplier - 1) * 100).toFixed(1))
  const up = multiplier > 1
  if (unchecked) return <span className="market-price" data-trend={percent?(up?'up':'down'):undefined} title="未验品，检查卡牌正反面后可估价">
    <strong>？</strong>未验品
    {percent>0 && <span className="market-change">{up?'▲':'▼'}{percent}%</span>}
  </span>
  if (!percent) return <strong title="推荐售价">{money(price)}</strong>
  const change = (up ? '上涨' : '下跌') + percent + '%'
  const note = base === price ? '，取整后价格不变' : ''
  return <span className="market-price" data-trend={up?'up':'down'}
    title={`行情${change}${note}`} aria-label={`行情前 ${money(base)}，当前 ${money(price)}，${change}${note}`}>
    {base !== price && <span className="market-base">{money(base)} →</span>}
    <strong>{money(price)}</strong>
    <span className="market-change">{up?'▲':'▼'}{percent}%</span>
  </span>
}
