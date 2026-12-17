import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowRight, BadgeCheck, Gavel, ScanSearch } from './PixelIcons'
import { TrainerSpriteImage } from './TrainerSpriteImage'
import { MarketPrize } from './MarketPrize'
import { ConditionCard } from './ConditionCard'
import { Modal } from './Modal'
import { money } from '../game/catalog'
import { marketValue } from '../game/business'
import { newId } from '../hooks/useGame'
import type { BlindAuction } from '../game/types'
import type { AfterHoursMarketProps } from './AfterHoursMarket'

const reduceMotion=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches
type Board=Pick<BlindAuction,'currentBid'|'leader'|'round'|'status'>

export function WarehouseAuction({state,act,detail,blocked}:{blocked:boolean}&AfterHoursMarketProps) {
  const auction=state.business?.day===state.day?state.business.auction:undefined
  const [phase,setPhase]=useState<'sealed'|'opening'|'bidding'>(()=>auction&&(auction.round>0||auction.status!=='active')?'bidding':'sealed')
  const [inspect,setInspect]=useState(false)
  const [motion,setMotion]=useState<'player'|'rival'|'hammer'|null>(null)
  const [board,setBoard]=useState<Board|undefined>(auction)
  const pending=useRef<{bid:number;round:number}|undefined>(undefined),lock=useRef(false)
  useEffect(()=>{
    if(phase!=='opening')return
    const timer=setTimeout(()=>setPhase('bidding'),reduceMotion()?0:1400)
    return()=>clearTimeout(timer)
  },[phase])
  useEffect(()=>{
    if(!auction)return
    const p=pending.current
    if(!p){setBoard(auction);return}
    if(auction.round===p.round&&auction.status==='active')return
    if(reduceMotion()){setBoard(auction);setMotion(null);lock.current=false;pending.current=undefined;return}
    const timers=[setTimeout(()=>setBoard({...auction,currentBid:p.bid,leader:'player',status:'active'}),280),setTimeout(()=>{setBoard(auction);setMotion(auction.status==='won'?'hammer':'rival')},850),setTimeout(()=>{setMotion(null);lock.current=false;pending.current=undefined},1700)]
    return()=>timers.forEach(clearTimeout)
  },[auction])
  if(!auction)return <div className="night-preparing"><Gavel size={38}/><h2>拍品准备中</h2></div>
  const shown=board??auction,opened=phase==='bidding'||phase==='opening'
  const nextBid=auction.currentBid+auction.increment,busy=motion!==null
  const message=phase==='sealed'?`08 号 · 真品 ${auction.cards.length} 张`:phase==='opening'?'开场！':motion==='player'?'08 号举牌！':shown.status==='won'?`成交！恭喜店长以 ${money(shown.currentBid)} 拍下整批卡牌。`:shown.status==='lost'?'08 号退拍。':`${shown.leader==='player'?'店长':shown.leader}出价 ${money(shown.currentBid)}，还有更高的吗？`
  const bid=()=>{
    if(blocked||lock.current||state.cash<nextBid||auction.status!=='active')return
    lock.current=true;pending.current={bid:nextBid,round:auction.round};setMotion('player')
    if(act({type:'AUCTION_BID',auctionId:auction.id,round:auction.round,id:newId()},'')===false){lock.current=false;pending.current=undefined;setMotion(null)}
  }
  return <>
    <div className={`warehouse-stage phase-${phase}`} data-auction-phase={phase} data-bid-motion={motion??'idle'}>
      <div className="warehouse-brick" aria-hidden="true"/><div className="warehouse-stage-sign"><span>晴空镇 第 {String(state.day).padStart(3,'0')} 号仓库</span><strong>仓库拍卖</strong></div>
      <div className="warehouse-price-board" aria-live="polite"><span>{shown.status==='won'?'最终落槌价':shown.status==='lost'?'已退拍':opened?'当前叫价':'今晚起拍'}</span><strong>{money(shown.currentBid)}</strong><small>{opened?`${shown.leader==='player'?'你':shown.leader} · 第 ${shown.round} 轮`:`整批 ${auction.cards.length} 张 · 每口 +${money(auction.increment)}`}</small></div>
      <div className="warehouse-bay">
        <div className="warehouse-interior"><div className="warehouse-lamp"/><div className="warehouse-crate crate-left"/><div className="warehouse-crate crate-right"/><div className="warehouse-lots" aria-label="仓库拍品">{auction.cards.map((card,index)=><button key={card.uid} className="warehouse-lot" style={{'--lot-index':index} as CSSProperties} onClick={()=>detail(card)} disabled={!opened} aria-label={`查看拍品 ${index+1} 的品相`}><span className="warehouse-card"><ConditionCard card={card}/></span><span>真品 · {money(marketValue(card,state))}</span></button>)}</div><div className="warehouse-lot-shelf"/></div>
        <div className={`warehouse-shutter${opened?' is-open':''}`} aria-hidden="true"><span>晴空仓储</span><i/><b>◆</b></div>
        {phase==='sealed'?<button className="warehouse-door-handle" onClick={()=>setPhase('opening')}>拉开仓库门 <ArrowRight size={18}/></button>:null}
      </div>
      <div className="warehouse-host"><div className="auction-speech"><b>拍卖师</b>{message?<p>{message}</p>:null}{phase==='opening'?<button className="night-text" onClick={()=>setPhase('bidding')}>跳过开场</button>:null}</div><TrainerSpriteImage visitorId="warehouse-auctioneer" className="auction-host-sprite"/><div className="auction-podium"><span>晴空拍卖行</span><Gavel size={24}/></div></div>
      <div className="warehouse-floor" aria-hidden="true"/>
      <div className="auction-crowd" aria-label="现场竞拍者">{auction.bidders.map((bidder,index)=><div key={bidder.name} className={`auction-spectator${motion==='rival'&&shown.leader===bidder.name?' is-raising':''}${shown.leader===bidder.name?' is-leading':''}`}><TrainerSpriteImage visitorId={`auction-rival-${bidder.name}`} className="auction-rival-sprite"/><span className="auction-number-paddle"><b>{String(index+1).padStart(2,'0')}</b></span><small>{bidder.name}</small></div>)}<div className={`auction-player${motion==='player'?' is-raising':''}`} aria-label="你的竞拍号牌"><span className="auction-number-paddle player-paddle"><b>08</b></span><small>你的号牌</small></div></div>
      {phase==='bidding'?<div className="auction-controls">{shown.status==='active'?<><button className="night-inspect" onClick={()=>setInspect(true)} disabled={busy}><ScanSearch size={18}/>查看拍品</button><button className="night-fold" disabled={blocked||busy} onClick={()=>act({type:'AUCTION_FOLD',auctionId:auction.id,round:auction.round,id:newId()},'你放下了号牌，本场未扣款。')}>放下号牌 · 退拍</button><button className="auction-bid-button" disabled={blocked||busy||state.cash<nextBid} onClick={bid}><span className="bid-button-paddle" aria-hidden="true">08</span><span><b>{busy?'等待落牌…':state.cash<nextBid?'资金不足':'举牌出价'}</b><strong>{money(busy?(pending.current?.bid??nextBid):nextBid)}</strong></span></button></>:<div className={`auction-verdict ${shown.status==='won'?'is-won':''}`} role="status"><BadgeCheck size={25}/><div><b>{shown.status==='won'?'落槌成交':'本场已退拍'}</b><span>{shown.status==='won'?`已支付 ${money(shown.currentBid)} · ${auction.cards.length} 张真卡已收入收藏册`:'本场支出 ¥0'}</span></div><button onClick={()=>setInspect(true)}>翻看拍品</button></div>}</div>:null}
      {motion==='hammer'?<div className="auction-hammer-effect" aria-hidden="true"><Gavel size={48}/><strong>成交！</strong></div>:null}
    </div>
    {inspect?<Modal title={`仓库拍品 · ${auction.cards.length} 张真卡`} wide onClose={()=>setInspect(false)}><p className="night-modal-note">整批估值 {money(auction.cards.reduce((sum,card)=>sum+marketValue(card,state),0))} · 可用现金 {money(state.cash)}{auction.status==='active'?` · 下次举牌 ${money(nextBid)}`:''}</p><div className="night-prize-gallery">{auction.cards.map(card=><MarketPrize key={card.uid} card={card} detail={detail} value={marketValue(card,state)}/>)}</div><details className="night-auction-record"><summary>现场叫价记录</summary>{auction.log.map((line,i)=><p key={i}>{line}</p>)}</details></Modal>:null}
  </>
}
