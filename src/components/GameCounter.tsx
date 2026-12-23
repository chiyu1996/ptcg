import { counterfeit } from '../data/balance/trading.json'
import { displayGrade, knownFraud } from '../game/authenticity'
import { useMemo } from 'react'
import { quickBasket } from '../game/engine'
import { cardRarityLabel } from '../game/pull-rates'
import { useCounterBid } from '../hooks/useCounterBid'
import { ArrowRight, Check, Handshake, MessageCircle, ScanSearch, ShieldAlert, ShieldCheck, X } from './PixelIcons'
import { tradeRevision, needsConsignmentChat, counterAcceptanceProblem, counterCard, exposedSellerOffer, REPORT_REPUTATION_GAIN } from '../game/reception'
import { authenticityLabel, ownerOf, skillLevel } from '../game/owner'
import { money } from '../game/catalog'
import { canPlaceInCabinet } from '../game/sale-cabinet'
import { displayName } from '../lib/locale'
import { newId } from '../lib/crypto-random'
import type { GameAction, GameState, OwnedCard } from '../game/types'

import { cardQuoteDetails, hasCardEstimate, recommendedSaleQuote } from '../game/counter-pricing'
import { MarketPrice } from './MarketPrice'
import { CounterQuoteTools } from './CounterQuoteTools'
import { commissionPercent, consignmentBasePrice } from '../game/consignment'
import { ConsignmentTerms } from './ConsignmentTerms'
import { negotiationLimit } from '../game/customer-psychology'
import { CollectionTalk } from './CollectionTalk'
import { TradeAppraisal } from './TradeAppraisal'
import { CertificateLookup } from './CertificateLookup'
import { listingCost } from '../game/cost-basis'
import { openingCardValue } from '../game/shopping'

export function GameCounter({ state, act, blocked, afterHours, restock, detail }: { state: GameState; act: (a: GameAction, text: string) => boolean; blocked: boolean; closeDay: () => void; afterHours?: () => void; restock: () => void; detail:(card:OwnedCard)=>void }) {
  const guest = state.reception?.active
  const [bid, setBid] = useCounterBid(guest)
  const basket=useMemo(()=>quickBasket(state),[state])
  if (!guest) return <aside className="trade-clipboard clipboard-empty"><span className="clipboard-clip"/><h2>{state.reception?.queue.length ? '等待下一位顾客' : '今日接待完毕'}</h2>{!state.reception?.queue.length&&afterHours ? <button className="game-button accept-trade" aria-label="前往拍卖与福袋" disabled={blocked} onClick={afterHours}>去后街 <ArrowRight size={18}/></button> : null}</aside>
  const owner = ownerOf(state), card = counterCard(state)
  const expectedTrade=tradeRevision(guest)
  const item = guest.items?.[guest.itemIndex ?? 0]
  const listing = state.listings.find(l => l.id === (item?.listingId ?? guest.listingId))
  const offer = state.business?.offers.find(o => o.id === (item?.offerId ?? guest.offerId))
  if(guest.kind==='buy'&&!listing&&guest.stage!=='resolved')return <aside className="trade-clipboard clipboard-empty stock-wait-note" aria-label="顾客等候补货"><span className="clipboard-clip"/><h2>出售柜缺货</h2><button className="game-button accept-trade" aria-label="从卡册选择补货卡牌" disabled={blocked} onClick={restock}>补货 <ArrowRight size={18}/></button><button className="text-button stock-turn-away" aria-label="暂不补货，请客人下次再来" disabled={blocked} onClick={()=>act({type:'DISMISS_CUSTOMER',expectedTrade,id:newId()},'已送客。')}>送客</button></aside>
  const buying = guest.kind === 'buy', consign = guest.kind === 'consign'
  const ready = guest.stage === 'negotiating' && !blocked, resolved = guest.stage === 'resolved'
  const chatFirst=needsConsignmentChat(state,guest)
  const bargaining = ready && !guest.finalOffer&&!chatFirst&&!(consign&&card&&knownFraud(card))
  const asked = guest.offer
  const unchecked = card && !hasCardEstimate(card)
  const quote = card && !unchecked ? cardQuoteDetails(card,state) : undefined
  const recommendation = listing && !unchecked ? recommendedSaleQuote(listing,state) : undefined
  const floorApplies = quote && recommendation && recommendation.price > quote.price
  const opening=listing&&openingCardValue(state,guest,listing)
  const contractFloor=Math.max(buying?asked:1,listing?.consignment?consignmentBasePrice(listing):1)
  const canBid = Number.isSafeInteger(bid) && bid >= contractFloor && bid <= 1_000_000 && (buying || consign || bid <= state.cash && bid <= (offer?.asking ?? 0))
  const full = consign && !canPlaceInCabinet(state,!!card&&!!displayGrade(card))
  const acceptProblem = counterAcceptanceProblem(state,guest)
  const exposedOffer=exposedSellerOffer(state,guest),admitted=exposedOffer?.counterfeitPrice!==undefined
  const reportGain=REPORT_REPUTATION_GAIN
  const outcome = guest.result === 'reported' ? '警方已带走卖家' : guest.result === 'bought' ? '收卡成功' : guest.result === 'sold' ? '交易完成' : guest.result === 'consigned' ? '寄售已上架' : guest.result === 'exposed' ? '假卡被识破' : '本次交易结束'
  const noPurchase = buying && guest.items?.length === 0
  const cost = buying && listing ? listingCost(listing) : undefined
  return <aside className={`trade-clipboard ${resolved ? 'trade-complete' : guest.finalOffer ? 'trade-final-offer' : ''}`} aria-label="柜台交易便笺" data-active-customer={guest.id}>
    <div className="clipboard-content">
    <div className="trade-summary">
    <div className="trade-item-name"><small>{opening?'首位收藏家 · 预算 '+money(guest.wallet??0):guest.wish&&!resolved ? guest.wish.label+' · 预算 '+money(guest.wallet??0) : buying ? '顾客想买' : consign ? '顾客想寄售' : '顾客想出售'}</small><h2>{card ? displayName(card.name, card.language) : listing ? displayName(listing.name) : '随便逛逛'}</h2></div>
    {!noPurchase?<section className="trade-inspection-note" aria-label="估价与验卡结论"><div className="trade-inspection-content"><dl className="trade-facts">
      <div><dt>推荐价</dt><dd>{unchecked?<strong title="放大检查卡牌正反面后可估价">？ 未验品</strong>:quote&&!floorApplies?<MarketPrice quote={quote}/>:recommendation?money(recommendation.price):'—'}</dd></div>
      {floorApplies && quote.multiplier!==1 && <div><dt>行情</dt><dd><MarketPrice quote={quote}/></dd></div>}
      <div><dt>{card ? '稀有度' : '商品类型'}</dt><dd>{card ? cardRarityLabel(card) : '扩充卡包'}</dd></div>
    </dl>
    {card && (buying || knownFraud(card)) ? <p className={`paper-authenticity ${knownFraud(card) ? 'is-fake' : ''}`}>{card.slabExposed?'已识破虚假评级':authenticityLabel(card)}</p> : null}
    {!listing?.consignment&&!resolved?<dl className="desk-cost"><dt>{buying?'单件成本':consign?'寄售垫款':'按要价收购'}</dt><dd>{buying?cost===undefined?'未记录':`¥${cost.toLocaleString('zh-CN',{maximumFractionDigits:2})}`:money(consign?0:asked)}</dd></dl>:null}
    {card&&displayGrade(card)?<CertificateLookup key={card.uid} card={card} state={state}/>:null}
    {consign?<p className="paper-contract">寄售 3 天 · 佣金 {commissionPercent}% ＋ 差价</p>:null}
    {listing?.consignment ? <ConsignmentTerms listing={listing} price={bid}/> : null}
    </div></section>:null}
    {card&&!resolved?<div className="trade-inspection-tools"><button disabled={!ready} onClick={()=>detail(card)} aria-label="放大检查卡牌"><ScanSearch size={16}/>放大检查</button><TradeAppraisal key={card.uid} state={state} card={card} ready={ready} act={act}/><CollectionTalk key={'talk-'+card.uid} state={state} card={card} ready={ready&&!admitted} act={act}/></div>:null}
    </div>
    <div className="trade-exchange">
    {!noPurchase&&guest.result!=='reported'?<div className={`paper-price ${guest.finalOffer&&!resolved?'is-final-offer':''}`}><span>{admitted ? '假卡收购价' : guest.finalOffer&&!resolved ? '最终报价' : consign ? '寄售基准' : buying ? resolved?'成交价':'顾客出价' : '卖家要价'}</span><strong>{money(asked)}</strong>{!resolved&&!guest.finalOffer?<i>{admitted?`≤ 真卡估值 ${Number((counterfeit.surrenderRate*100).toFixed(6))}%`:`议价 ${guest.attempts} / ${negotiationLimit(guest,skillLevel(owner.conversationXp))}`}</i>:null}</div>:null}
    {resolved ? <div className="paper-outcome"><strong className={guest.result === 'exposed' ? 'outcome-warning' : ''}>{outcome}</strong>{guest.amount ? <span>{guest.amount > 0 ? '+' : '−'}{money(Math.abs(guest.amount))}</span> : null}</div> : <>
      {admitted ? <p className="counterfeit-admission"><ShieldAlert size={15}/>卖家已承认是假卡。</p> : <form className="paper-offer" onSubmit={e => { e.preventDefault(); if (bargaining && canBid && owner.stamina >= 6 && !full) act({ type:'COUNTER_OFFER',expectedTrade, price: bid, id: newId() }, '报价已递给顾客。') }}>
        <label htmlFor="counter-bid">{consign?'我的寄售基准报价':`我的${buying ? '售价' : '收购报价'}`}</label><div className="handwritten-input"><span>¥</span><input id="counter-bid" aria-label="柜台报价" type="number" min={contractFloor} max={1_000_000} value={bid} onChange={e => setBid(Number(e.target.value))} disabled={!ready} readOnly={!!guest.finalOffer}/><button aria-label="提出报价 · −6 体力" type="submit" disabled={!bargaining || !canBid || owner.stamina < 6 || full}><Handshake size={20}/><span>{guest.finalOffer?'已定价':'还价'}</span></button></div>
        {buying && listing && !guest.finalOffer ? <CounterQuoteTools value={bid} change={setBid} recommendation={recommendation} disabled={!bargaining}/> : null}
        {bargaining&&buying&&bid<asked?<p className="paper-contract" role="status">售价不能低于顾客出价 {money(asked)}</p>
          :bargaining&&opening&&bid===asked&&asked<(guest.wallet??0)?<p className="paper-contract">试试 +10% 再还价，争取收藏溢价。</p>:null}
        {owner.stamina<6?<p className="paper-contract">议价体力不足</p>:null}
      </form>}
    </>}
    </div>
    </div>
    <div className="trade-decision-column">
    {basket&&<button className="basket-accept" disabled={!ready} onClick={()=>act({type:'CHECKOUT_BASKET',expectedTrade,total:basket.total,id:newId()},'')}>
      整篮接受出价 · {basket.count} 张合计 {money(basket.total)}
    </button>}
    {exposedOffer&&!admitted?<button className="counterfeit-confront" disabled={!ready} onClick={()=>act({type:'CONFRONT_SELLER',expectedTrade,id:newId()},'')}><ShieldAlert size={17}/><span>与卖家对质</span></button>:null}
    {resolved ? null : <><div className="paper-decisions">{chatFirst?<button className="game-button accept-trade" disabled={!ready} onClick={()=>act({type:'CHAT_CUSTOMER',expectedTrade,id:newId()},'')}><MessageCircle size={20}/>谈到寄售底价</button>:<button className="game-button accept-trade" disabled={!ready || !!acceptProblem} aria-describedby={ready&&acceptProblem?'counter-accept-problem':undefined} onClick={() => act({ type:'COUNTER_ACCEPT',expectedTrade, id: newId() }, '请查看本张卡的交易结果。')}><Check size={20}/><span>{admitted ? asked?'收下假卡':'免费收下假卡' : guest.finalOffer ? '接受最终报价' : consign ? '接受寄售' : `接受${buying ? '出价' : '要价'}`}</span></button>}<button className="game-button decline-trade" aria-label="跳过本张卡" title="跳过本张卡，继续查看其他卡牌" disabled={!ready} onClick={() => act({ type:'DECLINE_CARD',expectedTrade, id: newId() }, '')}><X size={25}/></button></div>{ready&&!chatFirst&&acceptProblem?<p id="counter-accept-problem" className="counter-accept-problem" role="status">{acceptProblem}</p>:null}{admitted?<button className="counterfeit-report" disabled={!ready} title={`报警后声望 +${reportGain}，结束该卖家全部交易`} onClick={()=>act({type:'REPORT_SELLER',expectedTrade,id:newId()},'警方已带走涉假卖家，店铺声望提升。')}><ShieldCheck size={19}/><span>报警<small>声望 +{reportGain} · 结束接待</small></span></button>:null}<button className="dismiss-basket" disabled={!ready} onClick={() => act({ type:'DISMISS_CUSTOMER',expectedTrade, id: newId() }, '')}>结束接待</button></>}
    </div>
  </aside>
}
