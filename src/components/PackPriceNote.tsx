import { PACK_FX_DATE, PACK_JPY_CNY, PACK_PRICE_CHECKED, PACK_USD_CNY, packPriceReference } from '../game/pack-price-reference'
import type { Language } from '../game/types'

export function PackPriceNote({ setId, language }: { setId?: string; language?: Language }) {
  const reference = packPriceReference(setId, language)
  return <details className="pack-price-reference">
    <summary>{reference.collector ? '老包价格依据与溢价说明' : '卡包价格依据'}</summary>
    <p>本店日版卡包进货价与参考售价为游戏估算。{reference.estimated ? '当前版本缺少已核实的独立零售报价。' : ''}发行建议价与当前转售价格不同，进阶解锁费另计。</p>
    {reference.matching.map(a => <p key={a.url}><a href={a.url} target="_blank" rel="noreferrer">{a.label} ↗</a>：{a.currency === 'USD' ? `US$${a.amount.toFixed(2)}` : `${a.amount}${a.currency === 'JPY' ? ' 日元' : ' 新台币'}`}{a.currency !== 'TWD' ? `，约 ¥${(a.amount * (a.currency === 'JPY' ? PACK_JPY_CNY : PACK_USD_CNY)).toFixed(2)}` : ''} / 单包。{a.basis === 'market' ? '海外市场快照 2026-10-23，非国内实时成交价。' : `官方发行建议价，核对于 ${PACK_PRICE_CHECKED}。`}</p>)}
    {!reference.matching.length ? <p>暂缺可核实的独立单包报价，采用明确的游戏估算；不以解锁等级倍增单包价格。</p> : null}
    {reference.matching.some(a => a.currency !== 'TWD') ? <small>折算汇率日期 {PACK_FX_DATE}，未计运费、税费和跨市场价差。</small> : null}
  </details>
}
