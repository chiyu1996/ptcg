import type { Card } from '../game/types'
import { chineseCardName } from '../lib/card-names'

export function ChineseNameNote({ card, showMissing = false }: { card: Pick<Card, 'name' | 'language'>; showMissing?: boolean }) {
  if (card.language !== 'ja') return null
  const name = chineseCardName(card)
  if (!name && !showMissing) return null
  return <small className={`chinese-name-note ${name ? '' : 'is-missing'}`} title="中文卡名">{name ?? '中文名待补充'}</small>
}
