import { visitPresentation, visits } from '../game/story/visits'
import { matchesCustomerWish, waitingStockBuyer } from '../game/shopping'
import { ArrowRight, Calendar, Check, Coins, Gavel, Heart, MessageCircle, Pause, Play, Settings2, ShoppingBag, Sparkles } from '../components/PixelIcons'
import { levelOf } from '../game/engine'
import { shopTier } from '../game/shop-tiers'
import { ownerOf, SKILL_THRESHOLDS, skillLevel } from '../game/owner'
import type { ShopOwner } from '../game/types'
import { counterCard, customerName, hasMoreCards } from '../game/reception'
import { money } from '../game/catalog'
import { newId } from '../lib/crypto-random'
import { useReception } from '../hooks/useReception'
import { ReceptionSummary } from '../components/ReceptionSummary'
import { ShopObjects } from '../components/ShopObjects'
import { ShopEnvironment } from '../components/ShopEnvironment'
import { ShopDisplay } from '../components/ShopDisplay'
import { TrainerPortrait } from '../components/TrainerPortrait'
import { GameCounter } from '../components/GameCounter'
import { CardPicker } from '../components/CardAlbum'
import { MarketPrice } from '../components/MarketPrice'
import { CounterTradeWindow } from '../components/CounterTradeWindow'
import { useWindowActive } from '../hooks/useWindow'
import { PoliceResponse } from '../components/PoliceResponse'
import { SettlementTray } from '../components/SettlementTray'
import { closingVisit, lenderVisit, requiredVisit, residentVisit, RESIDENT } from '../game/resident'
import { dueLoan, emergencyOwed, EMERGENCY_RATE, LENDER_NAME, LOAN_DAYS } from '../game/emergency-loan'
import { Modal } from '../components/Modal'
import '../styles/components/important-visit.css'
import { FEATURE_LEVELS, featureUnlocked } from '../game/unlocks'
import { nightFinished } from '../game/after-hours-visit'
import { ResidentCounter } from '../components/ResidentCounter'
import { SupplyCounter } from '../components/SupplyCounter'
import { LockKeyhole, UserRound } from '../components/PixelIcons'
import { canPlaceInCabinet } from '../game/sale-cabinet'
import { FeatureGuide } from '../components/FeatureGuide'
import { displayGrade, knownFraud } from '../game/authenticity'
import { cardQuoteDetails, hasCardEstimate, recommendedCardQuote } from '../game/counter-pricing'
import { cardSeriesKey } from '../lib/collection'
import type { CollectionFilters } from '../lib/collection'
import type { ViewProps } from '../ui-types'
import '../styles/components/multi-counter.css'
import '../styles/pages/shop-counter.css'
import { useEffect, useRef, useState } from 'react'

function OwnerPocket({ owner }: { owner: ShopOwner }) {
  const [showHints,setShowHints] = useState(false)
  const skills = [
    { name: '交易', Icon: MessageCircle, xp: owner.conversationXp, hint: '议价 +6 XP。升级可增加议价空间和报价次数。' },
    { name: '魅力', Icon: Sparkles, xp: owner.charmXp ?? 0, hint: '每位客人首次成交 +2 XP。升至 Lv.3 和 Lv.5 时，每日买家各增 1 位。' },
  ]
  return <details className="owner-pocket" aria-label="店长技能与体力">
    <summary title="店长技能">
      <Heart size={14}/><span>体力 <b data-owner-stamina>{owner.stamina}</b></span>
      <progress max={100} value={owner.stamina} aria-label="店主体力"/>
      <span>声望 <b data-owner-reputation>{owner.reputation}</b></span>
      <span className="owner-expand" aria-hidden="true">▾</span>
    </summary>
    <div className="owner-pocket-content">
      <h3>店长技能<button type="button" aria-expanded={showHints} onClick={()=>setShowHints(!showHints)}>
        {showHints?'收起说明':'成长说明'} {showHints?'▴':'▾'}
      </button></h3>
      {skills.map(({ name, Icon, xp }) => {
        const level = skillLevel(xp)
        const next = SKILL_THRESHOLDS[level]
        return <section className="pocket-skill" key={name}>
          <h4><Icon size={14}/>{name} Lv.{level}<span>{xp}{next !== undefined && ` / ${next}`} XP</span></h4>
          <progress max={next ?? xp} value={xp} aria-label={name + '经验'}/>
        </section>
      })}
      {showHints && <div className="skill-hints">
        {skills.map(({name,hint})=><p key={name}><b>{name}</b> {hint}</p>)}
      </div>}
    </div>
  </details>
}

export default function Shop(p: ViewProps & { closeDay: () => void; settings: () => void; calendar: () => void }) {
  const { state } = p
  const firstBox=state.day===1&&!state.packsOpened&&!state.cards.length&&!state.listings.length&&
    (state.stock['pack:ja:SV8a']?.freePacks??0)>=20
  const [earlyDay,setEarlyDay]=useState<number>()
  const [showVisit,setShowVisit]=useState(false)
  const [restockOpen,setRestockOpen]=useState(false)
  const [wishPickId,setWishPickId]=useState<string>()
  const backstreetDoor=useRef<HTMLButtonElement>(null)
  const shopActive = useWindowActive()
  const finishedNight = nightFinished(state)
  const busy = !shopActive || p.shopBlocked
  const blocked = busy || finishedNight
  const mentor=residentVisit(state),supplier=closingVisit(state,earlyDay===state.day)
  const lender=lenderVisit(state)
  const special=mentor??supplier??lender,host=supplier??lender??RESIDENT,occupied=blocked||!!special||showVisit
  const [tradeVisit,setTradeVisit]=useState<string>()
  const { running, setRunning, active, guest, reception } = useReception(state, p.act, occupied, tradeVisit)
  const owner = ownerOf(state), card = counterCard(state), listing = state.listings.find(l => l.id === guest?.listingId)
  const resolved = guest?.stage === 'resolved'
  const happy = guest?.result === 'sold' || guest?.result === 'bought' || guest?.result === 'consigned'
  const stockBuyer=waitingStockBuyer(state)
  const location=shopTier(state)
  const visitId=special?.id??guest?.id
  const tradeOpen=!!tradeVisit&&tradeVisit===visitId
  const finished=resolved&&!hasMoreCards(guest)
  const restockSource=state.cards.filter(card=>!knownFraud(card)&&canPlaceInCabinet(state,!!displayGrade(card)))
  const wishGuest=guest?.wish&&guest.id===wishPickId?guest:undefined
  const wishSource=wishGuest?restockSource.filter(card=>matchesCustomerWish(state,wishGuest,card)&&recommendedCardQuote(card,state)<=(wishGuest.wallet??0)):[]
  const wishFilters:Partial<CollectionFilters>=wishGuest?.wish?.kind==='set'&&wishSource[0]?{series:cardSeriesKey(wishSource[0])}:
    wishGuest?.wish?.kind==='rarity'?{rarity:wishGuest.wish.key}:{}
  const hasRestockCard=state.cards.some(card=>!knownFraud(card))
  const restockEmptyMessage=hasRestockCard?'出售柜已满，暂时无法补货。':'卡册里没有可上架的卡牌。'
  const openRestock=()=>setRestockOpen(true)
  const restockVisitId=guest?.id??stockBuyer?.id
  const autoVisit=mentor?.kind==='opening'
    ? mentor.id
    : supplier?.id ?? (!special&&guest&&(card||listing)?guest.id:undefined)
  useEffect(()=>{setTradeVisit(autoVisit)},[autoVisit])
  useEffect(()=>{if(!special&&finished)setTradeVisit(undefined)},[finished,special])
  const night=state.businessClosedDay===state.day
  const street=featureUnlocked(state,'afterHours')
  const required=requiredVisit(state)
  const shortfall=(state.resident?.debt??0)-state.cash
  const due=dueLoan(state)
  const owing=due?emergencyOwed(due.principal):0
  const talk=()=>lender?setShowVisit(true):setTradeVisit(visitId)
  const closeDay=()=>{
    if(!required)return p.closeDay()
    if(required.kind==='supplier'||required.kind==='peer'){
      p.notify(`有重要 NPC 光临，今天不可跳过。请先接待${required.name}。`)
      setEarlyDay(state.day)
      setTradeVisit(required.id)
    }else setShowVisit(true)
  }
  const presentation=special?.kind==='lender'
    ? {label:'应急借款',title:LENDER_NAME+'来访',greeting:owing?`店长，七天到了。今天该还的本息是 ${money(owing)}。`:'今天的房租还差一点？这笔钱我可以垫上。'}
    : special ? visitPresentation(special) : undefined
  return <div className="game-shop multi-counter-shop counter-scene shop-material" data-shop-tier={location.tier} data-stage={guest?.stage ?? 'idle'} data-motion={active ? 'running' : 'paused'} data-night={night}>
    <ShopEnvironment tier={location.tier}/>
    <div className="room-vignette"/>
    {!finishedNight && <button ref={backstreetDoor} className="backstreet-door" aria-label="小店后街" aria-describedby="street-status" disabled={blocked||!street} data-open={night&&street} onClick={()=>p.navigate('operations')}>
      {street?<Gavel size={19}/>:<LockKeyhole size={16}/>}<span>后街</span>
      <small id="street-status">{!street?`Lv.${FEATURE_LEVELS.afterHours} 开放`:night?'已开放':'打烊后开放'}</small>
    </button>}
    <FeatureGuide key="afterHours-door" state={state} guide="afterHours" targetRef={backstreetDoor} act={p.act} when={street&&night}/>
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
        <button aria-label={night?'每日结算':'打烊'} disabled={busy} onClick={closeDay}>{finishedNight?'打烊结算':night?'结算':'打烊'} <ArrowRight size={15}/></button>
      </div>
    </header>
    {showVisit&&required&&<Modal title="有重要 NPC 光临" onClose={()=>setShowVisit(false)}>
      <section className="important-visit">
        <h2>{required.name}{required.kind==='resident'&&due?'和'+LENDER_NAME:''}来访，今天不可跳过</h2>
        {lender?.due?<>
          <p>今天应还本息 <b>{money(owing)}</b>，可用现金 {money(state.cash)}。</p>
          {state.cash<owing&&<p>还差 <b>{money(owing-state.cash)}</b>。现在结算会进入破产结局并保存，不能再借款偿还。</p>}
          <footer>
            <button className="button secondary" onClick={()=>setShowVisit(false)}>回到柜台</button>
            <button className="button primary" onClick={()=>{
              if(p.act({type:'COLLECT_LOAN',id:newId()},'应急借款已还清。'))setShowVisit(false)
            }}>{state.cash<owing?'确认破产':'归还本息 '+money(owing)}</button>
          </footer>
        </>:lender?<>
          <p>房租还差 <b>{money(shortfall)}</b>。可以先继续营业筹钱，或请{required.name}补足差额。</p>
          <p>周息 {EMERGENCY_RATE}%，第 {state.day+LOAN_DAYS} 天打烊前应还 <b>{money(emergencyOwed(shortfall))}</b>。到期现金不足，小店将破产。</p>
          <footer>
            <button className="button secondary" onClick={()=>setShowVisit(false)}>继续营业</button>
            <button className="button primary" onClick={()=>{
              if(p.act({type:'COVER_RENT',id:newId()},''))setShowVisit(false)
            }}>接待{required.name}并借入 {money(shortfall)}</button>
          </footer>
        </>:<>
          <p>{mentor?'请先和周叔谈完，再回柜台打烊。':'请先接待完今天的顾客和供货商，再处理重要来访。'}</p>
          {due&&<p>{LENDER_NAME}今天要收回本息 <b>{money(owing)}</b>，请留足还款现金。</p>}
          <footer><button className="button primary" onClick={()=>{setShowVisit(false);setTradeVisit(mentor?.id)}}>{mentor?'接待周叔':'回到柜台'}</button></footer>
        </>}
      </section>
    </Modal>}
    <ShopDisplay listings={state.listings} cabinet={location.cabinet} saved={state.cabinetLayout}
      arrange={positions=>p.act({type:'ARRANGE_CABINET',positions,id:newId()},'')}
      blocked={blocked} detail={p.detail} openInventory={tab=>p.navigate('inventory',tab)}/>
    {finishedNight ? <div className="counter-idle-note night-complete" role="status">今晚的活动已结束，点击「打烊结算」进入明天。</div> : <>
    <div className="counter-service-window" aria-label="单人接待窗口"><div className="service-window-interior" aria-hidden="true"/>
    {special?<button className="counter-character character-negotiating resident-character" aria-label={`与${host.name}交谈`} disabled={blocked} onClick={talk}><TrainerPortrait visitorId={host.visitorId} spriteId={lender?'guest-009':undefined} happy={special.kind==='upgrade'||special.kind==='opening'}/></button>:guest ? <button type="button" key={`portrait-${guest.id}`} className={`counter-character character-${guest.stage}${resolved&&!hasMoreCards(guest)?' character-leaving':''}${guest.result==='reported'?' character-reported':''}`} aria-label="查看顾客心理特征" title="人物档案" disabled={blocked} onClick={event=>p.inspectCustomer(guest,event.currentTarget)}>{guest.result==='reported'?<PoliceResponse guest={guest}/>:<TrainerPortrait visitorId={guest.id} spriteId={guest.trainerSprite} happy={happy}/>}</button> : null}
    <div className="service-window-sill" aria-hidden="true"/></div>
    {special||guest?<section className={`customer-speech ${!special&&guest?.result === 'exposed' ? 'speech-warning' : ''}`} aria-label="顾客对话">
      <div className="speech-name"><span>{presentation?presentation.label:guest?.result==='reported'?'警方到场':guest ? guest.kind === 'buy' ? '来逛逛' : guest.kind === 'sell' ? '卖家来访' : '寄售委托' : '营业状态'}</span>{!special&&guest?<button className="speech-profile-trigger" aria-label={`查看${customerName(state,guest)}的人物档案`} disabled={blocked} onClick={event=>p.inspectCustomer(guest,event.currentTarget)}><strong>{customerName(state,guest)}</strong><UserRound size={13}/></button>:special?<strong>{host.name}</strong>:null}</div>
      <p className="counter-dialogue" role="status">{presentation?.greeting??guest?.message}</p>
      <span className="speech-tail"/>
    </section>:null}
    {lender?null:special||guest?<CounterTradeWindow visitId={special?.id??guest!.id} title={presentation?.title??`柜台交易 · ${customerName(state,guest!)}`} blocked={blocked} open={tradeOpen} onClose={()=>setTradeVisit(undefined)}>
      {supplier?<SupplyCounter key={supplier.id} visit={supplier} p={p} blocked={blocked}/>:mentor?<ResidentCounter key={mentor.id} state={state} visit={mentor} blocked={blocked} act={p.act} navigate={(page,tab)=>{if(page==='packs')p.selectSet('SV8a');p.navigate(page,tab)}}/>:<>
        <GameCounter key={`trade-${guest?.id}`} state={state} act={p.act} blocked={blocked} closeDay={closeDay} afterHours={featureUnlocked(state,'afterHours')?() => p.navigate('operations'):undefined} restock={openRestock} detail={p.detail}/>
      </>}
    </CounterTradeWindow>:<div className="counter-idle-note"><span>{reception?.queue.length?'等候下一位':'今日接待完毕'}</span>{featureUnlocked(state,'afterHours')&&!reception?.queue.length?<button disabled={blocked} onClick={()=>p.navigate('operations')}>去后街 <ArrowRight size={15}/></button>:null}</div>}
    {special&&!tradeOpen?<div className="counter-stock-actions"><button className="button primary" disabled={blocked} onClick={talk}>继续与{host.name}交谈</button></div>:null}
    {!special&&stockBuyer&&stockBuyer.id!==guest?.id?<button className="stock-alert" disabled={blocked} onClick={openRestock}><ShoppingBag size={17}/><span>出售柜缺货</span><b>补货 →</b></button>:null}
    <OwnerPocket owner={owner}/>
    {!special&&guest&&(card||listing)?<section className="counter-workmat settlement-tray" aria-label="柜台卡牌检查区">
      <SettlementTray state={state} guest={guest} card={card} blocked={blocked} detail={p.detail} trade={index=>{if(index!==(guest.itemIndex??0))p.act({type:'NEXT_CARD',id:newId()},'');setTradeVisit(visitId)}}/>
    </section>:null}
    {!special&&guest&&!card&&!listing&&guest.stage!=='resolved'?<div className="counter-stock-actions">
      {guest.wish&&<button className="button primary" disabled={blocked} onClick={()=>setWishPickId(guest.id)}>从收藏册选卡</button>}
      {firstBox?<button className="button primary" disabled={blocked} onClick={()=>{p.selectSet('SV8a');p.navigate('packs')}}>{visits.opening.openBox}</button>:
        !guest.wish&&<button className="button secondary" disabled={blocked} onClick={openRestock}>从卡册补货</button>}
      <button className="text-button" disabled={blocked} onClick={()=>p.act({type:'DISMISS_CUSTOMER',id:newId()},'')}>送客</button>
    </div>:null}
    <div className="shop-queue-control"><ReceptionSummary state={state}/><button onClick={() => setRunning(v => !v)} aria-label={running ? '暂停迎客' : '继续迎客'} aria-pressed={!running}>{running ? <Pause size={13}/> : <Play size={13}/>}<span>{running ? '暂停迎客' : '继续迎客'}</span></button></div>
    </>}
    <div className="counter-furniture" aria-hidden="true"><div className="counter-top"><i/><i/><i/></div><div className="counter-front"><span className="counter-emblem">PM<span>TRADING CARD SHOP</span></span></div></div>
    <ShopObjects state={state} navigate={p.navigate} blocked={blocked} act={p.act}/>
    {restockOpen&&<CardPicker title="从卡册补货" state={state} source={restockSource} detail={p.detail}
      price={card=><MarketPrice quote={cardQuoteDetails(card,state)} unchecked={!hasCardEstimate(card)}/>}
      emptyMessage={restockEmptyMessage} actionLabel="上架"
      onPick={card=>{if(p.list(card)&&restockVisitId)setTradeVisit(restockVisitId)}} onDone={()=>setRestockOpen(false)}/>}
    {wishGuest&&<CardPicker title="为客人选卡" state={state} source={wishSource} detail={p.detail}
      initialFilters={wishFilters}
      presetFilterLabel={'客人需求：'+wishGuest.wish!.label+' · 预算 ≤ '+money(wishGuest.wallet??0)}
      price={card=><MarketPrice quote={cardQuoteDetails(card,state)} unchecked={!hasCardEstimate(card)}/>}
      emptyMessage={'收藏册暂无符合「'+wishGuest.wish!.label+'」且预算内的卡'} actionLabel="推荐"
      onPick={card=>{
        const listingId=newId(),price=recommendedCardQuote(card,state)
        if(p.act({type:'LIST_CARD',uid:card.uid,price,id:listingId},'')&&
          p.act({type:'RECOMMEND_CARD',guestId:wishGuest.id,listingId,id:newId()},'')){
          setWishPickId(undefined);setTradeVisit(wishGuest.id)
        }
      }} onDone={()=>setWishPickId(undefined)}/>}
  </div>
}
