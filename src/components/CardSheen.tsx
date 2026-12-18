import type { Card } from '../game/types'
import { cardFinish } from '../lib/card-finish'
import '../styles/components/card-sheen.css'

export function CardSheen({ card, back = false }: { card: Card; back?: boolean }) {
  return <span className="card-3d-sheen" data-finish={back ? 'plain' : cardFinish(card)} aria-hidden="true"/>
}
