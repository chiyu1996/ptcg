import { useEffect, useId, useRef, useState } from 'react'
import { WindowView } from './WindowHost'
import { useWindowActive, useWindowNavigation } from '../hooks/useWindow'
import { ScanSearch, X } from './PixelIcons'
import { ConditionCard } from './ConditionCard'
import { TearablePacket } from './PackOpening'
import { OpeningSky } from './PackReveal'
import { extractionDuration } from '../lib/pack-reveal'
import { usePackSounds } from '../hooks/usePackSounds'
import { money } from '../game/catalog'
import { cardRarityLabel, classifyPullCard, TREASURE_TIERS } from '../game/pull-rates'
import { displayName } from '../lib/locale'
import type { BlindRank, OwnedCard } from '../game/types'
import '../styles/components/pack-light.css'
import '../styles/components/lucky-reveal.css'

export function BlackFoil({ agency }: { agency: OwnedCard['gradingAgency'] }) {
  return <div className="bag-foil">
    <i className="bag-crimp"/>
    <div className="bag-stamp">
      <strong>{agency}</strong>
      <b>10</b>
      <small>GEM MINT</small>
    </div>
    <i className="bag-crimp"/>
  </div>
}

interface RevealProps {
  card: OwnedCard
  jackpot: boolean
  rank: BlindRank
  arrival?: { x: number; y: number; width: number }
  replay?: boolean
  close: () => void
  detail: () => void
}

const rankLights = { 1:'prism', 2:'gold', 3:'violet', 4:'violet', 5:'blue', 6:'blue', 7:'white' } as const
type RevealPhase = 'sealed'|'extracting'|'back'|'flipping'|'revealed'

export function BoxReveal({ card, jackpot, rank, arrival, replay, close, detail }: RevealProps) {
  const { closeAll } = useWindowNavigation()
  const origin = useRef(replay ? undefined : arrival).current
  const title = useId()
  const visible = useWindowActive(title)
  const sounds = usePackSounds({turnSeconds:.72})
  const [phase, setPhase] = useState<RevealPhase>(replay ? 'revealed' : 'sealed')
  const [torn, setTorn] = useState(false)
  const revealed = phase === 'revealed'
  const opened = phase !== 'sealed'
  const lit = torn || opened
  const treasure = opened && rank === 1
  const label = '一二三四五六七'[rank - 1] + '等奖'
  function animateArrival(d: HTMLDialogElement) {
    const packet = d.querySelector<HTMLElement>('.foil-packet')
    if (packet && origin && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      // Measure after entering the view so the bag starts at the machine's outlet.
      const rect = packet.getBoundingClientRect()
      if (rect.width && origin.width > 0) {
        packet.style.setProperty('--from-x', `${origin.x - rect.left - rect.width / 2}px`)
        packet.style.setProperty('--from-y', `${origin.y - rect.top - rect.height / 2}px`)
        packet.style.setProperty('--from-size', String(origin.width / rect.width))
        d.dataset.arrival = 'true'
      }
    }
  }
  useEffect(() => {
    if (!visible || phase === 'sealed' || phase === 'revealed') return
    function playTurn() {
      if (jackpot) sounds.current?.prize(rank === 1)
      else sounds.current?.turnCard(TREASURE_TIERS.includes(classifyPullCard(card).tier) ? 1 : 0)
    }
    const duration = extractionDuration(treasure)
    if (!duration) {
      if (phase !== 'flipping') playTurn()
      setPhase('revealed')
      return
    }
    // Let the intact holder settle before turning. The last timeout also
    // completes the reveal if the browser cancels the CSS animation.
    const timer = phase === 'extracting' ? window.setTimeout(()=>setPhase('back'),duration)
      : phase === 'back' ? window.setTimeout(()=>{
          playTurn()
          setPhase('flipping')
        },450)
      : window.setTimeout(()=>setPhase('revealed'),850)
    return () => window.clearTimeout(timer)
  }, [phase, treasure, jackpot, rank, card, sounds, visible])

  const open = () => {
    if (rank === 1) sounds.current?.treasure()
    setPhase('extracting')
  }
  const resume = () => sounds.current?.resume()
  const skipOrClose = () => revealed ? close() : setPhase('revealed')
  return <WindowView className={`box-reveal-dialog bag-reveal${revealed?' is-revealed':''}${lit?' holo-theater':''}`}
    data={{treasure, light:lit ? rankLights[rank] : undefined, revealPhase:phase}} labelledBy={title}
    onEnter={animateArrival} onGesture={resume} onBack={skipOrClose} onBackdrop={revealed?close:undefined}>
    {revealed && <button className="box-reveal-close" aria-label="关闭福袋结果" title="关闭并回到柜台" onClick={closeAll}><X size={25}/></button>}
    <header className="box-reveal-heading">
      <span>{card.gradingAgency} · 10 分福袋</span>
      <h2 id={title} aria-live="polite">{revealed ? jackpot ? `恭喜抽中${label}！` : label : opened ? '福袋揭晓' : '拆开福袋'}</h2>
    </header>
    {opened && <OpeningSky treasure={treasure}/>}
    {(phase==='sealed'||phase==='extracting') &&
      <TearablePacket artwork={<BlackFoil agency={card.gradingAgency}/>} card={card}
        extracting={phase==='extracting'} open={open} onTear={progress=>{
          if(!torn && progress>0)setTorn(true)
          sounds.current?.tear(progress)
        }}/>}
    {!revealed && <div className="bag-tear-actions">
      {!opened && <button className="night-action" onClick={()=>{sounds.current?.tear(1);open()}}>拆开福袋</button>}
      <button className="night-text" onClick={skipOrClose}>跳过动画</button>
    </div>}
    {opened && <>
      <div className="box-reveal-theater" aria-hidden="true">
        <div className="box-reveal-prize">
          <div className="bag-slab" onAnimationEnd={event=>{
            if(event.animationName==='bag-flip' && phase==='flipping')setPhase('revealed')
          }}>
            {!revealed && <div className="bag-slab-back"><ConditionCard card={card} face="back"/></div>}
            <div className="bag-slab-front"><ConditionCard card={card} eager highResolution/></div>
          </div>
        </div>
      </div>
      <div className="box-reveal-result" aria-live="polite" inert={!revealed}>
        <h3>{displayName(card.name,card.language)}</h3>
        <p>{card.setId} · #{card.localId} · {cardRarityLabel(card)} · {card.gradingAgency} 10</p>
        <strong className="box-reveal-price">{money(card.value)}</strong>
        <div className="box-reveal-actions">
          <button className="night-inspect" onClick={detail}><ScanSearch size={17}/>高清鉴赏</button>
          <button className="night-action" onClick={close}>收好卡牌</button>
        </div>
      </div>
    </>}
  </WindowView>
}
