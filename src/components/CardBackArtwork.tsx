import { useState } from 'react'
import type { Card, OwnedCard } from '../game/types'
import { printClue } from '../game/authenticity'
import { cardBackFor } from '../lib/card-back'
import { isToyRuntime } from '../lib/platform'

export function CardBackArtwork({ card }: { card: Pick<Card, 'language' | 'setId'> & Partial<Pick<OwnedCard,'uid'|'authenticity'|'forgeTier'>> }) {
  const clue=printClue(card,'back')
  const back = cardBackFor(clue==='wrong-back'?{language:card.language==='ja'?'zh-tw':'ja',setId:'SV1a'}:card)
  const orientation=clue==='mirrored-back'||clue==='inverted-back'?clue:''
  const [failed, setFailed] = useState<string>()
  const image = failed === back.image ? back.fallback : back.image
  if (image) return <img className={`card-image authentic-card-back ${orientation}`} src={image} alt={back.label} decoding="async" draggable={false} onError={() => setFailed(back.image)} />
  return <div className="simulated-card-back" role="img" aria-label="游戏示意卡背"><div className="back-inner"><span>PTCG</span><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="32" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M18 50h64M29 28q21-22 42 0M29 72q21 22 42 0" fill="none" stroke="currentColor" strokeWidth="1.5" /><circle cx="50" cy="50" r="10" fill="#243c37" stroke="currentColor" strokeWidth="2" /></svg><small>SIMULATED CARD BACK</small></div></div>
}

export function CardBackSource({ card }: { card: Pick<Card, 'language' | 'setId'> }) {
  const back = cardBackFor(card)
  return <p className="card-back-source">{back.source&&!isToyRuntime() ? <a href={back.source} target="_blank" rel="noreferrer" aria-label={`${back.label}图像来源`}>{back.label} ↗</a> : back.label}</p>
}
