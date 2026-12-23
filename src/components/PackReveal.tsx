import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { WindowView } from './WindowHost'
import { useWindowActive } from '../hooks/useWindow'
import { money } from '../game/catalog'
import { curatedPack } from '../game/pack-catalog'
import { BOX_PACKS } from '../game/random'
import { PULL_TIERS, TREASURE_TIERS } from '../game/pull-rates'
import { featureUnlocked, FEATURE_LEVELS } from '../game/unlocks'
import { fullyInspected, PACK_INSPECTION_FEES } from '../game/inspection-record'
import { conditionOf } from '../game/condition'
import { inspectionScore } from '../lib/inspection-score'
import { newId } from '../lib/crypto-random'
import { PackInspection } from './PackInspection'
import { nextDeal, extractionDuration, revealPacks, sortedBox, type OpeningSession } from '../lib/pack-reveal'
import type { CardTurnStyle } from '../lib/card-turn-sound'
import type { OwnedCard } from '../game/types'
import { displayName, displaySetName } from '../lib/locale'

import { ConditionCard } from './ConditionCard'
import { OpeningEffects } from './OpeningEffects'
import { PackOpening } from './PackOpening'
import { usePackSounds } from '../hooks/usePackSounds'
import { PullTierBadge } from './PackPullRates'
import { CardBackArtwork } from './CardBackArtwork'
import { CardSheen } from './CardSheen'
import { FeatureGuide } from './FeatureGuide'
import '../styles/components/box-spread.css'
import { Check, Sparkles } from './PixelIcons'
import '../styles/components/pack-reveal.css'
import '../styles/components/holo-deal.css'
import '../styles/components/pack-light.css'
import type { ViewProps } from '../ui-types'

export function OpeningSky({ treasure }: { treasure: boolean }) {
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

export function PackReveal({session,close,inspect,shop,turnStyle}:{session:OpeningSession;close:()=>void;inspect:(c:OwnedCard)=>void;shop:ViewProps;turnStyle?:CardTurnStyle}) {
  const sounds = usePackSounds({style:turnStyle})
  const [instant,setInstant]=useState(false)
  const canOpenAll=featureUnlocked(shop.state,'instantBox')
  const canInspect=featureUnlocked(shop.state,'packInspection')
  const [batchOpen,setBatchOpen]=useState(false)
  const [inspectionNotice,setInspectionNotice]=useState('')
  const title=useId()
  const visible=useWindowActive(title)
  const [phase,setPhase]=useState<'sealed'|'extracting'|'opened'>('sealed')
  const [dealt,setDealt]=useState(0)
  const dealtThrough=useRef(0)
  const [revealed,setRevealed]=useState<Set<string>>(()=>new Set())
  const lastFlip=useRef<{uid:string;time:number}|null>(null)
  const [packIndex,setPackIndex]=useState(0)
  const packs=useMemo(()=>revealPacks(session.cards,session.packs,session.pool),[session])
  const owned=useMemo(()=>{
    const byId=new Map<string,OwnedCard>()
    for (const card of shop.state.cards) {
      if (card.openingBatch===shop.state.packsOpened) byId.set(card.uid,card)
    }
    return byId
  },[shop.state.cards,shop.state.packsOpened])
  const spread=useRef<HTMLDivElement>(null)
  const continueButton=useRef<HTMLButtonElement>(null)
  const inspectGuideButton=useRef<HTMLButtonElement>(null),instantGuideButton=useRef<HTMLButtonElement>(null)
  const cards=useMemo(()=>instant?sortedBox(packs):packs[packIndex],[instant,packs,packIndex])
  const columns=Math.min(5,cards.length)
  const ready=instant?cards.length:dealt
  const waitingCount=cards.filter(({card,manual},i)=>i<ready&&manual&&!revealed.has(card.uid)).length
  const flipped=ready-waitingCount
  const complete=flipped===cards.length
  const allDone=complete&&(instant||packIndex===packs.length-1)
  const wholeBatch=allDone && packs.length>1
  const pendingInspection=useMemo(()=>{
    if (!canInspect || !complete) return []
    return (wholeBatch ? packs.flat() : cards).filter(({card})=>{
      const current=owned.get(card.uid)
      return current && !fullyInspected(current)
    })
  },[canInspect,complete,wholeBatch,packs,cards,owned])
  function payForInspection(uids:string[],total:number) {
    const ok=shop.act({type:'INSPECT_PACK_CARDS',uids,total,id:newId()},'')
    setInspectionNotice(ok ? '已鉴定 '+uids.length+' 张 · 支付 '+money(total) : '鉴定失败，请检查余额和卡牌状态')
    return ok
  }
  const treasure=!instant && !!session.treasurePacks?.includes(packIndex)
  const best=cards.reduce((rank,c)=>Math.max(rank,PULL_TIERS.findIndex(t=>t.id===c.tier)),0)
  const light=treasure?'prism':cards.some(c=>c.manual)?'gold':best>=3?'violet':best>=1?'aqua':'blue'
  function open(){
    if(phase!=='sealed') return
    if(treasure) sounds.current?.treasure()
    setPhase('extracting')
  }
  function tearOpen(){
    sounds.current?.tear(1)
    open()
  }
  function openAll(){
    if(!canOpenAll||phase==='extracting')return
    setInstant(true)
    setPhase('opened')
  }
  function reveal(card:OwnedCard){
    const { uid } = card
    if (lastFlip.current?.uid === uid) return
    const pack = curatedPack(card.setId)
    sounds.current?.prize(!!pack && card.value >= pack.cost * BOX_PACKS)
    lastFlip.current={uid,time:performance.now()}
    setRevealed(prev=>new Set(prev).add(uid))
  }
  // A Space press and the current timer can both reach the same slot.
  function dealThrough(end: number) {
    const start=dealtThrough.current
    if (end<=start) return
    dealtThrough.current=end
    const automatic=cards.slice(start,end).filter(c=>!c.manual)
    if (automatic.length) sounds.current?.turnCard(automatic.filter(c=>c.sparkle).length)
    setDealt(end)
  }
  function advanceOnSpace(event: KeyboardEvent) {
    if (event.key !== ' ' || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return
    if ((event.target as HTMLElement).closest('.pack-inspect-one,.pack-inspect-batch')) return
    event.preventDefault()
    if (event.repeat || phase === 'extracting') return
    if (phase === 'sealed') return tearOpen()
    if (complete) {
      if (allDone) return close()
      return next()
    }
    const focused = (event.target as HTMLElement).closest('.box-slot[data-waiting=true]')
    const index = focused ? Number(focused.getAttribute('data-index')) :
      cards.findIndex(({ card, manual }, i) => i >= ready || (manual && !revealed.has(card.uid)))
    if (index < 0) return
    if (instant) spread.current?.children[index]?.scrollIntoView({block:'nearest'})
    if (index >= ready) return dealThrough(index+1)
    if (cards[index].manual) reveal(cards[index].card)
  }
  useEffect(()=>{
    if(!visible||phase!=='extracting')return
    const timer=window.setTimeout(()=>{
      setPhase('opened')
    },extractionDuration(treasure))
    return ()=>clearTimeout(timer)
  },[visible,phase,packIndex,treasure])
  useEffect(()=>{
    if(!visible||phase!=='opened'||instant)return
    const step=nextDeal(cards,dealt,revealed,treasure,matchMedia('(prefers-reduced-motion: reduce)').matches)
    if (!step) return
    if (!step.delay) return dealThrough(step.end)
    const timer=window.setTimeout(()=>dealThrough(step.end),step.delay)
    return ()=>window.clearTimeout(timer)
  },[visible,phase,cards,dealt,revealed,treasure,instant,sounds])
  function next(){
    setInspectionNotice('')
    dealtThrough.current=0
    setDealt(0);setPackIndex(packIndex+1);setPhase('sealed')
  }
  const shown=phase==='opened'
  const inspectGuideReady=shown&&canInspect&&complete&&waitingCount===0&&pendingInspection.length>0
  const instantGuideReady=!instant&&packs.length>1&&!allDone&&canOpenAll&&phase!=='extracting'
  const packGuide=shop.state.pendingUnlockGuides?.includes('packInspection')&&inspectGuideReady?'packInspection'
    :shop.state.pendingUnlockGuides?.includes('instantBox')&&instantGuideReady?'instantBox':undefined
  const total=cards.reduce((sum,c)=>sum+c.card.value,0)
  return <WindowView className="pack-theater holo-theater" data={{instant,phase,treasure:treasure && phase!=='sealed',light}} labelledBy={title}
    onGesture={()=>sounds.current?.resume()} onKey={advanceOnSpace} onBack={close} closeLabel="关闭开包结果"
    title={`${instant?'整盒已开启':shown?'开包结果':'开包时刻'} · ${displaySetName(session.name)}　${session.packs} 包 / ${session.cards.length} 张`}>
    <div className="pack-theater-stage">
      {phase!=='sealed' && <OpeningSky key={packIndex} treasure={treasure}/>}
      <div className="pack-theater-layout" data-view={shown?'summary':'reveal'}>
        <div className="pack-theater-toolbar">
          {instant?<span className="pack-theater-position">按稀有度从高到低排列</span>:
            packs.length>1&&<span className="pack-theater-position">第 {packIndex+1} / {packs.length} 包</span>}
          {treasure&&phase!=='sealed'&&<div className="pack-theater-treasure" role="status"><Sparkles size={24}/>宝藏包<Sparkles size={24}/></div>}
        </div>
        {!shown?<PackOpening key={packIndex} session={session} card={cards[0].card} extracting={phase==='extracting'} open={open} onTear={progress=>sounds.current?.tear(progress)}/>:
        <div className="box-area" key={instant?'box':packIndex}><div ref={spread} className="box-spread" data-rows={Math.ceil(cards.length/columns)} aria-label="开出的卡牌" style={{'--columns':columns} as CSSProperties}>
          {cards.map(({card:original,tier,manual,packIndex:sourcePack},i)=>{
            const card=owned.get(original.uid)??original
            const up=i<ready&&(!manual||revealed.has(card.uid))
            const inspected=up&&canInspect&&fullyInspected(card)
            const fee=PACK_INSPECTION_FEES[tier]
            const waiting=i<ready&&manual&&!up
            const hit=up&&(!instant||manual)&&TREASURE_TIERS.includes(tier)
            const prism=(waiting||hit)&&!!session.treasurePacks?.includes(sourcePack)
            return <div key={card.uid} className="box-slot" data-index={i} data-up={up} data-waiting={waiting} data-tier={tier} data-manual={manual} data-hit={hit} data-prism={prism} style={instant?undefined:{'--delay':i*92+'ms','--x':((columns-1)/2-i%columns)*117+'%','--y':i<5?'70%':'-48%'} as CSSProperties}>
              <div className="box-hover" onPointerMove={event=>{
                // Dealing or switching pages beneath a still cursor must not reveal a card.
                if(waiting&&event.pointerType!=='touch')reveal(card)
                else if(up)tilt(event)
              }}>
                <button type="button" disabled={!up&&!waiting} aria-label={up?'鉴赏 '+displayName(card.name,card.language):waiting?'翻开第 '+(i+1)+' 张发光卡':'第 '+(i+1)+' 张卡背'} onClick={event=>{
                  if(waiting)return reveal(card)
                  // A click immediately following a mouse move should only flip the card.
                  if(event.detail&&lastFlip.current?.uid===card.uid&&performance.now()-lastFlip.current.time<500)return
                  inspect(card)
                }}>
                  {(!instant||manual)&&<span className="box-back" aria-hidden={up}><CardBackArtwork card={card}/></span>}
                  <span className="box-face" aria-hidden={!up}>
                    {(!manual||up)&&<ConditionCard card={card} eager={!instant||manual} highResolution={!instant||manual}/>}
                    {up&&(!instant||manual)&&<CardSheen card={card}/>}
                  </span>
                </button>
                {(waiting||hit)&&<i className="foil-frame" aria-hidden="true"/>}
                {hit&&<OpeningEffects tier={tier}/>}
                {inspected ? <span className="pack-inspect-score">估分 {inspectionScore(conditionOf(card).defects,true)}</span> :
                  up&&canInspect&&(manual||tier==='super')&&<button type="button" className="pack-inspect-one"
                    disabled={shop.state.cash<fee}
                    aria-label={'鉴定 '+displayName(card.name,card.language)+' '+money(fee)}
                    title={shop.state.cash<fee?'余额不足':'检查正反面，记录瑕疵并估分'}
                    onClick={()=>payForInspection([card.uid],fee)}>鉴定 {money(fee)}</button>}
              </div>
              {waiting&&<div className="box-prompt">移入 / 点击 / 空格</div>}
              {up&&<div className="box-caption"><PullTierBadge card={card}/><b>{money(card.value)}</b></div>}
            </div>
          })}
        </div></div>}
      </div>
    </div>
    <footer className="pack-theater-footer"><div className="pack-theater-status" role="status">
      {shown&&<strong>{complete?(instant?'整盒合计 ':'本包合计 ')+money(total):'已翻开 '+flipped+' / '+cards.length}</strong>}
      {instant&&waitingCount>0&&<span>还有 {waitingCount} 张高罕卡待翻</span>}
      {allDone&&packs.length>1&&<span>{!instant&&'整盒 '+money(session.cards.reduce((v,c)=>v+c.value,0))+' · '}新收录 {session.newPrints.length} 种</span>}
      {inspectionNotice&&<span>{inspectionNotice}</span>}
    </div><div className="pack-theater-controls">
      {shown&&canInspect&&complete&&<button ref={inspectGuideButton} type="button" className="pack-inspect-batch"
        disabled={!pendingInspection.length} onClick={()=>setBatchOpen(true)}>
        {pendingInspection.length?'一键鉴定':'已全部鉴定'}
      </button>}
      {!instant&&packs.length>1&&!allDone&&<button ref={instantGuideButton} type="button" className="pack-skip" disabled={!canOpenAll||phase==='extracting'} onClick={openAll}>一键开启全部{!canOpenAll&&' · Lv.'+FEATURE_LEVELS.instantBox+' 解锁'}</button>}
      {phase==='sealed'&&<button type="button" className="pack-theater-primary" aria-keyshortcuts="Space" onClick={tearOpen}>拆开卡包</button>}
      {shown&&complete&&<button ref={continueButton} type="button" className="pack-theater-primary" aria-keyshortcuts="Space" onClick={allDone?close:next}>{allDone?'完成':'下一包'} <Check size={16}/></button>}
    </div></footer>
    {packGuide&&<FeatureGuide key={packGuide} state={shop.state} guide={packGuide} targetRef={packGuide==='packInspection'?inspectGuideButton:instantGuideButton} act={shop.act}/>}
    {batchOpen&&<PackInspection items={pendingInspection} cash={shop.state.cash} scope={wholeBatch?'本次开包':'本包'}
      returnFocusTo={continueButton.current} close={()=>setBatchOpen(false)} pay={payForInspection}/>}
  </WindowView>
}
