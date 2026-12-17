import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { money } from '../game/catalog'
import { PULL_TIERS, TREASURE_TIERS } from '../game/pull-rates'
import { featureUnlocked, FEATURE_LEVELS } from '../game/unlocks'
import { dealSchedule, pendingReveals, revealPacks } from '../lib/pack-reveal'
import type { OwnedCard } from '../game/types'
import { displayName, displaySetName } from '../lib/locale'

import { ConditionCard } from './ConditionCard'
import { OpeningEffects } from './OpeningEffects'
import { PackOpening } from './PackOpening'
import { PullTierBadge } from './PackPullRates'
import { CardBackArtwork } from './CardBackArtwork'
import './box-spread.css'
import { Check, Sparkles, X } from './PixelIcons'
import './pack-reveal.css'
import './holo-deal.css'
import './pack-light.css'
import type { ViewProps } from '../ui-types'

export interface OpeningSession {
  newPrints: string[]
  cards: OwnedCard[]
  packs: number
  name: string
  image?: string
  cover?: string
  support?: number
  treasurePacks?: number[]
}

function OpeningSky({ treasure }: { treasure: boolean }) {
  const stars = treasure ? 36 : 24
  return <div className="treasure-sky" aria-hidden="true">
    <i className="treasure-rays"/>
    <i className="treasure-shock"/>
    {Array.from({ length: stars }, (_, i) => <b key={i} style={{
      '--angle': `${i * 137.5}deg`,
      '--distance': `${24 + (i * 17 % 35)}vmax`,
      '--lag': `${(i % 7) * 56}ms`,
      '--size': `${6 + (i % 5) * 4}px`,
    } as CSSProperties}/>)}
  </div>
}

function tilt(event: PointerEvent<HTMLDivElement>) {
  const face=event.currentTarget
  if (event.pointerType==='touch' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const box=face.getBoundingClientRect()
  const x=Math.max(0,Math.min(1,(event.clientX-box.left)/box.width))
  const y=Math.max(0,Math.min(1,(event.clientY-box.top)/box.height))
  face.style.setProperty('--glint-x',`${x*100}%`)
  face.style.setProperty('--glint-y',`${y*100}%`)
  face.style.setProperty('--pitch',`${(0.5-y)*15}deg`)
  face.style.setProperty('--yaw',`${(x-0.5)*18}deg`)
}

export function PackReveal({session,close,inspect,shop}:{session:OpeningSession;close:()=>void;inspect:(c:OwnedCard)=>void;shop:ViewProps}) {
  const [instant,setInstant]=useState(false)
  const canOpenAll=featureUnlocked(shop.state,'instantBox')
  const title=useId(), dialog=useRef<HTMLDialogElement>(null)
  const [phase,setPhase]=useState<'sealed'|'extracting'|'opened'>('sealed')
  const [dealt,setDealt]=useState(0)
  const [revealed,setRevealed]=useState<Set<string>>(()=>new Set())
  const lastFlip=useRef<{uid:string;time:number}|null>(null)
  const [packIndex,setPackIndex]=useState(0)
  const packs=useMemo(()=>revealPacks(session.cards,session.packs),[session])
  const pending=useMemo(()=>pendingReveals(packs,revealed),[packs,revealed])
  const nextPending=pending.find(index=>index>packIndex)??pending.find(index=>index!==packIndex)
  const cards=packs[packIndex], columns=Math.min(5,cards.length)
  const ready=instant?cards.length:dealt
  const waitingCount=cards.filter(({card,manual},i)=>i<ready&&manual&&!revealed.has(card.uid)).length
  const flipped=ready-waitingCount
  const complete=flipped===cards.length
  const allDone=instant?pending.length===0:complete&&packIndex===packs.length-1
  const treasure=session.treasurePacks?.includes(packIndex) ?? false
  const best=cards.reduce((rank,c)=>Math.max(rank,PULL_TIERS.findIndex(t=>t.id===c.tier)),0)
  const light=treasure?'prism':best>=5?'gold':best>=3?'violet':best>=1?'aqua':'blue'
  function open(){
    if(phase==='sealed') setPhase('extracting')
  }
  function openAll(){
    if(!canOpenAll||phase==='extracting')return
    setInstant(true)
    setPackIndex(pending[0]??packIndex)
    setPhase('opened')
  }
  function reveal(uid:string){
    lastFlip.current={uid,time:performance.now()}
    setRevealed(prev=>new Set(prev).add(uid))
  }
  useEffect(()=>{
    const element=dialog.current!, opener=document.activeElement
    const overflow=document.body.style.overflow
    element.showModal()
    document.body.style.overflow='hidden'
    return ()=>{element.close(); document.body.style.overflow=overflow; if(opener instanceof HTMLElement && opener.isConnected)opener.focus({preventScroll:true})}
  },[])
  useEffect(()=>{
    if(phase!=='extracting')return
    const timer=window.setTimeout(()=>{
      setPhase('opened')
    },matchMedia('(prefers-reduced-motion: reduce)').matches?0:(treasure?1190:920))
    return ()=>clearTimeout(timer)
  },[phase,packIndex,treasure])
  useEffect(()=>{
    if(phase!=='opened'||instant)return
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){setDealt(cards.length);return}
    const timers=dealSchedule(cards,treasure).map((delay,i)=>window.setTimeout(()=>setDealt(i+1),delay))
    return ()=>timers.forEach(t=>window.clearTimeout(t))
  },[phase,cards,treasure,instant])
  function next(){
    setDealt(0);setPackIndex(packIndex+1);setPhase('sealed')
  }
  const shown=phase==='opened'
  const total=cards.reduce((sum,c)=>sum+c.card.value,0)
  return <dialog ref={dialog} className="pack-theater holo-theater" data-instant={instant} data-phase={phase} data-treasure={treasure && phase!=='sealed'} data-light={light} aria-labelledby={title}
    onCancel={e=>{e.preventDefault();e.stopPropagation();close()}}>
    <header className="pack-theater-top">
      <div><span className="pack-theater-series">{displaySetName(session.name)}</span><h2 id={title}>{instant?'整盒已开启':shown?'开包结果':'开包时刻'}</h2></div>
      <div className="pack-theater-session">{session.packs} 包 <i/> {session.cards.length} 张</div>
      <button type="button" className="pack-theater-close" aria-label="关闭开包结果" onClick={close}><X size={22}/></button>
    </header>
    <div className="pack-theater-stage">
      {phase!=='sealed' && <OpeningSky key={packIndex} treasure={treasure}/>}
      <div className="pack-theater-layout" data-view={shown?'summary':'reveal'}>
        <div className="pack-theater-toolbar">
          {packs.length>1?<span className="pack-theater-position">第 {packIndex+1} / {packs.length} 包</span>:null}
          {treasure&&phase!=='sealed'&&<div className="pack-theater-treasure" role="status"><Sparkles size={24}/>宝藏包<Sparkles size={24}/></div>}
        </div>
        {!shown?<PackOpening key={packIndex} session={session} card={cards[0].card} extracting={phase==='extracting'} open={open}/>:
        <div className="box-area" key={packIndex}><div className="box-spread" data-rows={Math.ceil(cards.length/columns)} aria-label="开出的卡牌" style={{'--columns':columns} as CSSProperties}>
          {cards.map(({card,tier,manual},i)=>{
            const up=i<ready&&(!manual||revealed.has(card.uid))
            const waiting=i<ready&&manual&&!up
            const hit=up&&TREASURE_TIERS.includes(tier)
            return <div key={card.uid} className="box-slot" data-up={up} data-waiting={waiting} data-tier={tier} data-hit={hit} data-prism={(waiting||hit)&&treasure} style={{'--delay':i*92+'ms','--x':((columns-1)/2-i%columns)*117+'%','--y':i<5?'70%':'-48%'} as CSSProperties}>
              <div className="box-hover" onPointerMove={event=>{
                // Dealing or switching pages beneath a still cursor must not reveal a card.
                if(waiting&&event.pointerType!=='touch')reveal(card.uid)
                else if(up)tilt(event)
              }}>
                <button type="button" disabled={!up&&!waiting} aria-label={up?'鉴赏 '+displayName(card.name,card.language):waiting?'翻开第 '+(i+1)+' 张发光卡':'第 '+(i+1)+' 张卡背'} onClick={event=>{
                  if(waiting)return reveal(card.uid)
                  // A click immediately following a mouse move should only flip the card.
                  if(event.detail&&lastFlip.current?.uid===card.uid&&performance.now()-lastFlip.current.time<740)return
                  inspect(card)
                }}>
                  <span className="box-back" aria-hidden={up}><CardBackArtwork card={card}/></span>
                  <span className="box-face" aria-hidden={!up}>{(!manual||up)&&<ConditionCard card={card} eager highResolution/>}<i className="holo-luster" aria-hidden="true"/></span>
                </button>
                {(waiting||hit)&&<i className="foil-frame" aria-hidden="true"/>}
                {hit&&<OpeningEffects tier={tier}/>}
              </div>
              {waiting&&<div className="box-prompt">移入或点击翻开</div>}
              {up&&<div className="box-caption"><PullTierBadge card={card}/><b>{money(card.value)}</b></div>}
            </div>
          })}
        </div></div>}
      </div>
    </div>
    <footer className="pack-theater-footer"><div className="pack-theater-status" role="status">
      {shown&&<strong>{complete?'本包合计 '+money(total):'已翻开 '+flipped+' / '+cards.length}</strong>}
      {instant&&pending.length>0&&<span>整盒还有 {pending.length} 张发光卡待翻</span>}
      {allDone&&packs.length>1&&<span>整盒 {money(session.cards.reduce((v,c)=>v+c.value,0))} · 新收录 {session.newPrints.length} 种</span>}
    </div><div className="pack-theater-controls">
      {instant?<><button type="button" className="pack-skip" disabled={!packIndex} onClick={()=>setPackIndex(packIndex-1)}>上一包</button>
        <button type="button" className="pack-skip" disabled={packIndex===packs.length-1} onClick={()=>setPackIndex(packIndex+1)}>下一包</button>
        {nextPending!==undefined&&<button type="button" className="pack-theater-primary" onClick={()=>setPackIndex(nextPending)}>下一包发光卡</button>}</>:
        packs.length>1&&!allDone&&<button type="button" className="pack-skip" disabled={!canOpenAll||phase==='extracting'} onClick={openAll}>一键开启全部{!canOpenAll&&' · Lv.'+FEATURE_LEVELS.instantBox+' 解锁'}</button>}
      {phase==='sealed'&&<button type="button" className="pack-theater-primary" onClick={open}>拆开卡包</button>}
      {shown&&complete&&(!instant||allDone)&&<button type="button" className="pack-theater-primary" onClick={allDone?close:next}>{allDone?'完成':'下一包'} <Check size={16}/></button>}
    </div></footer>
  </dialog>
}
