import { useRef, useState } from 'react'
import { CardPicker } from '../components/CardAlbum'
import { BookOpen } from '../components/PixelIcons'
import { TrainerSpriteImage } from '../components/TrainerSpriteImage'
import { money } from '../game/catalog'
import { collectorInspectionNeeded, collectorOffer, collectorOffers, collectorProfile, collectorRequest, pickupQuote } from '../game/collectors'
import type { CollectorOffer, OwnedCard } from '../game/types'
import { useOnRoomLeave } from '../hooks/useWindow'
import { newId } from '../lib/crypto-random'
import type { ViewProps } from '../ui-types'
import { FeatureGuide } from '../components/FeatureGuide'
import '../styles/pages/collectors.css'

function Author({collector}:{collector:number}) {
  const profile=collectorProfile(collector)
  return <div className="request-author">
    <TrainerSpriteImage visitorId={'collector-'+collector} spriteId={profile.spriteId} framing="avatar"/>
    <div><strong>{profile.name}</strong><small>{profile.role}</small></div>
  </div>
}

export default function Collectors({state,act,detail}:Pick<ViewProps,'state'|'act'|'detail'>) {
  const [activeId,setActiveId]=useState<string>()
  const pickupGuide=useRef<HTMLButtonElement>(null)
  useOnRoomLeave(()=>setActiveId(undefined))
  const {day}=state,collectorDebt=state.collectorBoard?.debt??0
  const closed=state.businessClosedDay===day
  const daily=collectorOffers(state,'daily'),weekly=collectorOffers(state,'weekly')
  const active=activeId?collectorOffer(state,activeId):undefined
  const activeCards=active?state.cards.filter(card=>pickupQuote(state,card,active.id)):[]
  const firstAvailable=[...daily,...weekly].find(order=>order.claimedDay===undefined)

  function submit(card:OwnedCard) {
    if(!active)return
    const quote=pickupQuote(state,card,active.id)
    if(quote&&act({type:'BOOK_PICKUP',offerId:active.id,uid:card.uid,price:quote.price,id:newId()},
      '已寄出，'+collectorProfile(active.collector).name+'的委托款 '+money(quote.price)+' 已现金结算。'))setActiveId(undefined)
  }

  function offerCard(order:CollectorOffer) {
    const request=collectorRequest(order),profile=collectorProfile(order.collector)
    const claimed=order.claimedDay!==undefined
    const available=claimed?0:state.cards.filter(card=>pickupQuote(state,card,order.id)).length
    const needInspection=claimed?0:state.cards.filter(card=>collectorInspectionNeeded(card,request)).length
    const deadline=order.kind==='daily'
      ? `截止：第 ${order.deadline} 天打烊前`
      : `截止：第 ${order.deadline} 天打烊前 · 还剩 ${Math.max(1,order.deadline-day+1)} 天`
    return <article className={'request-post'+(claimed?' is-claimed':'')} key={order.id} data-offer-id={order.id} data-collector-kind={order.kind} aria-label={profile.name+'的收卡委托'}>
      <Author collector={order.collector}/>
      <div className="request-copy">
        <h4>{order.kind==='daily'?'今日急单':'本周委托'} · 求购 {request.target}</h4>
        <p>{request.greeting}</p>
        <b>单张卡价 +{order.premiumPercent}%</b> · 真卡
        <small className="request-deadline">{deadline}</small>
        {claimed&&<small>已完成 · 现金已结算</small>}
      </div>
      <div className="request-action">
        <small>{claimed?'已寄出并结算':available?'收藏册有 '+available+' 张符合条件':needInspection?'有 '+needInspection+' 张需先检查品相':'收藏册暂无符合条件的卡'}</small>
        {!claimed&&<button ref={firstAvailable?.id===order.id?pickupGuide:undefined} className="button primary" disabled={closed||!available} onClick={()=>setActiveId(order.id)}>
          <BookOpen size={16}/>从收藏册选卡
        </button>}
      </div>
    </article>
  }

  return <section className="page-enter collector-board">
    <header>
      <img src="/images/shop-tools/collectors.svg" alt=""/>
      <h3>网上求购</h3>
      <span>{collectorDebt>0?'委托欠款 '+money(collectorDebt)+' · 入账优先补扣':closed?'今日已结束':'临时急单当天截止 · 周委托持续一周'}</span>
    </header>

    <section className="collector-offers collector-offers-daily" aria-label="今日临时委托">
      {daily.length?daily.map(offerCard):<article className="request-empty"><div><strong>今日没有临时委托</strong><small>收藏家今天没有发布急单，明早开门后再来看看。</small></div></article>}
    </section>
    <section className="collector-offers collector-offers-weekly" aria-label="本周委托">
      {weekly.map(offerCard)}
    </section>

    <footer>
      <span>每位收藏家只收 1 张卡，报价已包含委托溢价。提交后立即结算，收藏家次日复核；漏检瑕疵会追回差价并扣声望。</span>
      <b>现金直接到账</b>
    </footer>
    {active&&<CardPicker key={active.id} state={state} source={activeCards} detail={detail}
      title={collectorProfile(active.collector).name+'求购 · '+collectorRequest(active).target}
      initialFilters={{authenticity:'genuine'}} presetFilterLabel={'委托：'+collectorRequest(active).target+' · 真卡 · 已检品相'}
      summary={'单张卡价 +'+active.premiumPercent+'% · 截止第 '+active.deadline+' 天打烊前 · 次日复检，漏检追责'}
      actionLabel="提交" onPick={submit} onDone={()=>setActiveId(undefined)}
      emptyMessage={'暂无符合「'+collectorRequest(active).target+'」的已检真卡'}
      price={card=>{
        const quote=pickupQuote(state,card,active.id)
        return quote&&<strong title={'行情参考 '+money(quote.basePrice)+' · 委托溢价 +'+quote.premiumPercent+'%'}>{money(quote.price)}</strong>
      }}/>}
    <FeatureGuide key="collectors" state={state} guide="collectors" targetRef={pickupGuide} act={act} when={!!firstAvailable&&!closed}/>
  </section>
}
