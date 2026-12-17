import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, DoorOpen, Gift, ScrollText } from './PixelIcons'
import { blindDismissalFee, blindOpenedSlots, blindPoolOptions, blindPrizeCell, blindShopName, blindTierOf, BLIND_CENTER } from '../game/after-hours'
import { money } from '../game/catalog'
import { newId, randomRoll } from '../hooks/useGame'
import { displayName } from '../lib/locale'
import { CardImage } from './CardImage'
import { TrainerSpriteImage } from './TrainerSpriteImage'
import { MarketPrize } from './MarketPrize'
import { BoxReveal } from './BoxReveal'
import { Modal } from './Modal'
import type { OwnedCard } from '../game/types'
import type { AfterHoursMarketProps } from './AfterHoursMarket'
import './blind-wheel.css'

type Result={card:OwnedCard;slot:number}
const lightPath=[0,1,2,5,8,7,6,3,4]

export function BlindBoxBooth({state,act,detail,blocked,cardPool=[]}:{blocked:boolean}&AfterHoursMarketProps) {
  const pool=state.blindPool
  const [selected,setSelected]=useState(0),[prizes,setPrizes]=useState(false),[dismiss,setDismiss]=useState(false)
  const [reveal,setReveal]=useState<Result|null>(null),[spin,setSpin]=useState<Result|null>(null)
  const [busy,setBusy]=useState(false),[lit,setLit]=useState<number>()
  const pending=useRef<{count:number;slot:number}|undefined>(undefined),lock=useRef(false)
  useEffect(()=>{
    if(!pool||!pending.current||pool.drawn.length<=pending.current.count)return
    const index=pool.cards.findIndex(c=>c.uid===pool.drawn.at(-1))
    const card=pool.cards[index]
    if(card&&pool.layout==='nine'){
      setSpin({card,slot:blindPrizeCell(index)})
    }else{
      if(card)setReveal({card,slot:pending.current.slot})
      setBusy(false)
    }
    pending.current=undefined
  },[pool])
  useEffect(()=>{
    if(!spin)return
    const finish=()=>{setLit(spin.slot);setReveal(spin);setSpin(null);setBusy(false)}
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){finish();return}
    const stop=lightPath.length*2+lightPath.indexOf(spin.slot)
    let step=0,timer:ReturnType<typeof setTimeout>
    const tick=()=>{
      setLit(lightPath[step%lightPath.length])
      if(step===stop){timer=setTimeout(finish,275);return}
      step++
      timer=setTimeout(tick,step<stop-5?42:80+(step-stop+5)*26)
    }
    tick()
    return()=>clearTimeout(timer)
  },[spin])
  const options=useMemo(()=>{
    const available=blindPoolOptions(cardPool)
    if(pool?.tier&&!available.some(o=>o.id===pool.tier))available.push(blindTierOf(pool))
    return available
  },[cardPool,pool?.tier])
  if(!pool)return <div className="night-preparing"><Gift size={38}/><h2>盲盒准备中</h2></div>
  const nine=pool.layout==='nine'
  const opened=blindOpenedSlots(pool),drawn=new Set(pool.drawn),remaining=pool.cards.length-drawn.size
  const closed=!!pool.closed||!remaining,dismissed=pool.closed?.reason==='dismissed',fee=blindDismissalFee(pool)
  const slot=nine?0:opened.includes(selected)?Array.from({length:12},(_,i)=>i).find(i=>!opened.includes(i)):selected
  const lastCard=pool.cards.find(card=>card.uid===pool.drawn.at(-1))
  const tier=blindTierOf(pool)
  const prizeRank=(card:OwnedCard)=>1+pool.cards.filter(c=>c.value>card.value).length
  const buy=()=>{
    if(lock.current||blocked||closed||slot===undefined||state.cash<pool.price)return
    lock.current=true;pending.current={count:pool.drawn.length,slot};setBusy(true)
    if(act({type:'DRAW_BLIND_BOX',roll:randomRoll(),expectedDrawCount:pool.drawn.length,...(nine?{}:{slot}),poolId:pool.id,id:newId()},'')===false){pending.current=undefined;lock.current=false;setBusy(false)}
  }
  const closeReveal=()=>{setReveal(null);setLit(undefined);lock.current=false}
  const cells=Array.from({length:9},(_,i)=>pool.cards.filter((_,idx)=>blindPrizeCell(idx)===i))
  const exhibits=nine?[
    ...cells.filter((_,i)=>i!==BLIND_CENTER).map(copies=>({card:copies.find(c=>!drawn.has(c.uid))??copies[0],copies})),
    ...cells[BLIND_CENTER].map(card=>({card,copies:[card]})),
  ]:pool.cards.map(card=>({card,copies:[card]}))
  return <>
    <div className="blind-tier-strip"><label>卡池<select aria-label="盲盒稀有度卡池" value={pool.tier??''} disabled={blocked||!!drawn.size||closed||busy} onChange={event=>act({type:'SELECT_BLIND_TIER',tier:event.target.value as typeof tier.id,pool:cardPool,poolId:pool.id,id:newId()},'')}>{!pool.tier?<option value="">混合旧奖池</option>:null}{options.map(t=><option key={t.id} value={t.id}>{t.codes} · {t.label}</option>)}</select></label><span>评级 10 分</span></div>
    <div className={`blind-booth-stage${dismissed?' is-dismissed':''}`} data-blind-shop={pool.id}>
      <div className="blind-booth-wall" aria-hidden="true"/><div className="blind-booth-awning" aria-hidden="true"/>
      <div className="blind-shop-sign"><h2>{blindShopName(pool)}</h2></div>
      <div className="blind-cabinet">
        <div className="blind-cabinet-label"><b>{dismissed?'今日已打烊':nine?'九宫格奖池':'选择盲盒'}</b><span>余 {remaining} / {pool.cards.length} 盒</span></div>
        {nine?<div className="blind-cabinet-grid blind-wheel" aria-label="九宫格奖池">{cells.map((cards,i)=>{
          const left=cards.filter(c=>!drawn.has(c.uid)),featured=left[0]??cards[0]
          return <div key={i} className={`blind-wheel-cell${i===BLIND_CENTER?' wheel-jackpot':''}${lit===i?' is-lit':''}${left.length?'':' is-empty'}`} data-cell={i}>
            <CardImage src={featured.image} name={displayName(featured.name,featured.language)}/>
            <div><b>{i===BLIND_CENTER?'大奖':displayName(featured.name,featured.language)}</b><small>{left.length} / {cards.length}</small></div>
          </div>
        })}</div>:<div className="blind-cabinet-grid" aria-label="盲盒陈列柜">{Array.from({length:12},(_,index)=>{
          const sold=opened.includes(index),active=!closed&&slot===index
          return <button key={index} className={`blind-box-slot${sold?' is-sold':''}${active?' is-selected':''}`} aria-label={`${index+1}号盲盒${sold?'，已售':''}`} aria-pressed={active} disabled={sold||closed||blocked||busy||!!reveal} onClick={()=>setSelected(index)}><span className={`mystery-box box-color-${index%4}`} aria-hidden="true"><i className="mystery-box-lid"/><b>{sold?'✓':'?'}</b><i className="mystery-box-ribbon"/></span><span className="blind-box-slot-number">{sold?'已售':dismissed?'已撤摊':`No. ${String(index+1).padStart(2,'0')}`}</span></button>
        })}</div>}
        <div className="blind-cabinet-foot" aria-hidden="true"><i/><i/></div>
      </div>
      <aside className="blind-shop-counter"><div className="blind-host-dialog">{closed?<p>{dismissed?`第 ${(pool.closed?.day??state.day)+1} 天可更换盲盒店。`:'已售空，明日换店。'}</p>:null}<button className="night-text" disabled={busy} onClick={()=>setPrizes(true)}><ScrollText size={15}/>查看奖池</button></div>
        {!dismissed?<TrainerSpriteImage visitorId={`blind-host-${pool.id}`} className="blind-host-sprite"/>:<div className="blind-gone-sign"><DoorOpen size={38}/><b>明日再见</b></div>}
        <div className="blind-buying-desk"><div className="blind-price-tag"><span>每盒</span><strong>{money(pool.price)}</strong></div>
          {!nine&&<div className="blind-selected-label">{closed?'已闭店':`No. ${String((slot??0)+1).padStart(2,'0')}`}</div>}
          <button className="blind-buy-button" disabled={blocked||closed||busy||!!reveal||state.cash<pool.price} onClick={buy}><Gift size={20}/>{closed?'明天再来':busy?'开奖中…':state.cash<pool.price?'资金不足':nine?'抽一盒':'购买这一盒'}{!closed&&!busy&&state.cash>=pool.price?<ArrowRight size={19}/>:null}</button>
        </div>
      </aside>
      <div className="blind-booth-floor" aria-hidden="true"/>
      <div className="blind-booth-toolbar">{lastCard?<button disabled={busy} onClick={()=>{lock.current=true;setReveal({card:lastCard,slot:nine?blindPrizeCell(pool.cards.indexOf(lastCard)):opened.at(-1)??0})}}>回看上次开盒</button>:null}{!closed?<button disabled={blocked||state.cash<fee||busy} onClick={()=>setDismiss(true)}><DoorOpen size={14}/>送走摊主 · {money(fee)}</button>:null}</div>
    </div>
    {prizes?<Modal title={`${blindShopName(pool)} · 奖池清单`} wide onClose={()=>setPrizes(false)}><div className="blind-prize-ledger"><b>剩余 {remaining} / {pool.cards.length} 张</b><span>单盒 {money(pool.price)}</span><span>全池估值 {money(pool.cards.reduce((n,c)=>n+c.value,0))}</span><span>全开花费 {money(pool.price*pool.cards.length)}</span></div><div className="night-prize-gallery blind-prize-gallery">{exhibits.map(({card,copies},i)=>{
      const left=copies.filter(c=>!drawn.has(c.uid)).length
      const jackpot=nine&&i>=8
      return <div key={copies[0].uid} className={jackpot?'blind-prize-top':''}>
        <small>{jackpot?'大奖 · ':''}{left?`余 ${left} / ${copies.length}`:'已抽完'}</small>
        <MarketPrize card={card} detail={detail} drawn={!left} slab/>
      </div>
    })}</div></Modal>:null}
    {dismiss&&!closed?<Modal title="送走这位盲盒摊主？" onClose={()=>setDismiss(false)}><div className="blind-dismiss-confirm"><DoorOpen size={30}/><h3>{blindShopName(pool)}</h3><p>放弃剩余 {remaining} 张奖品，已开盒费用不退。新店于第 {state.day+1} 天打烊后开放。</p><div className="scene-modal-actions"><button className="button secondary" onClick={()=>setDismiss(false)}>继续逛这家</button><button className="button primary" disabled={blocked||state.cash<fee} onClick={()=>{if(act({type:'DISMISS_BLIND_SHOP',poolId:pool.id,id:newId()},'')!==false)setDismiss(false)}}>支付 {money(fee)} 并送走</button></div></div></Modal>:null}
    {reveal?<BoxReveal key={reveal.card.uid} card={reveal.card} slot={reveal.slot} value={reveal.card.value} prizeRank={prizeRank(reveal.card)} jackpot={nine?reveal.slot===BLIND_CENTER:prizeRank(reveal.card)<=3} close={closeReveal} detail={()=>{closeReveal();detail(reveal.card)}}/>:null}
  </>
}
