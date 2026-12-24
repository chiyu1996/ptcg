import { displayName } from '../lib/locale'
import { memo, useMemo, useState } from 'react'
import { conditionOf } from '../game/condition'
import { displayGrade, printClue } from '../game/authenticity'
import type { Card, CardAuthenticity, CardCondition, CardDefect, CardFace, OwnedCard } from '../game/types'
import { CardImage } from './CardImage'
import { useCardImageRequest } from '../hooks/useCardImageRequest'
import { cardImageSources, cardImageUrl } from '../lib/card-image'
import { GradedCase } from './GradedCase'
import { CardBackArtwork } from './CardBackArtwork'
import '../styles/components/print-clues.css'

function DamageMark({ defect: d }: { defect: CardDefect }) {
  const s = d.size
  const scale = d.kind==='edge' ? [0.45,0.88,1.2][d.severity-1] : d.severity===1 ? .85 : 1.38
  const opacity = .63 + d.severity * .11
  // Corner wear starts on the rounded cut, just inside the saved square corner.
  const inset = d.kind === 'corner' ? 'translate(1.35 1.35)' : ''
  return <g data-defect-id={d.id} data-kind={d.kind} data-severity={d.severity} transform={`translate(${d.x} ${d.y * 1.4}) rotate(${d.angle}) ${inset} scale(${scale})`}>
    {d.kind === 'scratch' ? <g opacity={opacity} fill="none" strokeLinecap="round">
      <path d={`M ${-s / 2} .18 Q 0 -.3 ${s / 2} .15`} stroke="#15202b" strokeWidth={d.id==='factory-line'?.63:.18+d.severity*.09} />
      <path d={`M ${-s / 2} 0 Q 0 -.45 ${s / 2} 0`} stroke="#fffce8" strokeWidth={d.id==='factory-line'?.33:.13+d.severity*.075} />
      {d.severity > 1 ? <path d={`M ${-s / 3} .55 L ${s / 3} .28`} stroke="#eee5ce" strokeWidth=".12" /> : null}
    </g> : d.kind === 'corner' ? <g opacity={opacity}>
      <path d={`M 0 0 L ${s} 0 L ${s * .76} .45 L ${s * .54} .62 L .6 ${s * .72} L 0 ${s} Z`} fill="#e9e3d0" stroke="#a6a08f" strokeWidth=".15" />
      <path d={`M .12 .25 L ${s * .7} .17 M .22 .35 L .3 ${s * .65}`} stroke="#fffdf4" strokeWidth=".28" />
    </g> : d.kind === 'edge' ? <g opacity={opacity} fill="#f9f2df" stroke="#c7c1af" strokeWidth=".1">
      <path d={`M ${-s} -.1 L ${-s * .6} -.48 L ${-s * .3} -.18 L 0 -.68 L ${s * .25} -.3 L ${s * .65} -.45 L ${s} .05 L ${s * .6} .42 L ${s * .15} .18 L ${-s * .4} .45 Z`} />
      <ellipse cx={s * .7} cy=".8" rx=".25" ry=".16" />
    </g> : d.kind === 'stain' ? <g fill="#695025">
      <ellipse rx={s} ry={s * .72} opacity=".07" /><ellipse rx={s * .79} ry={s * .59} opacity=".11" /><path d={`M ${-s * .55} 0 Q ${-s * .8} ${-s * .8} 0 ${-s * .4} Q ${s} ${-s * .6} ${s * .45} ${s * .5} Q 0 ${s * .8} ${-s * .55} 0 Z`} opacity={.13 + d.severity * .06} />
    </g> : <g fill="none" strokeLinecap="round">
      <path d={`M ${-s} ${-s * .2} Q 0 ${s * .7} ${s} ${-s * .15}`} stroke="#152029" strokeOpacity=".65" strokeWidth={.17 + d.severity * .08} />
      <path d={`M ${-s} ${-s * .2 - .22} Q 0 ${s * .7 - .22} ${s} ${-s * .15 - .22}`} stroke="#fffbed" strokeOpacity=".85" strokeWidth=".22" />
      <ellipse rx={s * .75} ry={s * .24} stroke="#fffbe1" strokeOpacity=".22" strokeWidth=".2" />
    </g>}
  </g>
}

function HighResolutionArt({ card, ready, onReady }: { card: Card; ready: boolean; onReady: (source:string)=>void }) {
  const [loaded, setLoaded] = useState('')
  // CardImage already displays the preview below this layer while HD retries.
  const {url, fail} = useCardImageRequest(cardImageSources(card.image, true, false))
  const preview = cardImageUrl(card.image)
  if (!ready || !url || !preview || url === preview) return null
  return <img key={url} className={`inspection-hires ${loaded === url ? 'is-loaded' : ''}`} src={url} alt="" aria-hidden="true" decoding="async" fetchPriority="high" onError={fail} onLoad={e=>{
    setLoaded(url)
    if (e.currentTarget.naturalWidth < 480) fail()
    onReady(preview)
  }}/>
}

export const CardSurface = memo(function CardSurface({ card, condition, face = 'front', highResolution = false, eager=false, markers = false, selectedDefect, highlightClues=false }: {
  card: Card & { uid?: string; authenticity?: CardAuthenticity }; condition: CardCondition; face?: CardFace; highResolution?: boolean;eager?:boolean; markers?: boolean | string[]; selectedDefect?: string; highlightClues?:boolean
}) {
  const [settled,setSettled]=useState('')
  const image=cardImageUrl(card.image),loading=face==='front'&&!!image&&settled!==image
  const visible = condition.defects.filter(d => d.face === face)
  const clue=face==='front'?printClue(card,'front'):undefined
  const highlightedClue=highlightClues?(face==='front'?clue:printClue(card,'back')):undefined
  const patch=clue==='mirror-title'||clue==='repeat-title'
  return <div className={`condition-card condition-${face}${clue==='mirror'?' reversed-print':''}`} data-card-uid={card.uid}>
    {face === 'front' ? <><CardImage src={card.image} name={displayName(card.name, card.language)} eager={eager||highResolution} onSettled={src=>setSettled(src)}/>{loading?<span className="card-art-loading" role="status" aria-label="卡图加载中"><i aria-hidden="true"/><span>卡图加载中</span></span>:null}{highResolution ? <HighResolutionArt key={card.image} card={card} ready={settled===image} onReady={setSettled} /> : null}</> : <CardBackArtwork card={card} />}
    {patch?<CardImage src={card.image} name="" className={clue} highResolution={highResolution} eager={eager||highResolution}/>:null}
    <svg className="condition-overlay" viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true">
      {visible.map(d => <DamageMark key={d.id} defect={d} />)}
      {visible.filter(d => markers===true || Array.isArray(markers)&&markers.includes(d.id) || d.id === selectedDefect).map(d => <g key={`pin-${d.id}`} className="defect-pin" data-focused={d.id===selectedDefect}><circle cx={Math.max(2, Math.min(98, d.x))} cy={Math.max(2, Math.min(138, d.y * 1.4))} r="2.2" /><circle cx={d.x} cy={d.y * 1.4} r=".4" /></g>)}
    </svg>
    {highlightedClue&&<i className={`print-clue-highlight clue-${highlightedClue}`} data-review-clue={highlightedClue} aria-hidden="true"/>}
  </div>
})

export const ConditionCard = memo(function ConditionCard({ card, face = 'front', eager = false, highResolution = false, highlightClues = false }: { card: OwnedCard; face?: CardFace; eager?: boolean; highResolution?: boolean; highlightClues?:boolean }) {
  const condition = useMemo(() => conditionOf(card), [card])
  const surface=<CardSurface card={card} condition={condition} face={face} eager={eager} highResolution={highResolution} highlightClues={highlightClues}/>
  if(!displayGrade(card))return surface
  return <div className="condition-card case-thumbnail">
    <div className="holder-print"><GradedCase card={card} back={face==='back'}/>{surface}</div>
  </div>
})
