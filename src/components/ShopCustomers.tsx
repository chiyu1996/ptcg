import { useEffect, useRef, useState } from 'react'
import { Banknote, DoorOpen, Footprints, Pause, Play, Users } from './PixelIcons'
import { customerName } from '../game/reception'
import { money } from '../game/catalog'
import { newId } from '../lib/crypto-random'
import { OwnerStatus, CounterDesk, type CounterAct } from './CounterDesk'
import { CustomerAvatar } from './CustomerAvatar'
import type { Card, GameState, OwnedCard } from '../game/types'
import '../styles/global/customers.css'
export function ShopCustomers({state,act,detail,blocked}:{state:GameState;act:CounterAct;detail:(card:Card|OwnedCard)=>void;blocked:boolean}) {
  const [running,setRunning]=useState(true),[visible,setVisible]=useState(()=>!document.hidden)
  const latestAct=useRef(act)
  useEffect(()=>{latestAct.current=act},[act])
  useEffect(()=>{const update=()=>setVisible(!document.hidden);document.addEventListener('visibilitychange',update);return()=>document.removeEventListener('visibilitychange',update)},[])
  const r=state.reception,guest=r?.active,active=running&&visible&&!blocked
  useEffect(()=>{
    if(!active||!r)return
    if(guest&&guest.stage!=='arriving')return
    if(!guest&&!r.queue.length)return
    const timer=setTimeout(()=>latestAct.current({type:guest?'SEAT_CUSTOMER':'NEXT_CUSTOMER',id:newId()},guest?'顾客已来到柜台，请决定如何交易。':'门铃响了，一位顾客正在进店。'),guest?1500:1000)
    return()=>clearTimeout(timer)
  },[active,r?.day,guest?.id,guest?.stage,r?.queue.length])
  const served=[...(r?.completed??[]),...(guest?.stage==='resolved'?[guest]:[])]
  const sales=served.filter(v=>v.result==='sold'),cash=served.reduce((n,v)=>n+(v.amount??0),0)
  const atCounter=guest&&guest.stage!=='arriving'
  return <section className="shop-customers unified-reception" aria-label="小店逐位接客">
    <OwnerStatus state={state} act={act}/>
    <div className="customers-heading"><div><span className={`live-dot ${active?'':'dot-paused'}`}/><strong>小店来客 · 买卖同一扇门</strong><span className="customer-live-label">一次一位 · 柜台议价 · 刷新保留</span></div><button className="text-button" aria-pressed={!running} onClick={()=>setRunning(v=>!v)}>{running?<Pause size={12}/>:<Play size={12}/>} {running?'暂停迎客':'继续迎客'}</button></div>
    <div className="reception-layout"><div className="reception-scene-wrap"><div className="customer-scene" data-stage={guest?.stage??'idle'} data-motion={active?'running':'paused'} aria-label="买家、卖家与寄售顾客依次进店至柜台">
      <div className="scene-floor"/><div className="scene-door"><DoorOpen size={27} strokeWidth={1.3}/><span>欢迎光临</span></div><div className="scene-display"><div><i/><i/><i/><i/><i/></div><span>卡牌精选</span></div><div className={`scene-counter ${guest?.result==='sold'||guest?.result==='bought'?'checkout-success':''}`}><Banknote size={23}/><span>议价柜台</span></div><div className="scene-route"><Footprints size={12}/><span>进店</span><i/><span>看卡</span><i/><span>议价</span></div>
      {guest?<div key={guest.id} className={`scene-guest stage-${atCounter?'checkout':'enter'}`}><div className={`customer-receipt ${guest.stage==='resolved'?'receipt-visible':''}`}>{guest.result==='sold'?`+${money(guest.amount??0)}`:guest.result==='bought'?`−${money(-(guest.amount??0))}`:guest.result==='exposed'?'假卡被识破':guest.result==='consigned'?'接受寄售':'下次再会'}</div><CustomerAvatar visitorId={guest.id} spriteId={guest.trainerSprite} bag={guest.result==='sold'}/><span className="guest-name">{customerName(state,guest)}</span></div>:null}
      {!active?<span className="scene-pause-label">{!running?'已暂停迎客':'暂停中'}</span>:null}
    </div><div className="reception-queue"><Users size={14}/><span>今日接待 <b>{served.length}</b> 位 · 门外等候 <b>{r?.queue.length??0}</b> 位</span></div><p className="customer-hint">{!r?'正在根据可用卡池准备今天的来客。':'完成这位顾客的交易后，再迎接下一位。切换页面不会丢失会话，日终未完成的来客离开。'}</p></div>
    <CounterDesk key={guest?.id??'empty'} state={state} act={act} detail={detail} blocked={blocked}/></div>
    <div className="customers-today"><span>已售出 <b>{sales.length}</b> 件</span><span>已收卡 <b>{served.filter(v=>v.result==='bought').length}</b> 张</span><span>已寄售 <b>{served.filter(v=>v.result==='consigned').length}</b> 张</span><strong>{cash>=0?'+':'−'}{money(Math.abs(cash))}</strong></div>
    {served.length?<div className="reception-history" aria-label="柜台接待记录">{served.slice(-3).reverse().map(v=><div key={v.id}><span>{customerName(state,v)} · {v.kind==='buy'?'买家':v.kind==='sell'?'卖家':'寄售'}</span><strong>{v.result==='sold'?'已售出':v.result==='bought'?'已收购':v.result==='consigned'?'已寄售':v.result==='exposed'?'假卡被识破':'未成交'}</strong></div>)}</div>:null}
  </section>
}
