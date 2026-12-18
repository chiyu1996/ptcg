import { useCounterBid } from '../hooks/useCounterBid'
import { ArrowRight, MessageCircle, ScanSearch, ShieldAlert, X } from './PixelIcons'
import { counterCard, customerName } from '../game/reception'
import { appraisalRange, authenticityLabel, ownerOf, skillLevel } from '../game/owner'
import { marketValue } from '../game/business'
import { money } from '../game/catalog'
import { displayName } from '../lib/locale'
import { newId } from '../lib/crypto-random'
import type { Card, GameAction, GameState, OwnedCard } from '../game/types'
import { ConditionCard } from './ConditionCard'
import { ProductArt } from './ProductArt'

import { recommendedSaleQuote } from '../game/counter-pricing'
import { CounterQuoteTools } from './CounterQuoteTools'
import { commissionPercent, consignmentBasePrice } from '../game/consignment'
import { ConsignmentTerms } from './ConsignmentTerms'
import { negotiationLimit } from '../game/customer-psychology'

export type CounterAct=(action:GameAction,message:string)=>boolean
export function OwnerStatus({state}:{state:GameState;act:CounterAct}){
  const owner=ownerOf(state)
  return <section className="owner-status" aria-label="店主能力与体力">
    <div className="owner-intro"><small>店主手册</small><strong>眼力与口才，都是本钱。</strong></div>
    <div className="owner-skill"><span>鉴赏 <b>Lv.{skillLevel(owner.appraisalXp)}</b></span><small>{owner.appraisalXp} 经验 · 验卡成长</small></div>
    <div className="owner-skill"><span>谈话 <b>Lv.{skillLevel(owner.conversationXp)}</b></span><small>{owner.conversationXp} 经验 · 交谈议价成长</small></div>
    <div className="owner-stamina"><span>体力 <b data-owner-stamina>{owner.stamina} / 100</b></span><progress max={100} value={owner.stamina} aria-label="店主体力"/><small>信誉 <b data-owner-reputation>{owner.reputation} / 100</b> · 影响客流与出价</small></div>
  </section>
}

export function CounterDesk({state,act,detail,blocked}:{state:GameState;act:CounterAct;detail:(card:Card|OwnedCard)=>void;blocked:boolean}){
  const guest=state.reception?.active
  const [bid,setBid]=useCounterBid(guest)
  if(!guest)return <div className="counter-empty"><MessageCircle size={26}/><h3>{state.reception?.queue.length?'等待下一位顾客':'今日接待已结束'}</h3><p>{state.reception?.queue.length?'买家、卖家和寄售客户会依次进店。':'可整理库存或结束营业。'}</p></div>
  const owner=ownerOf(state),card=counterCard(state),listing=state.listings.find(l=>l.id===guest.listingId)
  const offer=state.business?.offers.find(o=>o.id===guest.offerId),buying=guest.kind==='buy',consign=guest.kind==='consign'
  const ready=guest.stage==='negotiating'&&!blocked,resolved=guest.stage==='resolved',canInspect=card&&(card.authenticity?.checkedLevel??0)<skillLevel(owner.appraisalXp)
  const name=card?displayName(card.name,card.language):listing?displayName(listing.name):'本次接待'
  const range=card?appraisalRange(card,marketValue(card,state),skillLevel(owner.appraisalXp)).map(money).join(' – '):listing?money(listing.basePrice):'—'
  const asked=guest.offer
  const contractFloor=listing?.consignment?consignmentBasePrice(listing):1
  const canBid=Number.isSafeInteger(bid)&&bid>=contractFloor&&bid<=1_000_000&&(buying?(guest.wallet===undefined||bid<=guest.wallet):consign||bid<=state.cash&&bid<=(offer?.asking??0))
  return <div className={`counter-desk ${resolved?'counter-resolved':''}`} data-active-customer={guest.id}>
    <div className="counter-item">
      <button className="counter-art" disabled={!card||blocked} onClick={()=>card&&detail(card)} aria-label="查看客户交易卡牌正反面">{card?<ConditionCard card={card}/>:listing?<ProductArt kind="pack" productId={listing.productId} image={listing.image}/>:<MessageCircle size={38}/>}</button>
      <div><small>{buying?'顾客想买':consign?'顾客想寄售':'顾客想出售'}</small><h3>{name}</h3>{card?<><span className={`authenticity-note ${card.authenticity?.assessment==='counterfeit'?'is-fake':''}`}>{authenticityLabel(card)}</span></>:null}<p>店主估价 <b>{range}</b></p><small>鉴赏越高，估价区间越窄；品相分数不等于真伪结论。</small></div>
    </div>
    <div className="counter-negotiation">
      <div className="counter-heading"><div><small>{buying?'买家':consign?'寄售客户':'卖家'} · 辨伪经验 {['','入门','一般','熟悉','老练','资深'][guest.insight]}</small><h3>与{customerName(state,guest)}谈一笔好交易</h3></div><span className="business-pill">{guest.stage==='arriving'?'正在进店':resolved?'接待结束':guest.finalOffer?'最终报价 · 等待决定':`议价 ${guest.attempts} / ${negotiationLimit(guest,skillLevel(owner.conversationXp))}`}</span></div>
      <p className={`counter-dialogue ${guest.result==='exposed'?'is-warning':''}`} role="status">“{guest.message}”</p>
      {resolved?<div className="counter-outcome"><strong>{guest.result==='bought'?`已收卡 · 支付 ${money(-(guest.amount??0))}`:guest.result==='sold'?`已售出 · 入账 ${money(guest.amount??0)}`:guest.result==='consigned'?'寄售已上架':guest.result==='exposed'?'假卡被识破 · 信誉下降':'本次未成交'}</strong><button className="button primary" disabled={blocked||!state.reception?.queue.length} onClick={()=>act({type:'NEXT_CUSTOMER',id:newId()},'下一位顾客正在进店。')}>{state.reception?.queue.length?'送客，接待下一位':'今日接待完毕'}<ArrowRight size={15}/></button></div>:<>
        <div className="counter-tools"><button className="button secondary" disabled={!ready||!card} onClick={()=>card&&detail(card)}><ScanSearch size={14}/>查看 3D 与放大镜</button><button className="button secondary" disabled={!ready||!canInspect||owner.stamina<8} onClick={()=>card&&act({type:'APPRAISE_CARD',uid:card.uid,id:newId()},'已按当前鉴赏等级验卡，请查看结论。')}>鉴赏验卡 · −8 体力</button><button className="button secondary" disabled={!ready||guest.finalOffer||guest.chatted} onClick={()=>act({type:'CHAT_CUSTOMER',id:newId()},'交谈拉近了关系，可以继续谈价。')}><MessageCircle size={14}/>{guest.chatted?'已拉近关系':'聊聊收藏'}</button></div>
        {consign?<p className="counter-explanation">寄售 3 天，不垫款。可谈寄售基准价，赚取基准价 {commissionPercent}% 佣金与转售差价。先鉴定真伪；售假被识破同样影响店铺信誉。</p>:null}
        <div className="counter-price-row"><div><small>{buying?'顾客当前出价':consign?'客户寄售基准':'卖家当前要价'}</small><strong>{money(asked)}</strong></div><label>{consign?'我的寄售基准报价':`我的${buying?'售价':'收购报价'}`}<div><span>¥</span><input aria-label="柜台报价" type="number" min={contractFloor} max={1_000_000} value={bid} onChange={e=>setBid(Number(e.target.value))} disabled={!ready} readOnly={!!guest.finalOffer}/></div></label><button className="button secondary" disabled={!ready||guest.finalOffer||!canBid||owner.stamina<6} onClick={()=>act({type:'COUNTER_OFFER',price:bid,id:newId()},'已递交报价，请查看顾客回应。')}>提出报价 · −6 体力</button></div>
        {buying&&listing?<CounterQuoteTools value={bid} change={setBid} recommendation={recommendedSaleQuote(listing,state)} disabled={!ready||!!guest.finalOffer}/>:null}
        {buying&&listing?.consignment?<ConsignmentTerms listing={listing} price={bid}/>:null}
        {buying&&card?<p className="counter-risk"><ShieldAlert size={13}/>真伪未经证实也可能被识破；冒充真卡被识破时不成交，信誉 −18。</p>:null}
        <div className="counter-bottom-actions"><button className="button primary" disabled={!ready||(buying&&(asked<contractFloor||guest.wallet!==undefined&&asked>guest.wallet))||(!buying&&!consign&&state.cash<asked)} onClick={()=>act({type:'COUNTER_ACCEPT',id:newId()},'请查看本次交易结果。')}>{consign?'接受寄售':`接受${buying?'出价':'要价'} ${money(asked)}`}</button><button className="text-button" disabled={!ready} onClick={()=>act({type:'DISMISS_CUSTOMER',id:newId()},'本次交易结束。')}><X size={14}/>婉拒并送客</button>{owner.stamina<8?<span className="counter-exhausted">体力不足仍可直接成交。</span>:null}</div>
      </>}
    </div>
  </div>
}
