import { useMemo, useRef, useState } from 'react'
import { CardPicker } from '../components/CardAlbum'
import { ConditionCard } from '../components/ConditionCard'
import { BookOpen, Check } from '../components/PixelIcons'
import { TrainerSpriteImage } from '../components/TrainerSpriteImage'
import { money } from '../game/catalog'
import { COLLECTOR_FEE, collectorRequests, matchesCollectorRequest, pickupQuote } from '../game/collectors'
import { CUSTOMERS } from '../game/customers'
import type { OwnedCard } from '../game/types'
import { useOnRoomLeave } from '../hooks/useWindow'
import { newId } from '../lib/crypto-random'
import { displayName } from '../lib/locale'
import type { ViewProps } from '../ui-types'
import { FeatureGuide } from '../components/FeatureGuide'
import '../styles/pages/collectors.css'

const portraits:Record<number,string>={0:'guest-001',1:'guest-002',2:'guest-004'}

function Author({customer}:{customer:number}) {
  const profile=CUSTOMERS[customer]
  return <div className="request-author">
    <TrainerSpriteImage visitorId={'collector-'+customer} spriteId={portraits[customer]} framing="avatar"/>
    <div><strong>{profile.name}</strong><small>{profile.role}</small></div>
  </div>
}

export default function Collectors({state,act,detail}:Pick<ViewProps,'state'|'act'|'detail'>) {
  const [customer,setCustomer]=useState<number>()
  const pickupGuide=useRef<HTMLButtonElement>(null)
  useOnRoomLeave(()=>setCustomer(undefined))
  const {pickup,collectorAccess,day,cash}=state
  const closed=state.businessClosedDay===day
  const posts=useMemo(()=>collectorRequests(state).map(post=>({
    ...post,cards:state.cards.filter(card=>matchesCollectorRequest(card,post)),
  })),[state])
  const active=posts.find(post=>post.customer===customer)
  function submit(card:OwnedCard) {
    if(!active)return
    const quote=pickupQuote(state,card,active.customer)
    if(quote&&act({type:'BOOK_PICKUP',uid:card.uid,customer:quote.customer,price:quote.price,id:newId()},
      '已提交给'+active.name+'，明早开门收款。'))setCustomer(undefined)
  }

  return <section className="page-enter collector-board">
    <header>
      <img src="/images/shop-tools/collectors.svg" alt=""/>
      <h3>网上求购</h3>
      <span>{pickup?'已提交 1 / 1 张':closed?'今日已结束':'每日限交 1 张 · 次日开门收款'}</span>
    </header>
    {pickup?<article className="request-receipt" aria-live="polite">
      <Author customer={pickup.customer}/>
      <strong><Check size={16}/>已提交 · 等待取卡</strong>
      <button className="request-card" onClick={()=>detail(pickup.card)}>
        <ConditionCard card={pickup.card}/>
        <span>{displayName(pickup.card.name,pickup.card.language)}<small>{pickup.card.setId} #{pickup.card.localId}</small></span>
      </button>
      <p>第 {pickup.day} 天开门收款 <b>{money(pickup.price)}</b></p>
      {!closed&&pickup.day===day+1&&<button className="button secondary" onClick={()=>
        act({type:'CANCEL_PICKUP',uid:pickup.card.uid,id:newId()},'已撤回，卡牌已放回收藏册。')}>撤回提交</button>}
    </article>:closed?<p>今日委托已截止，明天开门后再来看新帖。</p>:<>
      {posts.map(post=><article className="request-post" key={post.customer} aria-label={post.name+'的收卡委托'}>
        <Author customer={post.customer}/>
        <div className="request-copy">
          <h4>求购 · {post.target}</h4>
          <p>{CUSTOMERS[post.customer].greeting}</p>
          <b>按卡牌估值与行情报价</b> · 真卡
        </div>
        <div className="request-action">
          <small>{post.cards.length?'收藏册有 '+post.cards.length+' 张符合条件':'收藏册暂无符合条件的卡'}</small>
          {collectorAccess&&<button ref={post===posts[0]?pickupGuide:undefined} className="button primary" onClick={()=>setCustomer(post.customer)}>
            <BookOpen size={16}/>从收藏册选卡
          </button>}
        </div>
      </article>)}
      {collectorAccess?<footer>点卡面上的「提交」锁定收购价。打烊前可以撤回，改交其他卡。</footer>:
        <footer>
          <span>一次付费，永久开通收卡委托。<br/>{cash<COLLECTOR_FEE?'还差 '+money(COLLECTOR_FEE-cash):'开通后余额 '+money(cash-COLLECTOR_FEE)}</span>
          <button className="button primary" disabled={cash<COLLECTOR_FEE} onClick={()=>
            act({type:'UNLOCK_COLLECTORS',id:newId()},'已永久开通收卡委托')}>永久开通 · {money(COLLECTOR_FEE)}</button>
        </footer>}
      {collectorAccess&&active&&<CardPicker key={active.customer} state={state} source={active.cards} detail={detail}
        title={active.name+'求购 · '+active.target} summary="按稀有度、人气、评分与行情计算 · 限交 1 张" actionLabel="提交"
        onPick={submit} onDone={()=>setCustomer(undefined)} emptyMessage={'暂无符合「'+active.target+'」的真卡'}
        price={card=>{
          const quote=pickupQuote(state,card,active.customer)
          return quote&&<strong title="收购价 · 稀有度、人气、评分与当前行情">{money(quote.price)}</strong>
        }}/>}
    </>}
    <FeatureGuide key="collectors" state={state} guide="collectors" targetRef={pickupGuide} act={act} when={collectorAccess&&!pickup&&!closed&&posts.length>0}/>
  </section>
}
