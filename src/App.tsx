import { LenderVisit } from './components/LenderVisit'
import { isBankrupt, LOAN_DAYS } from './game/emergency-loan'
import { simplifiedChinese } from './lib/locale'
import { CardArtworkDetail } from './components/CardArtworkDetail'
import { featureUnlocked, pageUnlocked } from './game/unlocks'
import { Activity, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  X,
} from './components/PixelIcons';
import { useGame } from "./hooks/useGame";
import { exposedSellerOffer } from "./game/reception";
import { newId, randomRoll } from "./lib/crypto-random";
import { useBackgroundMusic } from './hooks/useBackgroundMusic'
import { useCatalog, useMarketCatalog } from "./hooks/useCatalog";
import {
  gameReducer,
  gradingUnlocked,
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
import { CardInspector } from "./components/CardInspector";

import { TransactionFeedback } from './components/TransactionFeedback';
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
import { shopTier } from './game/shop-tiers'
import { recommendedCardQuote } from './game/counter-pricing'
import {MailOptions} from './components/MailOptions'
import {postalRate,type MailSpeed} from './game/agency-pricing'
import { agencyFor } from './game/business'
import { canPlaceInCabinet, isSalePaused } from './game/sale-cabinet'
import { displayGrade } from './game/authenticity'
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

type Dialog =
  | { type: "detail"; card: Card | OwnedCard; opener: HTMLElement | null }
  | { type: "calendar" }
  | { type: 'customer'; guest: CounterCustomer; opener: HTMLElement | null }
  | null;

export default function App() {
  const [active,setActive]=useState<ActiveGame|null>(null)
  const [exited,setExited]=useState(false)
  const quit=()=>{if(!quitDesktopGame()){setActive(null);setExited(true)}}
  if(exited)return <main className="game-exited pixel-world cartoon-ui"><span aria-hidden="true">☾</span><h1>游戏已退出</h1><button className="button primary" onClick={()=>setExited(false)}>返回标题页</button></main>
  return active?<GameSession key={active.slotId} active={active} exit={()=>setActive(null)} quit={quit}/>:<TitleScreen start={setActive} quit={quit}/>
}

function GameSession({active,exit,quit}:{active:ActiveGame;exit:()=>void;quit:()=>void}) {
  const { state, commit, saveWarning, receipts, dismissReceipt } = useGame(active);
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
    if(state.business?.day===state.day&&state.reception?.day!==state.day)commit({type:'PREPARE_RECEPTION',id:`reception-day-${state.day}`})
  },[state.day,state.business?.day,state.reception?.day,commit])
  useEffect(()=>{
    if(featureUnlocked(state,'afterHours')&&market.cards?.length)commit({type:'PREPARE_BLIND_POOL',pool:market.cards,rolls:Array.from({length:12},randomRoll),id:`blind-prepare-v1-${state.day}`})
  },[market.cards,state.day,state.premises,state.legacyUnlockLevel,commit])
  const [session, setSession] = useState<OpeningSession | null>(null);
  const music = useBackgroundMusic(!!session)
  const [toast, setToast] = useState("");
  const toastElement=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(!toast||!toastElement.current)return;
    toastElement.current.hidePopover();
    toastElement.current.showPopover();
  },[toast,dialog,page,session]);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const notify = (text: string) => {
    setToast(simplifiedChinese(text));
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 2200);
  };
  useEffect(() => () => clearTimeout(toastTimer.current), []);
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
      if(hasReceipt){setToast('');clearTimeout(toastTimer.current);}
      else if(success&&!['LIST_CARD','LIST_PRODUCT','UNLIST','REPRICE','BUY','COUNTER_OFFER','COUNTER_ACCEPT','CHAT_CUSTOMER','APPRAISE_CARD','NEXT_CARD','NEXT_CUSTOMER','DECLINE_CARD','DISMISS_CUSTOMER','ACCEPT_CONSIGNMENT','BUY_VISITOR_CARD'].includes(action.type))notify(success);
    });
    if(!ok)notify("操作未完成，请检查可用资金、库存与出售柜空间。");
    return ok;
  };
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
  const atCounter = page==='shop' && !dialog && !session && !grading && !manual && !leave
  const readyForEvent = atCounter
  const inspectedSnapshot = dialog?.type === "detail" && "uid" in dialog.card ? dialog.card : undefined;
  const inspectedOwned = inspectedSnapshot && state.cards.find(c => c.uid === inspectedSnapshot.uid);
  const inspectedJob = inspectedSnapshot && state.gradingJobs.find(j => j.card.uid === inspectedSnapshot.uid);
  const inspectedListing = inspectedSnapshot && state.listings.find(l => l.card?.uid === inspectedSnapshot.uid);
  const inspectedOffer=inspectedSnapshot&&state.business?.offers.find(o=>o.card.uid===inspectedSnapshot.uid&&o.status==='open');
  const inspectedWeekly = state.weeklyAuction?.lots.find(l=>l.card.uid===inspectedSnapshot?.uid)?.card;
  const inspectedAuction = state.business?.auction.cards.find(c=>c.uid===inspectedSnapshot?.uid);
  const inspectedPrize = state.blindPool?.cards.find(c=>c.uid===inspectedSnapshot?.uid);
  const inspectedPickup = state.pickup?.card.uid===inspectedSnapshot?.uid ? state.pickup?.card : undefined;
  const inspectedCard = inspectedOwned || inspectedJob?.card || inspectedListing?.card || inspectedOffer?.card || inspectedWeekly || inspectedAuction || inspectedPrize || inspectedPickup || inspectedSnapshot;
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
    detail: (card) => setDialog({ type: "detail", card, opener: document.activeElement instanceof HTMLElement ? document.activeElement : null }),
    inspectCustomer: (guest,opener) => setDialog({type:'customer',guest,opener}),
    unlist,
    notify,
    shopBlocked: !readyForEvent || state.pendingDayReport!==undefined || !!reviewCard || needsDailyBriefing(state),
    act:perform,
  };
  const nextDay = () => {
    if(state.businessClosedDay!==state.day){
      if(perform({type:'CLOSE_BUSINESS',id:newId()},'已打烊，剩余交易已放弃。')&&featureUnlocked(state,'afterHours'))setPage('operations');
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
          locked:!!session||needsDailyBriefing(state),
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
          {readyForEvent && (state.pendingDayReport!==undefined?<DayStatistics state={state} day={state.pendingDayReport} closing onClose={()=>commit({type:'DISMISS_DAY_REPORT',day:state.pendingDayReport!,id:newId()})}/>:
            review && reviewCard ? <GradingReview card={reviewCard} missedDefectIds={review.missedDefectIds}
              onClose={()=>commit({type:'ACK_GRADING_REVIEW',uid:review.uid,id:newId()})}/>:
            arrival ? <GradeClaim key={arrival.id} job={arrival} cash={state.cash}
              onPay={()=>perform({type:'CLAIM_GRADE',uid:arrival.card.uid,id:newId()},'已补差领取，卡片已放入评级收藏。')}
              onClose={()=>deferGrades({day:state.day,ids:[...deferredToday,arrival.id]})}/>:
            needsDailyBriefing(state)?<DailyBriefing state={state} journey={()=>navigate('journey')} start={()=>perform({type:'START_BUSINESS',id:newId()},'已开始营业。')}/>:null)}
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
                    <button className="settings-action" onClick={()=>setLeave('quit')}><X size={19}/><div><strong>退出游戏</strong></div></button>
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
      {receipt && (receipt.bulk || page==='shop') && <TransactionFeedback key={receipt.id} receipt={receipt} close={()=>dismissReceipt(receipt.id)}/>}
      {toast ? (
        <div ref={toastElement} className="toast" role="status" popover="manual">
          <Check size={17} />
          <span>{toast}</span>
          <button
            className="icon-button"
            aria-label="关闭通知"
            onClick={() => setToast("")}
          >
            <X size={14} />
          </button>
        </div>
      ) : null}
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
        service={service} canSubmit={gradingUnlocked(state)&&unlockLevel(state)>=activeAgency.level&&state.cash>=activeAgency.fee&&state.gradingJobs.length<3}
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
          {"uid" in dialog.card && inspectedCard ? (
            <CardInspector
              key={inspectedCard.uid}
              card={inspectedCard}
              certificateLookup={displayGrade(inspectedCard)?<CertificateLookup card={inspectedCard} state={state}/>:null}
              showAuth={!inspectedOffer || inspectedOffer.accusation==='correct'}
              service={service}
              availabilityHint={inspectedPickup?'已预约取卡':inspectionAvailability}
              grade={() => gradeCard(inspectedCard.uid)}
              gradeVisible={page==='grading' && featureUnlocked(state,'grading')}
              marketPrice={recommendedCardQuote(inspectedCard,state)}
              list={inspectedOwned && !inspectedPickup && page==='inventory' ? () => {
                if(props.list(inspectedOwned)) {
                  notify('已放入出售柜')
                  setDialog(null)
                }
              } : undefined}
              cabinetFull={!canPlaceInCabinet(state,!!displayGrade(inspectedCard))}
              onDiscoverDefects={ids=>commit({type:'RECORD_CARD_DEFECTS',uid:inspectedCard.uid,ids,id:newId()})}
              appraisal={inspectionAppraisal?<TradeAppraisal state={state} card={inspectionAppraisal} act={perform} inline ready/>:null}
              gradeDisabled={
                !inspectedOwned || !gradingUnlocked(state) ||
                unlockLevel(state)<activeAgency.level || state.cash < activeAgency.fee ||
                state.gradingJobs.length >= 3
              }
              gradeHint={
                !gradingUnlocked(state)
                  ? "评级未解锁"
                  : unlockLevel(state)<activeAgency.level ? `${selectedAgency} 需 Lv.${activeAgency.level}`
                  : state.cash < activeAgency.fee
                    ? `资金不足 · 送评费 ${money(activeAgency.fee)}`
                    : state.gradingJobs.length >= 3
                      ? "委托已满（3/3）"
                      : inspectedCard.restoration?.length?'有修复记录 · 拒评不退费':''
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
