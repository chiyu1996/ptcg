import type { Language } from './types'

export const PACK_PRICE_CHECKED = '2026-10-24'
export const PACK_FX_DATE = '2026-10-23'
export const PACK_JPY_CNY = .042519529
export const PACK_USD_CNY = 6.67320177

export interface PackPriceAnchor {
  label: string
  amount: number
  currency: 'JPY' | 'TWD' | 'USD'
  language: Language
  basis: 'release' | 'market'
  url: string
}

// Official release prices are not current resale prices; overseas quotes are not domestic offers.
export const PACK_PRICE_ANCHORS: Record<string, readonly PackPriceAnchor[]> = {
  SV8A: [
    { label: '日版官方发行价', amount: 550, currency: 'JPY', language: 'ja', basis: 'release', url: 'https://www.pokemon-card.com/products/sv/sv8a.html' },
    { label: '繁中官方发行价', amount: 159, currency: 'TWD', language: 'zh-tw', basis: 'release', url: 'https://asia.pokemon-card.com/tw/archive/special/card/sv8a/' },
  ],
  S12A: [{ label: '繁中官方发行价', amount: 159, currency: 'TWD', language: 'zh-tw', basis: 'release', url: 'https://asia.pokemon-card.com/tw/archive/special/card/s12a/' }],
  SV2A: [
    { label: '日版官方发行价', amount: 290, currency: 'JPY', language: 'ja', basis: 'release', url: 'https://www.pokemon-card.com/products/sv/sv2a.html' },
    { label: '繁中官方发行价', amount: 79, currency: 'TWD', language: 'zh-tw', basis: 'release', url: 'https://asia.pokemon-card.com/tw/archive/special/card/sv2a/' },
  ],
  SM11B: [{ label: '日版海外市场快照', amount: 38.99, currency: 'USD', language: 'ja', basis: 'market', url: 'https://www.tcgplayer.com/product/576956/pokemon-japan-sm11b-dream-league-dream-league-booster-pack' }],
  SM12A: [{ label: '日版海外市场快照', amount: 119.97, currency: 'USD', language: 'ja', basis: 'market', url: 'https://www.tcgplayer.com/product/576963/pokemon-japan-sm12a-tag-team-gx-tag-all-stars-tag-team-gx-tag-all-stars-booster-pack' }],
}

export function packPriceReference(setId?: string, language?: Language) {
  const anchors = PACK_PRICE_ANCHORS[setId?.toUpperCase() ?? ''] ?? []
  return { anchors, matching: anchors.filter(a => a.language === language), estimated: !anchors.some(a => a.language === language), collector: ['S6A', 'SM11B', 'SM12A'].includes(setId?.toUpperCase() ?? '') }
}
