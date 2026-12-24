import { LenderVisit } from './components/LenderVisit'
import { isBankrupt, LOAN_DAYS } from './game/emergency-loan'
import { simplifiedChinese } from './lib/locale'
import { CardArtworkDetail } from './components/CardArtworkDetail'
import { featureUnlocked, pageUnlocked } from './game/unlocks'
import { Activity, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  X,
} from './components/PixelIcons';
import { useGame } from "./hooks/useGame";
import { counterCard, exposedSellerOffer } from "./game/reception";
import { newId, randomRoll } from "./lib/crypto-random";
import { useBackgroundMusic } from './hooks/useBackgroundMusic'
import { useCatalog, useMarketCatalog } from "./hooks/useCatalog";
import {
  gameReducer,
  unlockLevel,
} from "./game/engine";
import { money, packProduct } from "./game/catalog";
import { canOpenPack } from './game/pack-catalog';
import { Modal } from "./components/Modal";
import { DisplaySettings } from './components/DisplaySettings'
import { WindowHost } from './components/WindowHost'
import { GameEncyclopedia } from './components/GameEncyclopedia'
import { CustomerProfile } from './components/CustomerProfile';
import { DailyBriefing } from './components/DailyBriefing';
import { DayStatistics } from './components/DayStatistics';
import { needsDailyBriefing } from './game/daily-briefing';
import { GameNotebook } from './components/GameNotebook';
import ShopJourney from './pages/ShopJourney';
import { AchievementLedger } from './components/AchievementLedger';
import { CertificateLookup } from './components/CertificateLookup'
import { gradingPause } from './game/industry'
import { GRADING_JOB_LIMIT, gradingUnlocked } from './game/progression'
import { CardInspector } from "./components/CardInspector";

import { AppNotice, TransactionFeedback } from './components/TransactionFeedback';
import Shop from "./pages/Shop";
import Packs from "./pages/Packs";
import { PackReveal } from "./components/PackReveal";
import type { OpeningSession } from "./lib/pack-reveal";
import Collectors from './pages/Collectors'
import Inventory from "./pages/Inventory";
import Grading, { GradeClaim } from "./pages/Grading";
import { GradingDesk } from './components/GradingDesk'
import { GradingReview } from './components/GradingReview'
import Finance from './pages/Finance'
import Operations from './pages/Operations'
import { SHOP_TIERS, shopTier } from './game/shop-tiers'
import { hasCardEstimate, perfectConditionQuote, recommendedCardQuote } from './game/counter-pricing'
import {MailOptions} from './components/MailOptions'
import {postalRate,type MailSpeed} from './game/agency-pricing'
import { agencyFor } from './game/business'
import { canPlaceInCabinet, isSalePaused } from './game/sale-cabinet'
import { displayGrade, inspectAuctionCard } from './game/authenticity'
import { printKey } from './game/collectors'
import { TradeAppraisal } from './components/TradeAppraisal'
import type { AgencyId } from './game/types'
import type {
  Card,
  CounterCustomer,
  GameAction,
  OwnedCard,
  Page,
} from "./game/types";
import type { Room } from "./components/WindowHeader"
import { useWindowBack } from "./hooks/useWindow"
import type { InventoryTab, ViewProps } from "./ui-types";
import { AfterHoursMarket } from './components/AfterHoursMarket'
import { nightActivity, nightFinished } from './game/after-hours-visit'
import { TitleScreen } from './components/TitleScreen'
import type { ActiveGame } from './components/TitleScreen'
import { quitDesktopGame } from './lib/desktop'
import { openingContents } from './game/random'
import { isToyRuntime } from './lib/platform'
import { DeviceOrientationGate } from './components/DeviceOrientationGate'

type Dialog =
  | { type: "detail"; card: Card | OwnedCard; opener: HTMLElement | null; beginnerGuide?: boolean }
  | { type: "calendar" }
  | { type: 'customer'; guest: CounterCustomer; opener: HTMLElement | null }
  | null;

export default function App() {
  const [active,setActive]=useState<ActiveGame|null>(null)
  const [exited,setExited]=useState(false)
  const quit=()=>{if(!quitDesktopGame()){setActive(null);setExited(true)}}
  if(exited)return <><DeviceOrientationGate/><main className="game-exited pixel-world cartoon-ui"><span aria-hidden="true">☾</span><h1>游戏已退出</h1><button className="button primary" onClick={()=>setExited(false)}>返回标题页</button></main></>
  return <><DeviceOrientationGate/>{active?<GameSession key={active.slotId} active={active} exit={()=>setActive(null)} quit={quit}/>:<TitleScreen start={setActive} quit={quit}/>}</>
}

function GameSession({active,exit,quit}:{active:ActiveGame;exit:()=>void;quit:()=>void}) {
  const { state, commit, saveWarning, receipts, dismissReceipt } = useGame(active);
  const guideTradeCard=counterCard(state),guideTradeUnverified=!!guideTradeCard&&!hasCardEstimate(guideTradeCard)
  const [seenLoan,setSeenLoan]=useState<typeof state.emergencyLoans>()
  const latestLoan=state.emergencyLoans?.at(-1)
  const receipt = receipts.find(r=>r.bulk) ?? receipts[0];
  const [leave,setLeave]=useState<'title'|'quit'|null>(null);
  const [manual,setManual]=useState(false)
  const [page, setPage] = useState<Page|'settings'>("shop")
  const [visited,setVisited] = useState<Room[]>([])
  const [initialTab,setInitialTab] = useState<InventoryTab>('cards')
  const language = 'ja' as const;
  const [selectedAgency,setSelectedAgency]=useState<AgencyId>('CCIC')
  const [dialog, setDialog] = useState<Dialog>(null);
  const [mailSpeed,chooseSpeed]=useState<MailSpeed>('slow')
  const [grading,setGrading]=useState<{uid:string;agency:AgencyId}|null>(null)
  const idForMail=grading?.agency??selectedAgency
  const pause=gradingPause(state,idForMail)
  const speed=pause?'fast':mailSpeed
  const activeAgency={...agencyFor(idForMail)!,...postalRate(idForMail,speed)}
  const service=<MailOptions speed={speed} choose={chooseSpeed} pause={pause} agency={idForMail}/>
  const [setId, selectSet] = useState("SV8a");
  const catalog = useCatalog(setId);
  const market = useMarketCatalog();
  useEffect(()=>{
    if(state.business?.day===state.day)return
    if(market.cards?.length)commit({type:'PREPARE_BUSINESS',pool:market.cards,rolls:Array.from({length:64},randomRoll),id:`business-day-${state.day}`})
  },[market.cards,state.day,state.business?.day,commit])
  useEffect(()=>{
    if(state.beginnerGuide==='enabled'&&guideTradeCard)
      commit({type:guideTradeUnverified?'START_BEGINNER_GUIDE':'COMPLETE_BEGINNER_GUIDE',id:newId()})
    else if(state.beginnerGuide==='active'&&(!guideTradeCard||state.reception?.active?.stage==='resolved'))
      commit({type:'COMPLETE_BEGINNER_GUIDE',id:newId()})
  },[state.beginnerGuide,guideTradeCard?.uid,guideTradeUnverified,state.reception?.active?.stage,commit])
  useEffect(()=>{
    if(state.business?.day===state.day&&state.reception?.day!==state.day)commit({type:'PREPARE_RECEPTION',id:`reception-day-${state.day}`})
  },[state.day,state.business?.day,state.reception?.day,commit])
  useEffect(()=>{
    if(gradingUnlocked(state)&&market.cards?.length)commit({type:'PREPARE_BLIND_POOL',pool:market.cards,rolls:Array.from({length:12},randomRoll),id:`blind-prepare-v1-${state.day}`})
  },[market.cards,state.day,state.premises,state.legacyUnlockLevel,commit])
  const [session, setSession] = useState<OpeningSession | null>(null);
  const music = useBackgroundMusic(!!session)
  const [toast, setToast] = useState("");
  const pendingResourceNotices=useRef<string[]>([])
  const gameStarted=state.businessOpenedDay===state.day
  const gameStartedRef=useRef(gameStarted)
  gameStartedRef.current=gameStarted
  const noticeStack=useRef<HTMLDivElement>(null);
  const showReceipt=!!receipt&&(receipt.bulk||page==='shop');
  const noticeVisible=showReceipt||!!toast;
  useLayoutEffect(()=>{
    const layer=noticeStack.current
    if(!layer)return
    if(!noticeVisible){layer.hidePopover();window.dispatchEvent(new Event('game-notice-layout'));return}
    if(layer.matches(':popover-open'))layer.hidePopover()
    layer.showPopover()
    window.dispatchEvent(new Event('game-notice-layout'))
    const frame=requestAnimationFrame(()=>window.dispatchEvent(new Event('game-notice-layout')))
    return ()=>cancelAnimationFrame(frame)
  },[noticeVisible,toast,receipt?.id,dialog,page,session]);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const dismissToast=()=>{
    setToast('');clearTimeout(toastTimer.current)
  }
  const notify = (text: string) => {
    setToast(simplifiedChinese(text));
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(dismissToast, 3600);
  };
  const flushResourceNotices=()=>{
    if(!gameStartedRef.current||!pendingResourceNotices.current.length)return
    notify(pendingResourceNotices.current.splice(0).join(' '))
  }
  useEffect(()=>{if(gameStarted)flushResourceNotices()},[gameStarted])
  useEffect(() => () => clearTimeout(toastTimer.current), []);
  useEffect(()=>{
    const desktop=window.pokemartDesktop,onFinished=desktop?.onCardArtExtensionFinished
    if(!onFinished)return
    const seen=new Set<number>()
    const receive=(result:{id:string;title:string;status:'installed'|'failed';error?:string;sequence:number})=>{
      if(seen.has(result.sequence))return
      seen.add(result.sequence)
      const message=result.status==='installed'?`${result.title} 高清资源下载完成，已可离线鉴赏。`:`${result.title} 下载失败：${result.error??'请稍后重试。'}`
      pendingResourceNotices.current.push(message)
      flushResourceNotices()
    }
    const stop=onFinished(receive)
    desktop?.getCardArtExtensionEvents?.().then(events=>{
      events.forEach(receive)
      const sequence=Math.max(0,...events.map(event=>event.sequence))
      if(sequence)void desktop.ackCardArtExtensionEvents?.(sequence)
    }).catch(()=>{})
    return stop
  },[])
  const navigate = (next: Page|'settings', tab?:InventoryTab) => {
    if(next!=='settings'&&!pageUnlocked(state,next))return;
    if(nightFinished(state) && next!=='shop')return
    // Only explicit navigation away from an activity settles the night.
    if(page==='operations' && next!=='operations' && nightActivity(state) && !nightFinished(state)){
      if(commit({type:'EXIT_AFTER_HOURS',id:newId()}))setPage('shop')
      return
    }
    const destination=next==='catalog'?'packs':next
    if(destination==='shop'||destination==='operations'){
      setVisited([])
    }else{
      if(destination==='inventory' && !visited.includes('inventory'))setInitialTab(tab??'cards')
      setVisited(previous=>previous.includes(destination)?previous:[...previous,destination])
    }
    setDialog(null)
    setLeave(null)
    setGrading(null)
    setManual(false)
    setPage(destination)
  }
  const perform = (action: GameAction, success: string) => {
    const ok = commit(action, (hasReceipt,next) => {
      if(action.type==='ACCUSE_SELLER' && dialog?.type==='detail' && exposedSellerOffer(next)?.counterfeitPrice!==undefined)setDialog(null)
      if(hasReceipt)dismissToast()
      else if(success&&!['LIST_CARD','LIST_PRODUCT','UNLIST','REPRICE','BUY','COUNTER_OFFER','COUNTER_ACCEPT','CHAT_CUSTOMER','APPRAISE_CARD','NEXT_CARD','NEXT_CUSTOMER','DECLINE_CARD','DISMISS_CUSTOMER','ACCEPT_CONSIGNMENT','BUY_VISITOR_CARD'].includes(action.type))notify(success);
    });
    if(!ok)notify("操作未完成，请检查可用资金、库存与出售柜空间。");
    return ok;
  };
  const answerBeginnerGuide=(enabled:boolean)=>{
    if(!commit({type:'ANSWER_BEGINNER_GUIDE',enabled,id:newId()}))notify('新手指引设置未能保存，请检查本机存储空间后重试。')
  }
  const unlist = (listingId: string) =>
    perform(
      { type: "UNLIST", listingId, id: newId() },
      state.listings.find(l => l.id === listingId)?.consignment ? "已取消寄售，卡牌已归还顾客。" : "商品已下架，库存已归还。",
    );
  const gradeCard = (uid: string, agency: AgencyId = selectedAgency) => setGrading({uid,agency});
  const review=typeof state.gradingReview==='object' ? state.gradingReview : undefined
  const reviewCard=review && (state.cards.find(c=>c.uid===review.uid) ?? state.gradingJobs.find(j=>j.balanceDue && j.card.uid===review.uid)?.card)
  const [deferredGrades,deferGrades]=useState<{day:number;ids:string[]}>({day:0,ids:[]})
  const deferredToday=deferredGrades.day===state.day ? deferredGrades.ids : []
  const arrival=needsDailyBriefing(state) && state.gradingJobs.find(j=>j.balanceDue && j.dueDay===state.day && !deferredToday.includes(j.id))
  const gradingCard = grading && state.cards.find(c=>c.uid===grading.uid&&!displayGrade(c));
  // The save owns pending events. Consume one at a time, only at the counter.
  const guidePrompt=state.beginnerGuide==='pending'
  const atCounter = page==='shop' && !dialog && !session && !grading && !manual && !leave && !guidePrompt
  const readyForEvent = atCounter
  const canOpenSettingsOnEscape=atCounter&&state.pendingDayReport===undefined&&!reviewCard&&!arrival&&!needsDailyBriefing(state)&&state.beginnerGuide!=='active'&&!isBankrupt(state)&&latestLoan?.due!==state.day+LOAN_DAYS
  useEffect(()=>{
    if(!canOpenSettingsOnEscape)return
    const openSettings=(event:KeyboardEvent)=>{
      if(event.key!=='Escape'||event.repeat||event.defaultPrevented||event.isComposing)return
      event.preventDefault();navigate('settings')
    }
    window.addEventListener('keydown',openSettings)
    return ()=>window.removeEventListener('keydown',openSettings)
  },[canOpenSettingsOnEscape,navigate])
  const inspectedSnapshot = dialog?.type === "detail" && "uid" in dialog.card ? dialog.card : undefined;
  const inspectedOwned = inspectedSnapshot && state.cards.find(c => c.uid === inspectedSnapshot.uid);
  const inspectedJob = inspectedSnapshot && state.gradingJobs.find(j => j.card.uid === inspectedSnapshot.uid);
  const inspectedListing = inspectedSnapshot && state.listings.find(l => l.card?.uid === inspectedSnapshot.uid);
  const inspectedOffer=inspectedSnapshot&&state.business?.offers.find(o=>o.card.uid===inspectedSnapshot.uid&&o.status==='open');
  const inspectedWeekly = state.weeklyAuction?.lots.find(l=>l.card.uid===inspectedSnapshot?.uid)?.card;
  const inspectedAuction = state.business?.auction.cards.find(c=>c.uid===inspectedSnapshot?.uid);
  const inspectedPrize = state.blindPool?.cards.find(c=>c.uid===inspectedSnapshot?.uid);
  const inspectedPickup = state.collectorBoard?.pending.find(payment=>payment.card.uid===inspectedSnapshot?.uid)?.card
    ??(state.pickup?.card.uid===inspectedSnapshot?.uid ? state.pickup?.card : undefined);
  const inspectedCard = inspectedOwned || inspectedJob?.card || inspectedListing?.card || inspectedOffer?.card || inspectedWeekly || inspectedAuction || inspectedPrize || inspectedPickup || inspectedSnapshot;
  const inspectionCard=inspectedCard&&(inspectedWeekly||inspectedAuction)&&'uid' in inspectedCard
    ?inspectAuctionCard(inspectedCard):inspectedCard
  const inspectionAvailability = inspectedOwned ? "" : inspectedJob ? (inspectedJob.balanceDue ? "待补差领取" : "评级中") : inspectedOffer ? "客人持有" : inspectedListing && isSalePaused(inspectedListing) ? (inspectedListing.consignment ? "寄售假卡已停售 · 可退还" : "假卡已停售 · 可收回") : inspectedListing?.consignment ? "客人寄售中" : inspectedListing ? "在架出售中" : inspectedWeekly ? "主题拍品" : inspectedAuction ? "仓库拍品" : inspectedPrize ? (state.blindPool?.drawn.includes(inspectedPrize.uid) ? "已抽出" : "福袋奖品") : "已离开库存";
  const inspectionAppraisal = inspectedOffer?.status==='open' && inspectedOffer.id===state.reception?.active?.offerId ? inspectedOffer.card : undefined;
  const props: ViewProps = {
    state,
    language,
    setId,
    selectSet,
    ...catalog,
    navigate,
    list: (item) => perform({type:"LIST_CARD",uid:item.uid,price:recommendedCardQuote(item,state),id:newId()}, ""),
    detail: (card) => {
      const tradeCard=counterCard(state)
      const beginnerGuide=!!tradeCard&&"uid" in card&&tradeCard.uid===card.uid&&
        (state.beginnerGuide==='active'||state.beginnerGuide==='enabled'&&!hasCardEstimate(card))
      setDialog({ type: "detail", card, opener: document.activeElement instanceof HTMLElement ? document.activeElement : null, beginnerGuide })
    },
    inspectCustomer: (guest,opener) => setDialog({type:'customer',guest,opener}),
    unlist,
    notify,
    shopBlocked: !readyForEvent || state.pendingDayReport!==undefined || !!reviewCard || needsDailyBriefing(state),
    act:perform,
  };
  const nextDay = () => {
    if(state.businessClosedDay!==state.day){
      perform({type:'CLOSE_BUSINESS',id:newId()},'已打烊，剩余交易已放弃。');
    }else if(commit({ type:'NEXT_DAY',rolls:[],id:`close-day-${state.day}` }))setPage('shop');
  };
  const open = (count: number) => {
    const data = catalog.data;
    if (!data?.cards.length || catalog.loading) {
      notify("卡池加载中。");
      return;
    }
    const product = packProduct(data.set);
    if (!canOpenPack(state, product)) { notify('系列尚未解锁。'); return; }
    const id = newId();
    const {cards,treasurePacks}=openingContents(state,product.id,data.cards,count)
    if(!cards.length){notify('卡池不完整，请重新加载。');return}
    const action = { type: "OPEN" as const, productId: product.id, packs: count, cards,pool:data.cards, treasurePacks, id };
    const next = gameReducer(state, action);
    if (
      commit(action)
    ) {
      const known=new Set(state.discoveries)
      const fresh=next.cards.slice(state.cards.length)
      setSession({
        name: data.set.name,
        pool: data.cards,
        image: data.set.image,
        packs: count,
        treasurePacks,
        support: next.cash - state.cash,
        cards: fresh,
        newPrints:[...new Set(fresh.map(printKey).filter(k=>!known.has(k)))],
      });
    } else notify("卡包库存不足。");
  };

  if(isBankrupt(state)||(latestLoan?.due===state.day+LOAN_DAYS && seenLoan!==state.emergencyLoans)){
    return <LenderVisit state={state} onContinue={()=>setSeenLoan(state.emergencyLoans)} exit={exit}/>
  }

  return (
    <div className="app-shell game-shell pixel-world cartoon-ui at-counter" data-premises-tier={shopTier(state).tier}>
      <WindowHost desk={page==='operations'||nightFinished(state)||state.pendingDayReport!==undefined||
        (readyForEvent&&(reviewCard||arrival||needsDailyBriefing(state)))?undefined:{
          state, room:page==='shop'||page==='catalog'?undefined:page, select:navigate,
          locked:!!session||needsDailyBriefing(state)||guidePrompt,
        }} onHome={page==='operations'?undefined:() => {
        setDialog(null); setSession(null); setLeave(null); setGrading(null)
        setManual(false); navigate('shop')
      }}>
      <div className="main-shell">
        <main className="main-content">
          {market.failed?<div className="coverage-warning" role="alert">经营卡池加载失败 <button className="text-button" onClick={market.retry}>重试</button></div>:null}
          {catalog.indexError || saveWarning ? <details className="counter-notices"><summary aria-label="资料与存档提示" title="资料与存档提示">!</summary><div>
          {catalog.indexError ? (
            <div className="coverage-warning">
              <span>系列目录载入失败，目前只能显示已载入的卡池。</span>
              <button className="text-button" onClick={catalog.retry}>
                重新载入目录
              </button>
            </div>
          ) : null}
          {saveWarning ? (
            <div className="coverage-warning">
              {simplifiedChinese(saveWarning)}
              <button className="text-button" onClick={()=>{navigate('settings');setLeave('title')}}>存档管理</button>
            </div>
          ) : null}
          </div></details> : null}
          <Activity mode={page==='operations'?'hidden':'visible'}>
            <Shop {...props} closeDay={nextDay} settings={()=>navigate('settings')} calendar={()=>setDialog({type:'calendar'})} />
          </Activity>
          {dialog?.type==='calendar' && <DailyBriefing state={state} onClose={()=>setDialog(null)}/>}
          {guidePrompt&&<Modal title="要显示新手指引吗？" onClose={()=>answerBeginnerGuide(false)}>
            <section className="beginner-guide-prompt" aria-label="新手指引设置">
              <p>这是这份新存档第一次进入游戏。显示指引后，周叔会带你熟悉开店流程；首次交易会教你检查卡牌正反面，以后每解锁一项新功能，也会在对应入口高亮说明。</p>
              <p>选择会立即保存到这份存档，之后进入游戏不会再次询问。</p>
              <div className="scene-modal-actions">
                <button type="button" className="button secondary" onClick={()=>answerBeginnerGuide(false)}>暂不显示</button>
                <button type="button" className="button primary" autoFocus onClick={()=>answerBeginnerGuide(true)}>显示指引</button>
              </div>
            </section>
          </Modal>}
          {readyForEvent && (state.pendingDayReport!==undefined?<DayStatistics state={state} day={state.pendingDayReport} closing onClose={()=>commit({type:'DISMISS_DAY_REPORT',day:state.pendingDayReport!,id:newId()})}
            onMove={()=>{const tier=shopTier(state).tier,next=SHOP_TIERS.find(shop=>shop.tier===tier+1);perform({type:'UPGRADE_PREMISES',fromTier:tier,id:newId()},next?`已搬迁至 ${next.name}。`:'搬迁完成。')}}/>:
            review && reviewCard ? <GradingReview card={reviewCard} missedDefectIds={review.missedDefectIds}
              onClose={()=>commit({type:'ACK_GRADING_REVIEW',uid:review.uid,id:newId()})}/>:
            arrival ? <GradeClaim key={arrival.id} job={arrival} cash={state.cash}
              onPay={()=>perform({type:'CLAIM_GRADE',uid:arrival.card.uid,id:newId()},'已补差领取，卡片已放入评级收藏。')}
              onClose={()=>deferGrades({day:state.day,ids:[...deferredToday,arrival.id]})}/>:
            needsDailyBriefing(state)?<DailyBriefing state={state} start={()=>perform({type:'START_BUSINESS',id:newId()},'已开始营业。')}/>:null)}
          {page === 'operations' ? (
            <AfterHoursMarket state={state} act={perform} detail={props.detail} cardPool={market.cards} finishDay={nextDay} onExit={()=>setPage('shop')}/>
          ) : visited.map(room=>(
            <Activity key={room} mode={room===page?'visible':'hidden'}>
              {room==='packs'? <Packs {...props} open={open}/> : room==='settings'?
                <Modal title="存档设置" onClose={()=>navigate('shop')}>
                  <SettingsContent leave={leave} cancel={()=>setLeave(null)} confirm={()=>leave==='title'?exit():quit()}>
                    <div className="settings-stamp"><strong>{shopTier(state).name}</strong> 第 {state.day} 天 · 每日结算时存档</div>
                    <label className="settings-action music-volume">
                      <svg width="19" height="19" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M5 2h10v10h-1v1h-3v-1h-1v-2h1V9h2V5H7v9H6v1H3v-1H2v-2h1v-1h2z"/></svg>
                      <strong>背景音乐</strong>
                      <input aria-label="背景音乐音量" type="range" min="0" max="100" value={music.volume}
                        onChange={event => music.setVolume(event.currentTarget.valueAsNumber)}/>
                      <output>{music.volume ? `${music.volume}%` : '静音'}</output>
                    </label>
                    {typeof window.pokemartDesktop?.getDisplay === 'function' && <DisplaySettings desktop={window.pokemartDesktop}/>}
                    <button className="settings-action" onClick={()=>{setLeave(null);setManual(true)}}><BookOpen size={19}/><div><strong>游戏百科</strong></div><ArrowRight size={15}/></button>
                    <button className="settings-action" onClick={()=>setLeave('title')}><ArrowRight size={19}/><div><strong>返回标题页</strong></div><ArrowUpRight size={15}/></button>
                    {!isToyRuntime()&&<button className="settings-action" onClick={()=>setLeave('quit')}><X size={19}/><div><strong>退出游戏</strong></div></button>}
                  </SettingsContent>
                </Modal> :
                <GameNotebook page={room} navigate={navigate} state={state}>
                  {room==='journey'?<ShopJourney {...props}/>:
                    room==='skills'?<AchievementLedger state={state}/>:
                    room==='inventory'?<Inventory {...props} initialTab={initialTab}/>:
                    room==='collectors'?<Collectors {...props}/>:
                    room==='business'?<Finance {...props}/>:
                    room==='workshop'?<Operations {...props}/>:
                    <Grading {...props} grade={gradeCard}
                      selectedAgency={selectedAgency} selectAgency={setSelectedAgency}/>}
                </GameNotebook>}
            </Activity>
          ))}
        </main>
      </div>
      <div ref={noticeStack} className="notice-stack" popover="manual">
        {showReceipt && receipt && <TransactionFeedback key={receipt.id} receipt={receipt} close={()=>dismissReceipt(receipt.id)}/>}
        {toast && <AppNotice message={toast} close={dismissToast}/>}
      </div>
      {session ? (
        <PackReveal
          shop={props}
          session={session}
          close={() => setSession(null)}
          inspect={props.detail}
        />
      ) : null}
      {dialog?.type === 'customer' ? <CustomerProfile state={state} guest={dialog.guest} returnFocusTo={dialog.opener} onClose={()=>setDialog(null)}/> : null}
      {grading&&gradingCard?<GradingDesk key={gradingCard.uid} card={gradingCard} agencyId={grading.agency}
        discover={ids=>commit({type:'RECORD_CARD_DEFECTS',uid:gradingCard.uid,ids,id:newId()})}
        service={service} canSubmit={gradingUnlocked(state)&&unlockLevel(state)>=activeAgency.level&&state.cash>=activeAgency.fee&&state.gradingJobs.length<GRADING_JOB_LIMIT}
        close={()=>setGrading(null)} submit={assessment=>{
          if(perform({type:'GRADE',speed,uid:gradingCard.uid,agency:grading.agency,assessment,roll:randomRoll(),id:newId()},'')){
            setGrading(null)
            setDialog(null)
          }
        }}/>:null}
      {dialog?.type === "detail" ? (
        <Modal
          title={
            "uid" in dialog.card
              ? "卡牌鉴赏"
              : "卡牌原图"
          }
          onClose={() => setDialog(null)}
          wide={"uid" in dialog.card}
          returnFocusTo={dialog.opener}
        >
          {"uid" in dialog.card && inspectionCard ? (
            <CardInspector
              key={inspectionCard.uid}
              card={inspectionCard}
              certificateLookup={displayGrade(inspectionCard)?<CertificateLookup card={inspectionCard} state={state}/>:null}
              showAuth={!inspectedOffer || inspectedOffer.accusation==='correct'}
              service={service}
              availabilityHint={inspectedPickup?'已预约取卡':inspectionAvailability}
              grade={() => gradeCard(inspectionCard.uid)}
              gradeVisible={page==='grading' && featureUnlocked(state,'grading')}
              marketPrice={recommendedCardQuote(inspectionCard,state)}
              perfectPrice={!hasCardEstimate(inspectionCard)?perfectConditionQuote(inspectionCard,state):undefined}
              list={inspectedOwned && !inspectedPickup && page==='inventory' ? () => {
                if(props.list(inspectedOwned)) {
                  notify('已放入出售柜')
                  setDialog(null)
                }
              } : undefined}
              cabinetFull={!canPlaceInCabinet(state,!!displayGrade(inspectionCard))}
              onDiscoverDefects={ids=>commit({type:'RECORD_CARD_DEFECTS',uid:inspectionCard.uid,ids,id:newId()})}
              appraisal={inspectionAppraisal?<TradeAppraisal state={state} card={inspectionAppraisal} act={perform} inline ready/>:null}
              beginnerGuide={!!dialog.beginnerGuide&&(state.beginnerGuide==='enabled'||state.beginnerGuide==='active')}
              onGuideComplete={()=>perform({type:'COMPLETE_BEGINNER_GUIDE',id:newId()},'')}
              gradeDisabled={
                !inspectedOwned || !gradingUnlocked(state) ||
                unlockLevel(state)<activeAgency.level || state.cash < activeAgency.fee ||
                state.gradingJobs.length >= GRADING_JOB_LIMIT
              }
              gradeHint={
                !gradingUnlocked(state)
                  ? "评级未解锁"
                  : unlockLevel(state)<activeAgency.level ? `${selectedAgency} 需 Lv.${activeAgency.level}`
                  : state.cash < activeAgency.fee
                    ? `资金不足 · 送评费 ${money(activeAgency.fee)}`
                    : state.gradingJobs.length >= GRADING_JOB_LIMIT
                      ? `委托已满（${GRADING_JOB_LIMIT}/${GRADING_JOB_LIMIT}）`
                      : inspectionCard.restoration?.length?'有修复记录 · 拒评不退费':''
              }
            />
          ) : (
            <CardArtworkDetail card={dialog.card}/>
          )}
        </Modal>
      ) : null}
      {manual && <GameEncyclopedia state={state} catalog={props} onClose={()=>setManual(false)}/>}
      </WindowHost>
    </div>
  );
}

function SettingsContent({leave,cancel,confirm,children}:{
  leave:'title'|'quit'|null; cancel:()=>void; confirm:()=>void; children:React.ReactNode
}) {
  useWindowBack(leave?cancel:undefined)
  const safe=useRef<HTMLButtonElement>(null)
  useEffect(()=>{if(leave)safe.current?.focus()},[leave])
  return <section className="desk-settings">
    {children}
    {leave&&<section className="desk-risk" aria-label="离开游戏确认">
      <h3>{leave==='title'?'返回标题页？':'退出游戏？'}</h3>
      <p>本日未结算的进度将丢失。</p>
      <div className="scene-modal-actions">
        <button className="button secondary" ref={safe} onClick={cancel}>留在游戏</button>
        <button className="button primary" onClick={confirm}>{leave==='title'?'确认返回标题页':'确认退出游戏'}</button>
      </div>
    </section>}
  </section>
}
