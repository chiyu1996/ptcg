import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, BadgeCheck, Gavel, ScanSearch } from './PixelIcons'
import { AuctionHall, AuctionChat, Portrait } from './AuctionHall'
import { ConditionCard } from './ConditionCard'
import { Modal } from './Modal'
import { BookPager } from './SceneFurniture'
import { useWindowActive } from '../hooks/useWindow'

import { marketValue } from '../game/business'
import { money } from '../game/catalog'
import { auctioneer } from '../game/story/auctions'
import { weeklyBidders, WEEKLY_COMMISSION, WEEKLY_LOT_LIMIT, suggestedWeeklyReserve, weeklyCardEligible, weeklySchedule } from '../game/weekly-auction'
import { newId } from '../lib/crypto-random'
import { displayName } from '../lib/locale'
import type { AfterHoursMarketProps } from './AfterHoursMarket'
import '../styles/components/weekly-auction.css'

const SPEEDS=[1,3,8] as const
const PAGE_SIZE=8
export function WeeklyAuction({state,act,detail,blocked}:AfterHoursMarketProps&{blocked:boolean}) {
  const schedule=weeklySchedule(state.day),a=state.weeklyAuction?.day===state.day?state.weeklyAuction:undefined
  const [selecting,setSelecting]=useState(false),[selected,setSelected]=useState(''),[reserve,setReserve]=useState(''),[focus,setFocus]=useState(0)
  const [descending,setDescending]=useState(true),[page,setPage]=useState(1)
  const [speed,setSpeed]=useState<(typeof SPEEDS)[number]>(1),[paused,setPaused]=useState(false)
  const latest=useRef({a,act});latest.current={a,act}
  const running=a?.phase==='running',finished=a?.phase==='finished',today=schedule.day===state.day
  const visible=useWindowActive()
  useEffect(()=>{
    if(!visible||!running||paused||blocked)return
    const timer=setInterval(()=>{
      if(document.hidden)return
      const {a,act}=latest.current
      if(a?.phase==='running')act({type:'ADVANCE_WEEKLY_AUCTION',week:a.week,step:a.step,id:`weekly-${a.week}-step-${a.step}`},'')
    },1200/speed)
    return()=>clearInterval(timer)
  },[visible,running,paused,speed,blocked])
  const eligible=useMemo(()=>running||finished?[]:state.cards.filter(c=>weeklyCardEligible(c,schedule.week))
    .map(card=>({card,estimate:marketValue(card,state)}))
    .sort((a,b)=>descending?b.estimate-a.estimate:a.estimate-b.estimate),[state,schedule.week,running,finished,descending])
  const pages=Math.max(1,Math.ceil(eligible.length/PAGE_SIZE)),sheet=Math.min(page,pages)
  const choice=eligible.find(({card})=>card.uid===selected)
  const lots=a?.lots??[], active=lots.findIndex(l=>l.status==='active')
  const index=active>=0?active:Math.min(focus,Math.max(0,lots.length-1)), lot=lots[index]
  const bidders=weeklyBidders(state)
  const leader=lot?.bidder
  const sold=lots.filter(l=>l.status==='sold'),net=sold.reduce((n,l)=>n+(l.net??0),0)
  const canStart=today&&!blocked&&!!lots.length&&!running&&!finished
  const pickCard=({card}:typeof eligible[number])=>{
    setSelected(card.uid)
    setReserve(String(suggestedWeeklyReserve(card,state)))
  }
  const openSubmission=()=>{
    if(!choice&&eligible.length){pickCard(eligible[0]);setPage(1)}
    setSelecting(true)
  }
  const submit=()=>{
    if(!choice)return
    if(act({type:'SUBMIT_WEEKLY_CARD',week:schedule.week,uid:choice.card.uid,reserve:Number(reserve),id:newId()},'卡牌已送拍，开场前可以撤回。')!==false){setSelecting(false);setFocus(lots.length);setSelected('')}
  }
  const phase=a?.phase??'registering', registration=phase==='registering'
  const amount=lot?.status==='sold'?lot.gross:lot?.currentBid||lot?.reserve
  const priceLabel=registration?'今日送拍主题':lot?.status==='unsold'?'已流拍':lot?.status==='sold'?'落槌成交':
    leader===undefined?'保留价':bidders[leader]+' 领先'
  const firstSeat=leader===undefined?0:Math.floor(leader/3)*3
  const withdraw=()=>{
    if(lot)act({type:'WITHDRAW_WEEKLY_CARD',week:schedule.week,uid:lot.card.uid,id:newId()},'送拍卡已撤回收藏册。')
  }
  return <>
    <AuctionHall title="主题送拍" index={index} label={priceLabel}
      sale={{phase,step:a?.step??0}} phase={registration?'registering':running?'bidding':'settled'}
      value={registration?schedule.theme.title:amount?money(amount):'—'}
      caption={<>
        <div><span><BadgeCheck size={16}/>{lot?displayName(lot.card.name):schedule.theme.condition}</span>
          {lot&&<span>{registration?'保留价':lot.status==='sold'?'到账':'估值'} <b>{money(registration?lot.reserve:lot.net??lot.estimate)}</b></span>}
        </div>
        {lot&&(registration?<button className="weekly-withdraw" onClick={withdraw}>撤回这张卡</button>
          :<button onClick={()=>detail(lot.card)}><ScanSearch size={16}/>查看拍品</button>)}
      </>}
      status={registration?'等待送拍':finished?'本场结束':paused?'已暂停':`第 ${index+1} / ${lots.length} 件`}
      seats={bidders.slice(firstSeat,firstSeat+3).map((name,i)=>
        <span key={name} className={firstSeat+i===leader?'is-leading':''}><Portrait name={name}/>
          <span>{name}<small>{String(firstSeat+i+1).padStart(2,'0')} 号</small></span>
        </span>)}
      chat={<AuctionChat revision={a?.log} quiet={speed===8}>
        <div className="bid-line"><Portrait name={auctioneer}/><div><small>{auctioneer}</small>
          <div className="bid-bubble">{registration?
            <>今天征集<b>{schedule.theme.title}</b>。从卡册选 1–3 张卡，逐张设置保留价。成交收取 {WEEKLY_COMMISSION*100}% 佣金，流拍免费退回。</>:
            <>本场共 {lots.length} 件拍品，{bidders.length} 位藏家参与竞价。</>}</div>
        </div></div>
        {a?.log.map((line,i)=>{
          const offer=/^(\d+)号 (.+?) · 出价 ¥(\d+)$/.exec(line)
          const key=a.step-a.log.length+i
          return offer?<div key={key} className="bid-line">
            <Portrait name={offer[2]}/><div><small>{offer[2]} {offer[1]} 号</small>
              <div className="bid-bubble">出价 <b>{money(Number(offer[3]))}</b></div>
            </div></div>:<div key={key} className="bid-notice">{line}</div>
        })}
      </AuctionChat>}
      controls={finished?<div className="bid-result weekly-controls" role="status"><Gavel size={22}/><div>
        <b>本场到账 {money(net)}</b><span>成交 {sold.length} 件 · 退回 {lots.length-sold.length} 件</span>
      </div></div>:<div className="bid-compose weekly-controls">
        {running?<><div><span>已成交 {sold.length} 件</span><span>已到账 <b>{money(net)}</b></span></div>
          <button className="weekly-pause" onClick={()=>setPaused(p=>!p)}>{paused?'继续拍卖':'暂停拍卖'}</button>
          <button className="weekly-speed auction-bid-button" aria-label={`拍卖速度：${speed}倍`} onClick={()=>setSpeed(SPEEDS[(SPEEDS.indexOf(speed)+1)%SPEEDS.length])}>快进 <b>{speed}×</b></button>
        </>:<><div><span>已送拍 <b>{lots.length} / {WEEKLY_LOT_LIMIT}</b></span><span>可选 {eligible.length} 张</span></div>
          <button className="weekly-submit" disabled={lots.length>=WEEKLY_LOT_LIMIT||!eligible.length} onClick={openSubmission}>从卡册挑选</button>
          <button className="weekly-start auction-bid-button" disabled={!canStart} onClick={()=>act({type:'START_WEEKLY_AUCTION',week:schedule.week,id:newId()},'')}><Gavel size={17}/>开始拍卖</button>
        </>}
      </div>}>
      {Array.from({length:registration?WEEKLY_LOT_LIMIT:lots.length},(_,i)=>{
        const item=lots[i]
        if(!item)return <button className="weekly-empty-slot" key={i} disabled={!eligible.length} onClick={openSubmission} aria-label={`从卡册选择第 ${i+1} 件拍品`}>
          <b>＋</b><span>放入卡牌</span></button>
        return <button key={item.card.uid} aria-current={i===index}
          className={`weekly-stage-card lot-${item.status}`} onClick={()=>registration||finished?setFocus(i):detail(item.card)}
          aria-label={`第 ${i+1} 件 · ${displayName(item.card.name)}`}>
          <ConditionCard card={item.card} eager/>
          <span>{item.status==='sold'?'已成交':item.status==='unsold'?'已退回':item.status==='active'?'竞拍中':money(item.reserve)}</span>
        </button>
      })}
    </AuctionHall>
    {selecting&&<Modal title={`今日送拍 · ${schedule.theme.title}`} onClose={()=>setSelecting(false)} wide>
      <div className="weekly-submission">
        <section className="weekly-candidates" aria-label="可送拍的收藏">
          <header>
            <strong>符合主题 · {eligible.length} 张</strong>
            <select aria-label="送拍估值排序" value={descending?'desc':'asc'}
              onChange={event=>{setDescending(event.target.value==='desc');setPage(1)}}>
              <option value="desc">估值从高到低</option>
              <option value="asc">估值从低到高</option>
            </select>
          </header>
          <div className="weekly-picker">
            {eligible.slice((sheet-1)*PAGE_SIZE,sheet*PAGE_SIZE).map(item=>
              <button key={item.card.uid} aria-pressed={selected===item.card.uid}
                onClick={()=>{if(item.card.uid!==selected)pickCard(item)}}>
                <ConditionCard card={item.card}/>
                <span>{displayName(item.card.name)}</span><b>{money(item.estimate)}</b>
              </button>)}
            {!eligible.length&&<p>暂无符合今日条件的卡牌</p>}
          </div>
          <BookPager page={sheet} pages={pages} onChange={setPage} label="送拍选卡翻页"/>
        </section>
        <div className="weekly-submission-terms">
          <h3>{schedule.theme.condition}</h3><p>{schedule.theme.description}</p>
          {choice?<><strong>{displayName(choice.card.name)} · 估值 {money(choice.estimate)}</strong>
            <label>设置保留价<input type="number" min="1" max="1000000" step="1"
              value={reserve} aria-label="送拍保留价" onChange={e=>setReserve(e.target.value)}/></label>
            <button className="weekly-recommend" onClick={()=>pickCard(choice)}>建议起拍 {money(suggestedWeeklyReserve(choice.card,state))}</button>
            <p>成交佣金 {WEEKLY_COMMISSION*100}% · 流拍免费退卡</p>
            <button className="night-action" disabled={blocked||lots.length>=WEEKLY_LOT_LIMIT||!Number.isSafeInteger(Number(reserve))||Number(reserve)<1||Number(reserve)>1_000_000}
              onClick={submit}>确认送拍 <ArrowRight size={17}/></button>
          </>:<p>仅接收自有且已确认真实的卡牌。</p>}
        </div>
      </div>
    </Modal>}
  </>
}
