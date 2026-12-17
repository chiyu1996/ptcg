import { cardRarityLabel } from '../game/pull-rates'
import { useEffect, useId, useRef, useState } from 'react'
import { ScanSearch, X } from './PixelIcons'
import { ConditionCard } from './ConditionCard'

import { money } from '../game/catalog'
import { displayName } from '../lib/locale'
import type { OwnedCard } from '../game/types'
import { classifyPullCard } from '../game/pull-rates'

export function BoxReveal({card,slot,value,prizeRank=99,jackpot=prizeRank<=3,close,detail}:{card:OwnedCard;slot:number;value:number;prizeRank?:number;jackpot?:boolean;close:()=>void;detail:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null),title=useId()
  const [revealed,setRevealed]=useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(()=>{
    const d=dialog.current!,opener=document.activeElement instanceof HTMLElement?document.activeElement:null
    d.showModal()
    const timer=setTimeout(()=>setRevealed(true),1250)
    return()=>{clearTimeout(timer);d.close();if(opener?.isConnected)opener.focus({preventScroll:true})}
  },[])
  return <dialog ref={dialog} className={`box-reveal-dialog${revealed?' is-revealed':''}${jackpot?' is-jackpot':''}`} aria-labelledby={title} onCancel={e=>{e.preventDefault();e.stopPropagation();close()}} onClick={e=>{if(e.target===e.currentTarget)close()}} data-reveal-phase={revealed?'revealed':'opening'} data-tier={classifyPullCard(card).tier} data-prize-rank={prizeRank}>
    <button className="box-reveal-close" aria-label="关闭开盒结果" onClick={close}><X size={25}/></button>
    <header className="box-reveal-heading"><span>第 {String(slot+1).padStart(2,'0')} 号盲盒</span><h2 id={title}>{revealed?jackpot?prizeRank===1?'头奖登场！':'稀有大奖！':'开盒结果':'正在开盒'}</h2></header>
    <div className="box-reveal-theater" aria-hidden="true"><div className="box-reveal-rays"/>{Array.from({length:12},(_,i)=><i key={i} className={`box-reveal-spark spark-${i}`}/>)}<div className="box-reveal-prize"><ConditionCard card={card}/></div><div className="box-reveal-box"><span className="mystery-box"><i className="mystery-box-lid"/><b>?</b><i className="mystery-box-ribbon"/></span></div></div>
    <div className="box-reveal-result" aria-live="polite">{revealed?<><h3>{displayName(card.name,card.language)}</h3><p>{card.setId} · #{card.localId} · {cardRarityLabel(card)} · {card.gradingAgency} 10</p><strong className="box-reveal-price">{money(value)}</strong><div className="box-reveal-actions"><button className="night-inspect" onClick={detail}><ScanSearch size={17}/>高清鉴赏</button><button className="night-action" onClick={close}>收好卡牌</button></div></>:<><button className="night-text" onClick={()=>setRevealed(true)} autoFocus>跳过动画</button></>}</div>
  </dialog>
}
