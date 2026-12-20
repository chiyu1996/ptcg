import { displayName, simplifiedChinese } from './lib/locale'
import { CardArtworkDetail } from './components/CardArtworkDetail'
import { ConsignmentTerms } from './components/ConsignmentTerms'
import { consignmentBasePrice } from './game/consignment'
import { featureUnlocked, pageUnlocked } from './game/unlocks'
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  ShoppingBag,
  X,
} from './components/PixelIcons';
import { useGame } from "./hooks/useGame";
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
import { WindowHost } from './components/WindowHost'
import { GameEncyclopedia } from './components/GameEncyclopedia'
import { CustomerProfile } from './components/CustomerProfile';
import { DailyBriefing } from './components/DailyBriefing';
import { DayStatistics } from './components/DayStatistics';
import { needsDailyBriefing } from './game/daily-briefing';
import { GameNotebook } from './components/GameNotebook';
import ShopJourney from './pages/ShopJourney';
import { SkillLedger } from './components/SkillLedger';
import { TradeModal } from "./components/TradeModal";
import { CertificateLookup } from './components/CertificateLookup'
import { gradingPause } from './game/industry'
import { CardInspector } from "./components/CardInspector";

import { TransactionFeedback } from './components/TransactionFeedback';
import Shop from "./pages/Shop";
import Packs from "./pages/Packs";
import { PackReveal } from "./components/PackReveal";
import type { OpeningSession } from "./lib/pack-reveal";
import Inventory from "./pages/Inventory";
import Shelves from './pages/Shelves';
import Grading, { GradeClaim } from "./pages/Grading";
import { GradingDesk } from './components/GradingDesk'
import { GradingReview } from './components/GradingReview'
import { instrumentUnlocked } from './game/grading-instrument'
import Finance from './pages/Finance'
import Operations from './pages/Operations'
import { shopTier } from './game/shop-tiers'
import { recommendedCardQuote } from './game/counter-pricing'
import {MailOptions} from './components/MailOptions'
import {postalRate,type MailSpeed} from './game/agency-pricing'
import { agencyFor } from './game/business'
import { canPlaceInCabinet, isSalePaused } from './game/sale-cabinet'
import { displayGrade, displayAgency } from './game/authenticity'
import { printKey } from './game/collectors'
import { TradeAppraisal } from './components/TradeAppraisal'
import type { AgencyId } from './game/types'
import type {
  Card,
  CounterCustomer,
  GameAction,
  Listing,
  OwnedCard,
  Page,
  Product,
} from "./game/types";
import type { ViewProps } from "./ui-types";
import { AfterHoursMarket } from './components/AfterHoursMarket'
import { nightActivity, nightFinished } from './game/after-hours-visit'
import { TitleScreen } from './components/TitleScreen'
import type { ActiveGame } from './components/TitleScreen'
import { quitDesktopGame } from './lib/desktop'
import { openingContents } from './game/random'

type Dialog =
  | { type: "trade"; item: Product }
  | { type: "price"; listing: Listing }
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
  const receipt = receipts.find(r=>r.bulk) ?? receipts[0];
  const [leave,setLeave]=useState<'title'|'quit'|null>(null);
  const [settings,setSettings]=useState(false)
  const [manual,setManual]=useState(false)
  const [page, setPage] = useState<Page>("shop");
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
  const [priceDraft, setPriceDraft] = useState(0);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const notify = (text: string) => {
    setToast(simplifiedChinese(text));
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 2200);
  };
  useEffect(() => () => clearTimeout(toastTimer.current), []);
  const navigate = (next: Page) => {
    if(!pageUnlocked(state,next))return;
    if(nightFinished(state) && next!=='shop')return
    // The panel close button and close-all navigation bypass the activity's back button.
    if(page==='operations' && next!=='operations' && nightActivity(state) && !nightFinished(state)){
      if(commit({type:'EXIT_AFTER_HOURS',id:newId()}))setPage('shop')
      return
    }
    if (next === 'catalog') { setPage('packs'); return; }
    setPage(next);
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  const perform = (action: GameAction, success: string) => {
    const ok = commit(action, hasReceipt => {
      if(hasReceipt){setToast('');clearTimeout(toastTimer.current);}
      else if(success&&!['LIST_CARD','LIST_PRODUCT','UNLIST','REPRICE','BUY','COUNTER_OFFER','COUNTER_ACCEPT','CHAT_CUSTOMER','APPRAISE_CARD','NEXT_CARD','NEXT_CUSTOMER','DECLINE_CARD','DISMISS_CUSTOMER','ACCEPT_CONSIGNMENT','BUY_VISITOR_CARD'].includes(action.type))notify(success);
    });
    if(!ok)notify("操作未完成，请检查可用资金、库存与货架空间。");
    return ok;
  };
  const unlist = (listingId: string) =>
    perform(
      { type: "UNLIST", listingId, id: newId() },
      state.listings.find(l => l.id === listingId)?.consignment ? "已取消寄售，卡牌已归还顾客。" : "商品已下架，库存已归还。",
    );
  const reprice = (id: string) => {
    const listing = state.listings.find((l) => l.id === id);
    if (listing) {
      setPriceDraft(listing.price);
      setDialog({ type: "price", listing });
    }
  };
  const gradeCard = (uid: string, agency: AgencyId = selectedAgency) => setGrading({uid,agency});
  const review=typeof state.gradingReview==='object' ? state.gradingReview : undefined
  const reviewCard=review && (state.cards.find(c=>c.uid===review.uid) ?? state.gradingJobs.find(j=>j.balanceDue && j.card.uid===review.uid)?.card)
  const [deferredGrades,deferGrades]=useState<{day:number;ids:string[]}>({day:0,ids:[]})
  const deferredToday=deferredGrades.day===state.day ? deferredGrades.ids : []
  const arrival=needsDailyBriefing(state) && state.gradingJobs.find(j=>j.balanceDue && j.dueDay===state.day && !deferredToday.includes(j.id))
  const gradingCard = grading && state.cards.find(c=>c.uid===grading.uid&&!displayGrade(c));
  // The save owns pending events. Consume one at a time, only at the counter.
  const atCounter = page==='shop' && !dialog && !session && !grading && !settings && !manual && !leave
  const readyForEvent = atCounter && !receipt?.bulk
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
    buy: (item) => setDialog({type:"trade",item}),
    list: (item) => perform({type:"LIST_CARD",uid:item.uid,price:recommendedCardQuote(item,state),id:newId()}, ""),
    detail: (card) => setDialog({ type: "detail", card, opener: document.activeElement instanceof HTMLElement ? document.activeElement : null }),
    inspectCustomer: (guest,opener) => setDialog({type:'customer',guest,opener}),
    unlist,
    reprice,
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

  return (
    <div className="app-shell game-shell pixel-world cartoon-ui at-counter" data-premises-tier={shopTier(state).tier}>
      <WindowHost onHome={() => {
        setDialog(null); setSession(null); setLeave(null); setGrading(null)
        setManual(false); setSettings(false); setPage('shop')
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
              <button className="text-button" onClick={()=>setLeave('title')}>存档管理</button>
            </div>
          ) : null}
          </div></details> : null}
          <Shop {...props} closeDay={nextDay} settings={()=>setSettings(true)} calendar={()=>setDialog({type:'calendar'})} />
          {dialog?.type==='calendar' && <DailyBriefing state={state} onClose={()=>setDialog(null)}/>}
          {readyForEvent && (state.pendingDayReport!==undefined?<DayStatistics state={state} day={state.pendingDayReport} closing onClose={()=>commit({type:'DISMISS_DAY_REPORT',day:state.pendingDayReport!,id:newId()})}/>:
            review && reviewCard ? <GradingReview card={reviewCard} missedDefectIds={review.missedDefectIds}
              onClose={()=>commit({type:'ACK_GRADING_REVIEW',uid:review.uid,id:newId()})}/>:
            arrival ? <GradeClaim key={arrival.id} job={arrival} cash={state.cash}
              onPay={()=>perform({type:'CLAIM_GRADE',uid:arrival.card.uid,id:newId()},'已补差领取，卡片已放入评级收藏。')}
              onClose={()=>deferGrades({day:state.day,ids:[...deferredToday,arrival.id]})}/>:
            needsDailyBriefing(state)?<DailyBriefing state={state} journey={()=>navigate('journey')} start={()=>perform({type:'START_BUSINESS',id:newId()},'已开始营业。')}/>:null)}
          {page === "packs" ? <Packs {...props} open={open}/> : (
          <GameNotebook page={page} navigate={navigate} state={state}>
          {page === 'journey' ? <ShopJourney {...props}/> : page === 'skills' ? (
            <SkillLedger state={state}/>
          ) : page === "inventory" ? (
            <Inventory {...props} />
          ) : page === 'shelves' ? (
            <Shelves {...props} />
          ) : page === 'business' ? (
            <Finance {...props}/>
          ) : page === 'operations' && pageUnlocked(state,page) ? (
            <AfterHoursMarket state={state} act={perform} detail={props.detail} cardPool={market.cards} finishDay={nextDay} onExit={()=>setPage('shop')}/>
          ) : page === 'workshop' && pageUnlocked(state,page) ? (
            <Operations {...props}/>
          ) : page === 'grading' && pageUnlocked(state,page) ? (
            <Grading {...props} speed={mailSpeed} choose={chooseSpeed} grade={gradeCard} selectedAgency={selectedAgency} selectAgency={setSelectedAgency}/>
          ) : null}
          </GameNotebook>
          )}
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
      {dialog?.type === "price" ? (
        <Modal title="调整售价" onClose={() => setDialog(null)}>
          <div className="trade-product">
            <div className="trade-icon">
              <ShoppingBag size={23} />
            </div>
            <div>
              <h3>{displayName(dialog.listing.name, dialog.listing.card?.language)}</h3>
              <p>
                在架 {dialog.listing.quantity} 件 · {dialog.listing.card && displayGrade(dialog.listing.card) && !dialog.listing.consignment
                  ? `${displayAgency(dialog.listing.card) ?? 'CCIC'} ${displayGrade(dialog.listing.card)} 分 · 推荐价 ${money(recommendedCardQuote(dialog.listing.card,state))}`
                  : `参考价 ${money(dialog.listing.basePrice)}`}
              </p>
            </div>
          </div>
          <label className="form-field">
            新的每件售价
            <div className="price-input">
              <span>¥</span>
              <input
                type="number"
                aria-label="新的每件售价"
                min={dialog.listing.consignment?consignmentBasePrice(dialog.listing):1}
                max={1000000}
                value={priceDraft}
                onChange={(e) => setPriceDraft(Number(e.target.value))}
              />
            </div>
          </label>
          {dialog.listing.consignment?<ConsignmentTerms listing={dialog.listing} price={priceDraft}/>:null}
          <button
            className="button primary modal-action"
            disabled={
              !Number.isSafeInteger(priceDraft) ||
              priceDraft < (dialog.listing.consignment?consignmentBasePrice(dialog.listing):1) ||
              priceDraft > 1000000
            }
            onClick={() => {
              if (
                perform(
                  {
                    type: "REPRICE",
                    listingId: dialog.listing.id,
                    price: priceDraft,
                    id: newId(),
                  },
                  "售价已更新。",
                )
              )
                setDialog(null);
            }}
          >
            保存售价 <Check size={15} />
          </button>
        </Modal>
      ) : null}
      {dialog?.type === "trade" ? (
        <TradeModal item={dialog.item} state={state} close={()=>setDialog(null)}
          confirm={boxes=>{
            if (perform({type:'ORDER_BOXES',setId:dialog.item.setId!,boxes,id:newId()},'预订成功，明早到货。'))setDialog(null)
          }}/>
      ) : null}
      {grading&&gradingCard?<GradingDesk key={gradingCard.uid} card={gradingCard} agencyId={grading.agency}
        discover={ids=>commit({type:'RECORD_CARD_DEFECTS',uid:gradingCard.uid,ids,id:newId()})}
        instrument={!!state.gradingInstrument&&instrumentUnlocked(state)}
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
              showAuth={!inspectedOffer || !!inspectedOffer.accusation}
              service={service}
              availabilityHint={inspectedPickup?'已预约取卡':inspectionAvailability}
              grade={() => gradeCard(inspectedCard.uid)}
              gradeVisible={featureUnlocked(state,'grading')}
              marketPrice={recommendedCardQuote(inspectedCard,state)}
              list={inspectedOwned && !inspectedPickup && (page==='inventory'||page==='shelves') ? () => {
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
      {settings ? (
        <Modal title="存档设置" onClose={() => setSettings(false)}>
          <div className="settings-stamp"><strong>{shopTier(state).name}</strong> 第 {state.day} 天 · 每日结算时存档</div>
          <label className="settings-action music-volume">
            <svg width="19" height="19" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M5 2h10v10h-1v1h-3v-1h-1v-2h1V9h2V5H7v9H6v1H3v-1H2v-2h1v-1h2z"/></svg>
            <strong>背景音乐</strong>
            <input aria-label="背景音乐音量" type="range" min="0" max="100" value={music.volume}
              onChange={event => music.setVolume(event.currentTarget.valueAsNumber)}/>
            <output>{music.volume ? `${music.volume}%` : '静音'}</output>
          </label>
          <button className="settings-action" onClick={()=>setManual(true)}><BookOpen size={19}/><div><strong>游戏百科</strong></div><ArrowRight size={15}/></button>
          <button className="settings-action" onClick={()=>setLeave('title')}><ArrowRight size={19}/><div><strong>返回标题页</strong></div><ArrowUpRight size={15}/></button>
          <button className="settings-action" onClick={()=>setLeave('quit')}><X size={19}/><div><strong>退出游戏</strong></div></button>
        </Modal>
      ) : null}
      {manual && <GameEncyclopedia state={state} catalog={props} onClose={()=>setManual(false)}/>}
      {leave?<Modal title={leave==='title'?'返回标题页？':'退出游戏？'} onClose={()=>setLeave(null)}><div className="scene-rule-copy"><p>本日未结算的进度将丢失。</p><div className="scene-modal-actions"><button className="button secondary" data-window-focus onClick={()=>setLeave(null)}>留在游戏</button><button className="button primary" onClick={()=>leave==='title'?exit():quit()}>{leave==='title'?'确认返回标题页':'确认退出游戏'}</button></div></div></Modal>:null}
      </WindowHost>
    </div>
  );
}
