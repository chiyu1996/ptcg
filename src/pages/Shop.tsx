import { visitPresentation, visits } from '../game/story/visits'
import { recommendationChoices } from '../game/shopping'
import { displayName } from '../lib/locale'
import { ArrowRight, Calendar, Check, Coins, Eye, Gavel, Heart, MessageCircle, Pause, Play, Settings2, ShoppingBag } from '../components/PixelIcons'
import { levelOf } from '../game/engine'
import { shopTier } from '../game/shop-tiers'
import { ownerOf, skillLevel } from '../game/owner'
import { counterCard, customerName, hasMoreCards } from '../game/reception'
import { waitingStockBuyer } from '../game/shopping'
import { activeStaff, staffOf } from '../game/staff'
import { money } from '../game/catalog'
import { newId } from '../lib/crypto-random'
import { useReception } from '../hooks/useReception'
import { ShopObjects } from '../components/ShopObjects'
import { ShopEnvironment } from '../components/ShopEnvironment'
import { SaleCabinet } from '../components/SaleCabinet'
import { ShopDisplay } from '../components/ShopDisplay'
import { TrainerPortrait } from '../components/TrainerPortrait'
import { GameCounter } from '../components/GameCounter'
import { CounterTradeWindow } from '../components/CounterTradeWindow'
import { useWindowActive } from '../hooks/useWindow'
import { PoliceResponse } from '../components/PoliceResponse'
import { SettlementTray } from '../components/SettlementTray'
import { closingVisit, residentVisit, RESIDENT } from '../game/resident'
import { FEATURE_LEVELS, featureUnlocked } from '../game/unlocks'
import { nightFinished } from '../game/after-hours-visit'
import { ResidentCounter } from '../components/ResidentCounter'
import { SupplyCounter } from '../components/SupplyCounter'
import { LockKeyhole, UserRound } from '../components/PixelIcons'
import type { ViewProps } from '../ui-types'
import '../styles/components/multi-counter.css'
import '../styles/pages/shop-counter.css'
import { useEffect, useState } from 'react'

export default function Shop(p: ViewProps & { closeDay: () => void; settings: () => void; calendar: () => void }) {
  const { state } = p
  const firstBox=state.day===1&&!state.packsOpened&&!state.cards.length&&!state.listings.length&&
    (state.stock['pack:ja:SV8a']?.freePacks??0)>=20
  const [managing,setManaging]=useState(false)
  const [earlyDay,setEarlyDay]=useState<number>()
  const shopActive = useWindowActive()
  const finishedNight = nightFinished(state)
  const busy = !shopActive || p.shopBlocked || managing
  const blocked = busy || finishedNight
  const mentor=residentVisit(state),supplier=closingVisit(state,earlyDay===state.day)
  const special=mentor??supplier,host=supplier??RESIDENT,occupied=blocked||!!special
  const [tradeVisit,setTradeVisit]=useState<string>()
  const { running, setRunning, active, guest, reception } = useReception(state, p.act, occupied, tradeVisit)
  const owner = ownerOf(state), card = counterCard(state), listing = state.listings.find(l => l.id === guest?.listingId)
  const choices=guest?.wish&&!listing&&!card?recommendationChoices(state,guest):[]
  const resolved = guest?.stage === 'resolved'
  const happy = guest?.result === 'sold' || guest?.result === 'bought' || guest?.result === 'consigned'
  const served = (reception?.completed.length ?? 0) + (reception?.retailCompleted?.length ?? 0) + (resolved && !hasMoreCards(guest) ? 1 : 0)
    + (state.customerVisits?.filter(v=>v.listingId.startsWith('pickup-')).length??0)
  const retail = reception?.retail
  const retailQueue = reception?.retailQueue?.length ?? 0
  const cashier = activeStaff(state, 'cashier')
  const stockBuyer=waitingStockBuyer(state)
  const location=shopTier(state)
  const visitId=special?.id??guest?.id
  const tradeOpen=!!tradeVisit&&tradeVisit===visitId
  const finished=resolved&&!hasMoreCards(guest)
  const autoVisit=mentor?.kind==='opening'?mentor.id:supplier?.id
  useEffect(()=>{setTradeVisit(autoVisit)},[autoVisit])
  useEffect(()=>{if(!special&&finished)setTradeVisit(undefined)},[finished,special])
  const night=state.businessClosedDay===state.day
  const street=featureUnlocked(state,'afterHours')
  const closeDay=()=>{
    if(closingVisit(state,true))setEarlyDay(state.day)
    else p.closeDay()
  }
  const presentation=special ? visitPresentation(special) : undefined
  return <div className="game-shop multi-counter-shop counter-scene shop-material" data-shop-tier={location.tier} data-stage={guest?.stage ?? 'idle'} data-motion={active ? 'running' : 'paused'} data-night={night}>
    <ShopEnvironment tier={location.tier}/>
    <div className="room-vignette"/>
    {!finishedNight && <button className="backstreet-door" aria-label="小店后街" aria-describedby="street-status" disabled={blocked||!street} data-open={night&&street} onClick={()=>p.navigate('operations')}>
      {street?<Gavel size={19}/>:<LockKeyhole size={16}/>}<span>后街</span>
      <small id="street-status">{!street?`Lv.${FEATURE_LEVELS.afterHours} 开放`:night?'前往 →':'打烊后开放'}</small>
    </button>}
    <header className="game-hud">
      <div className="shop-sign">
        <button onClick={p.settings} aria-label="存档设置" title="存档设置"><Settings2 size={22}/></button>
        <h1>{location.name}</h1>
        <button className="shop-level shop-location" disabled={finishedNight} aria-label="查看店铺与登顶主线" title={location.area+' · 店铺搬迁'} onClick={()=>p.navigate('journey')}>
          <span>Lv.{levelOf(state)}</span><b aria-hidden="true">{location.tier===7?'♛':'↗'}</b>
        </button>
      </div>
      <div className="hud-wallet" aria-label="可用资金"><span className="coin-seal"><Coins size={25}/></span><div><strong>{money(state.cash)}</strong></div><span className="hud-save" title="每日结算时保存"><Check size={12}/><span className="sr-only">每日结算时保存</span></span></div>
      <div className="day-ticket">
        <button type="button" className="open-calendar" disabled={finishedNight} aria-label={`查看经营日历，第 ${state.day} 天`} aria-haspopup="dialog" title="查看经营日历" onClick={p.calendar}>
          <Calendar size={22}/><strong>第 {String(state.day).padStart(2, '0')} 天{night?' · 夜':''}</strong>
        </button>
        <button aria-label={night?'每日结算':'打烊'} disabled={finishedNight?busy:occupied} onClick={closeDay}>{finishedNight?'打烊结算':night?'结算':'打烊'} <ArrowRight size={15}/></button>
      </div>
    </header>
    <ShopDisplay listings={state.listings} cabinet={location.cabinet} blocked={blocked} detail={p.detail} shelves={()=>state.listings.length?setManaging(true):p.navigate('shelves')}/>
    {finishedNight ? <div className="counter-idle-note night-complete" role="status">今晚的活动已结束，点击「打烊结算」进入明天。</div> : <>
    {managing&&<SaleCabinet p={p} close={()=>setManaging(false)}/> }
    <div className="counter-service-window" aria-label="单人接待窗口"><div className="service-window-interior" aria-hidden="true"/>
    {special?<button className="counter-character character-negotiating resident-character" aria-label={`与${host.name}交谈`} disabled={blocked} onClick={()=>setTradeVisit(visitId)}><TrainerPortrait visitorId={host.visitorId} spriteId={host.sprite} happy={special.kind==='upgrade'||special.kind==='opening'}/></button>:guest ? <button type="button" key={`portrait-${guest.id}`} className={`counter-character character-${guest.stage}${resolved&&!hasMoreCards(guest)?' character-leaving':''}${guest.result==='reported'?' character-reported':''}`} aria-label="查看顾客心理特征" title="人物档案" disabled={blocked} onClick={event=>p.inspectCustomer(guest,event.currentTarget)}>{guest.result==='reported'?<PoliceResponse guest={guest}/>:<TrainerPortrait visitorId={guest.id} spriteId={guest.trainerSprite} happy={happy}/>}</button> : null}
    <div className="service-window-sill" aria-hidden="true"/></div>
    {special||guest?<section className={`customer-speech ${!special&&guest?.result === 'exposed' ? 'speech-warning' : ''}`} aria-label="顾客对话">
      <div className="speech-name"><span>{presentation?presentation.label:guest?.result==='reported'?'警方到场':guest ? guest.kind === 'buy' ? '来逛逛' : guest.kind === 'sell' ? '卖家来访' : '寄售委托' : '营业状态'}</span>{!special&&guest?<button className="speech-profile-trigger" aria-label={`查看${customerName(state,guest)}的人物档案`} disabled={blocked} onClick={event=>p.inspectCustomer(guest,event.currentTarget)}><strong>{customerName(state,guest)}</strong><UserRound size={13}/></button>:special?<strong>{host.name}</strong>:null}</div>
      <p className="counter-dialogue" role="status">{presentation?.greeting??guest?.message}</p>
      <span className="speech-tail"/>
    </section>:null}
    {cashier || retail || retailQueue ? <aside className="retail-counter-lane" aria-label="独立收银柜台" data-retail-customer={retail?.id}>
      <ShoppingBag size={20}/>
      <div><strong>{retail ? customerName(state, retail) : '收银柜台'}<span>{retail ? retail.items?.length===0?'本次未选购':`第 ${(retail.itemIndex ?? 0) + 1} / ${retail.items?.length ?? 1} 张` : '待客中'}</span></strong><small>{retail ? retail.stage === 'arriving' ? '顾客入座' : retail.stage === 'resolved' ? retail.result === 'sold' ? '本张已结账' : '本次选购结束' : '收银员正在处理' : `收银门槛 ${money(staffOf(state).highPriceThreshold)}`}<span>等候 {retailQueue} 位</span></small></div>
    </aside> : null}
    {special||guest?<CounterTradeWindow visitId={special?.id??guest!.id} title={presentation?.title??`柜台交易 · ${customerName(state,guest!)}`} blocked={blocked} open={tradeOpen} onClose={()=>setTradeVisit(undefined)}>
      {supplier?<SupplyCounter key={supplier.id} visit={supplier} p={p} blocked={blocked}/>:mentor?<ResidentCounter key={mentor.id} state={state} visit={mentor} blocked={blocked} act={p.act} navigate={page=>{if(page==='packs')p.selectSet('SV8a');p.navigate(page)}}/>:<>
        <GameCounter key={`trade-${guest?.id}`} state={state} act={p.act} blocked={blocked} closeDay={closeDay} afterHours={featureUnlocked(state,'afterHours')?() => p.navigate('operations'):undefined} restock={()=>p.navigate('shelves')} detail={p.detail}/>
      </>}
    </CounterTradeWindow>:<div className="counter-idle-note"><span>{reception?.queue.length?'等候下一位':retail||retailQueue?'收银中':'今日接待完毕'}</span>{featureUnlocked(state,'afterHours')&&!reception?.queue.length&&!retail&&!retailQueue?<button disabled={blocked} onClick={()=>p.navigate('operations')}>去后街 <ArrowRight size={15}/></button>:null}</div>}
    {special&&!tradeOpen?<div className="counter-stock-actions"><button className="button primary" disabled={blocked} onClick={()=>setTradeVisit(visitId)}>继续与{host.name}交谈</button></div>:null}
    {!special&&stockBuyer&&stockBuyer.id!==guest?.id?<button className="stock-alert" disabled={blocked} onClick={()=>p.navigate('shelves')}><ShoppingBag size={17}/><span>货架缺货</span><b>补货 →</b></button>:null}
    <details className="owner-pocket" aria-label="店主能力与体力"><summary><Heart size={14}/><span>体力 <b data-owner-stamina>{owner.stamina}</b></span><progress max={100} value={owner.stamina} aria-label="店主体力"/><span>信誉 <b data-owner-reputation>{owner.reputation}</b></span><span className="owner-expand">▾</span></summary><div className="owner-pocket-content"><div className="pocket-skills"><span><Eye size={15}/>鉴赏 <b>Lv.{skillLevel(owner.appraisalXp)}</b></span><span><MessageCircle size={15}/>谈话 <b>Lv.{skillLevel(owner.conversationXp)}</b></span></div></div></details>
    {!special&&guest&&(card||listing)?<section className="counter-workmat settlement-tray" aria-label="柜台卡牌检查区">
      <SettlementTray state={state} guest={guest} card={card} blocked={blocked} detail={p.detail} trade={index=>{if(index!==(guest.itemIndex??0))p.act({type:'NEXT_CARD',id:newId()},'');setTradeVisit(visitId)}}/>
    </section>:null}
    {!special&&guest&&!card&&!listing&&guest.stage!=='resolved'?<div className="counter-stock-actions">{guest.wish&&<select className="recommend-pick" aria-label="从货架推荐卡牌" disabled={blocked} value="" onChange={e=>p.act({type:'RECOMMEND_CARD',guestId:guest.id,listingId:e.target.value,id:newId()},'')&&setTradeVisit(guest.id)}>
        <option value="" disabled>{choices.length?'选择符合需求的卡':'暂无符合需求的卡'}</option>
        {choices.map(l=><option key={l.id} value={l.id}>{displayName(l.name,l.card!.language)} · {l.card!.setId} #{l.card!.localId} · ¥{l.price}</option>)}
      </select>}<button className={firstBox?'button primary':'button secondary'} disabled={blocked} onClick={()=>{if(firstBox)p.selectSet('SV8a');p.navigate(firstBox?'packs':'shelves')}}>{firstBox?visits.opening.openBox:'补充货架'}</button><button className="text-button" disabled={blocked} onClick={()=>p.act({type:'DISMISS_CUSTOMER',id:newId()},'')}>送客</button></div>:null}
    <div className="shop-queue-control"><span><i/>接待 {served} 位 <em>·</em> 等候 {(reception?.queue.length ?? 0) + retailQueue} 位</span><button onClick={() => setRunning(v => !v)} aria-label={running ? '暂停迎客' : '继续迎客'} aria-pressed={!running}>{running ? <Pause size={13}/> : <Play size={13}/>}<span>{running ? '暂停迎客' : '继续迎客'}</span></button></div>
    </>}
    <div className="counter-furniture" aria-hidden="true"><div className="counter-top"><i/><i/><i/></div><div className="counter-front"><span className="counter-emblem">PM<span>TRADING CARD SHOP</span></span></div></div>
    <ShopObjects state={state} tier={location.tier} navigate={p.navigate} blocked={blocked}/>
  </div>
}
