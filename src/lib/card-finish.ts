import { priceVariant, type PriceVariant } from '../game/market-data'
import { cardRarityLabel } from '../game/pull-rates'
import type { Card } from '../game/types'

/** Ball patterns are already in the artwork. Only add the light from the base print. */
export function cardFinish(card: Card & { variant?: PriceVariant }) {
  const code = cardRarityLabel(card).replace(/档$/, '')
  if ((card.variant ?? priceVariant(code)) === 'mirror') return 'silver'

  switch (code) {
    case 'MUR': return 'mega-gold'
    case 'UR': return 'gold'
    case 'HR': case 'A': return 'rainbow'
    case 'SAR': return 'prismatic'
    case 'SR': case 'CSR': return 'etched'
    case 'S': case 'SSR': case 'K': return 'shiny'
    case 'ACE': return 'magenta'
    case 'AR': case 'CHR': return 'satin'
    case 'R': case 'TR': return 'silver'
    default: return 'plain'
  }
}
