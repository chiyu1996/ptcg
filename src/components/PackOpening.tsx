import { useLayoutEffect, useRef } from 'react'
import type { CSSProperties, PointerEvent } from 'react'
import { ArrowRight } from './PixelIcons'
import { PackArt } from './PackArt'
import { CardBackArtwork } from './CardBackArtwork'
import type { OpeningSession } from './PackReveal'
import { displaySetName } from '../lib/locale'
import { createTearPath, TEAR_SEGMENTS } from './pack-tear'

type Tear = {
  direction: 1 | -1
  path: ReturnType<typeof createTearPath>
  progress: number
  pull: number
}

function peel(packet: HTMLDivElement, tear: Tear, progress: number, pull: number) {
  const { direction, path } = tear
  const style = packet.style
  // The flap pivots at the crack tip. Vertical tension also changes its lift
  // when the hand is stationary along the seam.
  tear.pull = pull
  style.setProperty('--peel', `${direction * (8 + 9 * Math.max(progress, tear.progress) + 6 * pull)}deg`)
  if (progress <= tear.progress) return
  tear.progress = progress
  path.advance(progress, pull)

  const x = (t: number) => `${((direction === 1 ? t : 1 - t) * 100).toFixed(3)}%`
  const point = (t: number) => `${x(t)} ${path.height(t).toFixed(3)}%`
  const edge = []
  for (let i = 0; i < progress * TEAR_SEGMENTS; i++) edge.push(point(i / TEAR_SEGMENTS))
  edge.push(point(progress))

  // Both layers share the same fracture. Keep the untouched end in one piece.
  const fold = x(progress - Math.min(.07, progress * .4, 1 - progress))
  const boundary = `${edge.join(',')},${fold} 0%`
  packet.dataset.direction = direction === 1 ? 'right' : 'left'
  style.setProperty('--body', `polygon(${boundary},${x(1)} 0%,${x(1)} 100%,${x(0)} 100%)`)
  style.setProperty('--flap', `polygon(${boundary},${x(0)} 0%)`)
  style.setProperty('--progress', String(progress))
  style.setProperty('--cut', x(progress))
  style.setProperty('--tip', `${path.height(progress)}%`)
}

const seamRays = Array.from({ length: 13 }, (_, i) => ({
  left: `${3 + i * 7.6}%`,
  '--slant': `${(i - 6) * 6 + (i % 3) * 5}deg`,
  '--reach': `${55 + (i * 37) % 80}%`,
  animationDelay: `-${i * 137}ms`,
} as CSSProperties))

const speedLines = Array.from({ length: 32 }, (_, i) => ({
  '--direction': `${i * 137.5}deg`,
  '--lag': `${(i % 5) * 28}ms`,
  '--length': `${5 + (i * 17) % 12}vmax`,
} as CSSProperties))

export function PackOpening({ session, card, extracting, open }: {
  session: OpeningSession
  card: OpeningSession['cards'][number]
  extracting: boolean
  open: () => void
}) {
  const packet = useRef<HTMLDivElement>(null)
  const tear = useRef<Tear | null>(null)
  const drag = useRef<{
    id: number; direction: 1 | -1; x: number; y: number; width: number
    remaining: number; start: number; pull: number
  } | null>(null)

  // The open button can finish a partially torn pack, too.
  useLayoutEffect(() => {
    if (!extracting || !packet.current) return
    const current = tear.current ??= { direction: 1, progress: 0, pull: 0, path: createTearPath() }
    peel(packet.current, current, 1, current.pull)
  }, [extracting])

  function gripSeam(event: PointerEvent<HTMLDivElement>) {
    if (extracting || drag.current || event.button !== 0) return
    const { left, width } = event.currentTarget.getBoundingClientRect()
    const position = (event.clientX - left) / width
    const current = tear.current
    const direction = current?.direction ?? (position < .5 ? 1 : -1)
    const start = current?.progress ?? 0
    const fromEdge = direction === 1 ? position : 1 - position
    if (Math.abs(fromEdge - start) > .16) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = {
      id: event.pointerId, direction, x: event.clientX, y: event.clientY, width,
      remaining: Math.max(6, (1 - fromEdge) * width), start, pull: current?.pull ?? 0,
    }
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const grip = drag.current
    if (!grip || event.pointerId !== grip.id || extracting) return
    const distance = (event.clientX - grip.x) * grip.direction
    if (!tear.current && distance < 3) return
    const current = tear.current ??= { direction: grip.direction, progress: 0, pull: 0, path: createTearPath() }
    const pull = Math.max(-1, Math.min(1, grip.pull + (grip.y - event.clientY) / (grip.width * .23)))
    const position = grip.start + (1 - grip.start) * distance / grip.remaining
    const next = position >= .97 ? 1 : position
    peel(packet.current!, current, next, pull)
    if (next === 1) {
      release(event)
      open()
    }
  }
  function release(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return
    drag.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  }
  const artwork = <PackArt image={session.image} setId={card.setId} name={displaySetName(session.name)}/>
  return <div className="foil-stage">
    <div className="foil-packet" data-open={extracting} ref={packet}>
      <div className="foil-contents" aria-hidden="true"><i/><CardBackArtwork card={card}/></div>
      {extracting && <div className="foil-ribbons" aria-hidden="true">{['#f7dc88','#f695a8','#c995ee','#9bd9ff','#9de5c5','#ffde96','#efaccf'].map((c,i)=><i key={c} style={{'--n':i,'--ribbon':c} as CSSProperties}/>)}</div>}
      <div className="foil-body" aria-hidden="true">{artwork}</div>
      <div className="foil-strip" aria-hidden="true">{artwork}</div>
      <div className="foil-slit" aria-hidden="true"/>
      <div className="foil-leak" aria-hidden="true">
        <div className="foil-shafts">{seamRays.map((style, i) => <i key={i} style={style}/>)}</div>
        <div className="foil-hotspot"/>
      </div>
      <div className="foil-seam" role="group" aria-label="从卡包上沿任一端沿虚线撕开" onPointerDown={gripSeam}
        onPointerMove={move} onPointerUp={event => { move(event); release(event) }} onPointerCancel={release} onLostPointerCapture={release}>
        <i/><span><ArrowRight size={16}/></span><span><ArrowRight size={16}/></span>
      </div>
    </div>
    {extracting && <div className="foil-burst" aria-hidden="true">
      <div className="burst-corona"/>
      <div className="burst-core"/>
      <div className="burst-cross"/>
      <div className="burst-wave"/>
      <div className="burst-wave burst-echo"/>
      {speedLines.map((style, i) => <i key={i} style={style}/>)}
    </div>}
  </div>
}
