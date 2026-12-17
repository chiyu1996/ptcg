import type { CSSProperties } from 'react'
import type { PullTierId } from '../game/pull-rates'

const SPARKS = [[-1, -.2], [-.7, -.8], [0, -1], [.7, -.8], [1, -.2], [.9, .65], [.3, 1], [-.5, .9], [-.9, .5], [.5, -.4], [-.4, -.5], [.2, .6]] as const

/** Fixed particle paths keep animation entirely in CSS, without render-loop state. */
export function OpeningEffects({ tier }: { tier: PullTierId }) {
  if (tier === 'common' || tier === 'rare') return null
  const count = tier === 'double' ? 4 : tier === 'art' || tier === 'super' ? 8 : 12
  return <span className="card-reveal-fx" aria-hidden="true">
    <span className="reveal-halo" />
    {SPARKS.slice(0, count).map(([x,y],i) => <i key={i} style={{ '--spark-x': `${x * 88}px`, '--spark-y': `${y * 120}px`, '--spark-turn': `${i * 47}deg`, '--spark-delay': `${i * 16}ms` } as CSSProperties} />)}
  </span>
}
