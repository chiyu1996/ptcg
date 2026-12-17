import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowRight, Clock3, Gavel, ScanSearch } from './PixelIcons'
import { TrainerSpriteImage } from './TrainerSpriteImage'
import { ConditionCard } from './ConditionCard'
import { Modal } from './Modal'

import { marketValue } from '../game/business'
import { money } from '../game/catalog'
import { WEEKLY_BIDDERS, WEEKLY_COMMISSION, WEEKLY_LOT_LIMIT, weeklyCardEligible, weeklySchedule } from '../game/weekly-auction'
import { TRAINER_SPRITES } from '../game/trainer-roster'
import { newId } from '../hooks/useGame'
import { displayName } from '../lib/locale'
import type { AfterHoursMarketProps } from './AfterHoursMarket'
import './weekly-auction.css'

const SPEEDS=[1,3,8] as const
export function WeeklyAuction({state,act,detail,blocked}:AfterHoursMarketProps&{blocked:boolean}) {
  const schedule=weeklySchedule(state.day),a=state.weeklyAuction?.week===schedule.week?state.weeklyAuction:undefined
  const [selecting,setSelecting]=useState(false),[selected,setSelected]=useState(''),[reserve,setReserve]=useState(''),[focus,setFocus]=useState(0),[visibleCards,setVisibleCards]=useState(16)
  const [speed,setSpeed]=useState<number>(1),[paused,setPaused]=useState(false)
  const latest=useRef({a,act});latest.current={a,act}
  const running=a?.phase==='running',finished=a?.phase==='finished',today=schedule.day===state.day
  useEffect(()=>{
    if(!running||paused||blocked)return
    const timer=setInterval(()=>{
      if(document.hidden||document.querySelectorAll('dialog[open]').length>1)return
      const {a,act}=latest.current
      if(a?.phase==='running')act({type:'ADVANCE_WEEKLY_AUCTION',week:a.week,step:a.step,id:`weekly-${a.week}-step-${a.step}`},'')
    },1200/speed)
    return()=>clearInterval(timer)
  },[running,paused,speed,blocked])
  const eligible=running||finished?[]:state.cards.filter(c=>weeklyCardEligible(c,schedule.week))
  const choice=eligible.find(c=>c.uid===selected)??eligible[0]
  const lots=a?.lots??[],active=lots.findIndex(l=>l.status==='active'),index=active>=0?active:Math.min(focus,Math.max(0,lots.length-1)),lot=lots[index]
  const leader=lot?.bidder,crowdPage=leader===undefined?0:Math.floor(leader/8)
  const sold=lots.filter(l=>l.status==='sold'),net=sold.reduce((n,l)=>n+(l.net??0),0)
  const canStart=today&&!blocked&&!!lots.length&&!running&&!finished
  const pickCard=(uid:string)=>{setSelected(uid);const card=eligible.find(c=>c.uid===uid);setReserve(card?String(Math.max(1,Math.round(marketValue(card,state)*.7))):'')}
  const openSubmission=()=>{if(choice)pickCard(choice.uid);setVisibleCards(16);setSelecting(true)}
  const submit=()=>{
    if(!choice)return
    if(act({type:'SUBMIT_WEEKLY_CARD',week:schedule.week,uid:choice.uid,reserve:Number(reserve),id:newId()},'卡牌已送入本周主题拍卖，开场前可以撤回。')!==false){setSelecting(false);setFocus(lots.length)}
  }
  const speech=finished?`本场结束！${sold.length} 件成交，${lots.filter(l=>l.status==='unsold').length} 件流拍，店长共到账 ${money(net)}。`:running?paused?'拍卖暂停。':lot?.calls?lot.bidder===undefined?`还有藏家感兴趣吗？询价${lot.calls===1?'一次':'两次'}……`:`${money(lot.currentBid)}，${lot.calls===1?'一次':'两次'}！还有更高的吗？`:leader!==undefined?`${String(leader+1).padStart(2,'0')}号，${WEEKLY_BIDDERS[leader]}出价 ${money(lot!.currentBid)}！`:'拍品登台！':null
  return <>
    <section className={`weekly-hall${running?' is-running':''}${finished?' is-finished':''}`} aria-label="每周主题拍卖会" data-weekly-phase={a?.phase??'registering'} data-weekly-step={a?.step??0}>
      <header className="weekly-marquee"><div><span>晴空镇 · 第 {schedule.week} 届收藏家之夜</span><h2>{schedule.theme.title}</h2></div><div className="weekly-date"><Clock3 size={18}/><span>第 {schedule.day} 天<br/><b>{today?'今晚开拍':`还有 ${schedule.day-state.day} 天`}</b></span></div></header>
      <div className="weekly-hall-body">
        <aside className="weekly-lot-rack"><h3>你的送拍拍品 <b>{lots.length} / {WEEKLY_LOT_LIMIT}</b></h3>{Array.from({length:WEEKLY_LOT_LIMIT},(_,i)=>{
          const item=lots[i]
          return item?<div key={item.card.uid} className={`weekly-rack-lot${i===index?' is-selected':''}`}><button className="weekly-rack-card" onClick={()=>setFocus(i)} aria-label={`查看第 ${i+1} 件送拍拍品`} disabled={running}><ConditionCard card={item.card}/><span>{String(i+1).padStart(2,'0')} · {item.status==='sold'?'已成交':item.status==='unsold'?'已退回':item.status==='active'?'竞价中':'候场'}</span></button>{!running&&!finished?<button className="weekly-withdraw" onClick={()=>act({type:'WITHDRAW_WEEKLY_CARD',week:schedule.week,uid:item.card.uid,id:newId()},'送拍卡已撤回收藏册。')}>撤回卡牌</button>:null}</div>:<button key={i} className="weekly-empty-slot" disabled={running||finished} onClick={openSubmission}><b>＋</b><span>送拍一张卡</span></button>
        })}</aside>
        <div className="weekly-theatre">
          <div className="weekly-curtain curtain-left" aria-hidden="true"/><div className="weekly-curtain curtain-right" aria-hidden="true"/>
          <div className="weekly-stage-lights" aria-hidden="true"><i/><i/><i/></div>
          <div className="weekly-spotlight" aria-hidden="true"/>
          <div className="weekly-card-plinth">{lot?<><button className="weekly-stage-card" onClick={()=>detail(lot.card)} aria-label="鉴赏当前送拍拍品"><ConditionCard card={lot.card}/></button><div className="weekly-card-label"><strong>{displayName(lot.card.name)}</strong><span>{lot.card.grade?`${lot.card.gradingAgency??'评级'} ${lot.card.grade} 分`:`${lot.card.rarity??'收藏卡'} · 未评级`}</span></div></>:<div className="weekly-empty-plinth"><Gavel size={46}/><strong>暂无拍品</strong></div>}<div className="weekly-pedestal"><i/></div></div>
          <div className="weekly-host">{speech?<div className="weekly-host-speech"><b>拍卖师</b><p aria-live={speed===8?'off':'polite'}>{speech}</p></div>:null}<TrainerSpriteImage visitorId="weekly-auction-host" className="weekly-host-sprite"/><div className="weekly-host-podium"><Gavel size={20}/><span>晴空拍卖行</span></div></div>
          <div className="weekly-crowd" aria-label="现场竞拍者"><span className="weekly-crowd-label">24 位藏家 {running?'· 竞价中':finished?'· 谢幕':'· 等待开场'} <small>号牌 {crowdPage*8+1}–{crowdPage*8+8}</small></span><div className="weekly-crowd-row">{WEEKLY_BIDDERS.slice(crowdPage*8,crowdPage*8+8).map((name,i)=>{
            const bidder=crowdPage*8+i,leading=running&&leader===bidder
            return <div key={bidder} className={`weekly-bidder${leading?' is-raising':''}`} style={{'--seat':i} as CSSProperties}><TrainerSpriteImage visitorId={`weekly-${schedule.week}-${bidder}`} spriteId={TRAINER_SPRITES[(schedule.week*31+bidder*13)%TRAINER_SPRITES.length].id} className="weekly-bidder-sprite"/><b className="weekly-paddle">{String(bidder+1).padStart(2,'0')}</b><small>{name}</small></div>
          })}</div></div>
        </div>
        <aside className="weekly-ticket"><span className="weekly-ticket-heading">送拍条件</span><h3>{schedule.theme.condition}</h3><small>收藏册内的自有真卡或评级卡</small><div className="weekly-price-ticket"><span>{lot?.status==='sold'?'落槌价':running?'当前叫价':'保留价'}</span><strong>{money(lot?.status==='sold'?lot.gross??0:running?lot?.currentBid||lot?.reserve||0:lot?.reserve??0)}</strong><span>{lot?`估值 ${money(lot.estimate)}`:'待定'}</span>{lot?.status==='sold'?<b>佣金 {money(lot.fee??0)} · 到账 {money(lot.net??0)}</b>:<b>成交佣金 {WEEKLY_COMMISSION*100}% · 流拍不收费</b>}</div>{a?.log.length?<div className="weekly-call-log" aria-label="拍卖现场记录"><h4>竞价记录</h4>{a.log.slice(-4).reverse().map((text,i)=><p key={`${a.step}-${i}`}>{text}</p>)}</div>:null}</aside>
      </div>
      <footer className="weekly-controls"><span>{finished?`拍卖结束 · 共到账 ${money(net)}`:running?`第 ${index+1} / ${lots.length} 件 · ${lot?.bids??0} 次举牌`:`已送拍 ${lots.length} 件 · ${eligible.length} 张收藏符合条件`}</span>{running?<><button className="weekly-pause" onClick={()=>setPaused(p=>!p)}>{paused?'继续拍卖':'暂停拍卖'}</button><button className="weekly-speed" aria-label={`拍卖速度：${speed}倍`} onClick={()=>setSpeed(SPEEDS[(SPEEDS.indexOf(speed as typeof SPEEDS[number])+1)%SPEEDS.length])}>快进 <b>{speed}×</b></button></>:finished?<b className="weekly-finished-stamp">本周已落槌</b>:<><button className="weekly-submit" disabled={lots.length>=WEEKLY_LOT_LIMIT} onClick={openSubmission}>挑选送拍卡 <ScanSearch size={16}/></button><button className="weekly-start" disabled={!canStart} onClick={()=>{setPaused(false);act({type:'START_WEEKLY_AUCTION',week:schedule.week,id:newId()},'')}}><Gavel size={18}/>{!today?`第 ${schedule.day} 天开拍`:blocked?'接待完来客后开场':'入场 · 开始拍卖'}<ArrowRight size={17}/></button></>}</footer>
    </section>
    {selecting?<Modal title={`本周送拍 · ${schedule.theme.title}`} onClose={()=>setSelecting(false)} wide><div className="weekly-submission"><div className="weekly-picker" aria-label="可送拍的收藏">{eligible.length?eligible.slice(0,visibleCards).map(card=><button key={card.uid} aria-pressed={choice?.uid===card.uid} onClick={()=>pickCard(card.uid)}><ConditionCard card={card}/><span>{displayName(card.name)}</span><b>{money(marketValue(card,state))}</b></button>):<p>暂无符合本周条件的卡牌</p>}{eligible.length>visibleCards?<button className="weekly-picker-more" onClick={()=>setVisibleCards(n=>n+16)}>再翻 16 张（还有 {eligible.length-visibleCards} 张）</button>:null}</div><div className="weekly-submission-terms"><h3>{schedule.theme.condition}</h3><p>{schedule.theme.description}</p>{choice?<><strong>{displayName(choice.name)}</strong><label>设置保留价<input type="number" min="1" max="1000000" step="1" value={reserve} aria-label="送拍保留价" onChange={e=>setReserve(e.target.value)}/></label><button className="weekly-recommend" onClick={()=>pickCard(choice.uid)}>建议起拍 {money(Math.max(1,Math.round(marketValue(choice,state)*.7)))}</button><p>成交佣金 {WEEKLY_COMMISSION*100}% · 流拍免费退卡</p><button className="night-action" disabled={lots.length>=WEEKLY_LOT_LIMIT||!Number.isSafeInteger(Number(reserve))||Number(reserve)<1||Number(reserve)>1_000_000} onClick={submit}>确认送拍 <ArrowRight size={17}/></button></>:<p>仅接收自有且已确认真实的卡牌。</p>}</div></div></Modal>:null}
  </>
}
