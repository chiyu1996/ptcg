import { Fragment, useEffect, useRef, useState } from 'react'
import { BadgeCheck, Gavel, MessageCircle, ScanSearch } from './PixelIcons'
import { AuctionBackdrop, AuctionHall, AuctionChat, Portrait } from './AuctionHall'
import { MarketPrize } from './MarketPrize'
import { ConditionCard } from './ConditionCard'
import { Modal } from './Modal'
import { useWindowActive } from '../hooks/useWindow'
import { money } from '../game/catalog'
import { auctioneer, warehouseChat, warehouseSpeech, warehouseWin } from '../game/story/auctions'
import { warehouseEvents } from '../game/story/auction-events'
import { marketValue } from '../game/business'
import { auctionStarted } from '../game/auction-session'
import { useAuctionClock } from '../hooks/useAuctionClock'
import { displayName } from '../lib/locale'
import { newId } from '../lib/crypto-random'
import type { AuctionSession, BlindAuction } from '../game/types'
import type { AfterHoursMarketProps } from './AfterHoursMarket'

// Saves keep the last twelve narrative lines. Only turn known entries into
// price bubbles, leaving older or unfamiliar messages intact.
function BidChat({ board, day }: { board: BlindAuction; day: number }) {
  const session = board.session
  return <AuctionChat revision={session?.history??board.log}>
    {session ? <LiveMessages board={board} session={session}/> : warehouseChat(board, day).map(({line, name, number, mine, amount, text}, index) => {
      const parts = amount ? text.split(amount) : [text]
      return <div key={number ? line : index} className={`bid-line${mine ? ' is-mine' : ''}`}>
        {mine ? <span className="bid-paddle">08</span> : <Portrait name={name} />}
        <div><small>{name} {number}</small>
          <div className="bid-bubble">{parts.map((part, i) => i ? <Fragment key={i}><b>{amount}</b>{part}</Fragment> : part)}</div>
        </div>
      </div>
    })}
    {!session && board.status === 'won' && <div className="bid-line"><Portrait name={auctioneer} />
      <div><small>{auctioneer}</small><div className="bid-bubble">{warehouseWin(board.currentBid)}</div></div>
    </div>}
  </AuctionChat>
}

type HallProps = AfterHoursMarketProps & {blocked:boolean}

function StartPaddle({board,act,blocked}:Pick<HallProps,'act'|'blocked'>&{board:BlindAuction}) {
  return <div className="bid-compose auction-preview">
    <div><span>共 <b>{board.cards.length}</b> 张真卡</span><span>每口加价 <b>{money(board.increment)}</b></span></div>
    <button type="button" className="auction-start" disabled={blocked}
      onClick={()=>act({type:'AUCTION_START',auctionId:board.id,id:newId()},'')}>
      <Gavel size={18}/>开始拍卖
    </button>
  </div>
}

export function WarehouseAuction(props: HallProps) {
  const {state} = props
  const board = state.business?.day === state.day ? state.business.auction : undefined
  if (board?.session) return <LiveAuction {...props} board={board} session={board.session}/>
  return <LegacyAuction {...props}/>
}

function LegacyAuction({state,act,detail,blocked}: HallProps) {
  const auction = state.business?.day === state.day ? state.business.auction : undefined
  const [inspect, setInspect] = useState(false)
  const [pending, setPending] = useState<BlindAuction>()
  const visible = useWindowActive()
  const lock = useRef(false)

  // Show only the player's offer until the counterbid or hammer is revealed.
  useEffect(() => {
    if (!pending || !visible || blocked) return
    const timer = window.setTimeout(() => {
      setPending(undefined)
      lock.current = false
    }, 800)
    return () => window.clearTimeout(timer)
  }, [pending,visible,blocked])

  if (!auction) return <div className="night-preparing"><Gavel size={38}/><h2>拍品准备中</h2></div>
  const board = pending ?? auction
  const { currentBid, cards, status, leader, round, increment } = board
  const active = status === 'active'
  const preview = !auctionStarted(board)
  const nextBid = currentBid + increment
  const estimate = cards.reduce((sum, card) => sum + marketValue(card, state), 0)
  const bid = () => {
    if (blocked || lock.current || state.cash < nextBid || !active) return
    lock.current = true
    const accepted = act({type:'AUCTION_BID', auctionId:auction.id, round, id:newId()}, '')
    if (accepted === false || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      lock.current = false
      return
    }
    setPending({...auction, round:round+1, leader:'player', currentBid:nextBid,
      log:[...auction.log, warehouseEvents.bid(nextBid)].slice(-12)})
  }
  const priceLabel = status === 'won' ? '落槌成交' : status === 'lost' ? '已退拍'
    : !round ? '起拍价' : leader === 'player' ? '你暂时领先' : `${leader} 领先`

  return <>
    <section className="warehouse-stage auction-hall" data-auction-phase={preview?'preview':active?'bidding':'settled'} data-bid-motion={pending ? 'player' : 'idle'} aria-label="星光拍卖会">
      <div className="lot-screen">
        <div className="lot-theatre">
          <AuctionBackdrop/>
          <div className="lot-price" aria-live="polite">
            <span>{priceLabel}</span>
            <strong key={currentBid}>{money(currentBid)}</strong>
          </div>
          <div className="lot-display" aria-label="本场拍品">
            {cards.map((card,index) => <button key={card.uid} onClick={() => detail(card)}
              aria-label={`查看拍品 ${index+1} 的品相，参考价 ${money(marketValue(card,state))}`}>
              <ConditionCard card={card} eager />
              <span>{money(marketValue(card,state))}</span>
            </button>)}
          </div>
        </div>
        <div className="lot-caption">
          <div><span><BadgeCheck size={16}/>真品 · {cards.length} 张整拍</span><span>整批估值 <b>{money(estimate)}</b></span></div>
          <button onClick={() => setInspect(true)}><ScanSearch size={16} />查看拍品</button>
        </div>
      </div>
      <aside className="bid-room" aria-label="竞价区">
        <header><MessageCircle size={19}/>现场竞价<small>{active ? round ? `第 ${round} 轮` : '等待首拍' : '已结束'}</small></header>
        <div className="bid-guests" aria-label="现场竞拍者">
          {board.bidders.map((b,i) => <span key={b.name} className={b.name === leader ? 'is-leading' : ''} title={b.tell}>
            <Portrait name={b.name} /><span>0{i+1} {b.name}</span>
          </span>)}
        </div>
        <BidChat board={board} day={state.day}/>
        {preview ? <StartPaddle board={board} act={act} blocked={blocked}/> : active ? <div className="bid-compose">
          <div><span>我的号牌 <b>08</b></span><span>每口加价 <b>{money(increment)}</b></span></div>
          <button className="bid-leave" disabled={blocked || !!pending} aria-label="放下号牌 · 退拍"
            onClick={() => act({type:'AUCTION_FOLD', auctionId:auction.id, round, id:newId()}, warehouseSpeech.folded)}>退拍</button>
          <button className="auction-bid-button" disabled={blocked || !!pending || state.cash < nextBid} onClick={bid}>
            <Gavel size={19}/>{pending ? '等待跟价…' : state.cash < nextBid ? '资金不足' : '举牌出价'}
            {!pending && <strong>{money(nextBid)}</strong>}
          </button>
        </div> : <div className="bid-result" role="status">
          <Gavel size={24}/><div><b>{status === 'won' ? '落槌成交' : '已退拍'}</b>
            <span>{status === 'won' ? `已支付 ${money(currentBid)} · ${cards.length} 张卡已收入收藏册` : '本场支出 ¥0'}</span>
          </div>
        </div>}
      </aside>
    </section>
    {inspect && <Modal title={`本场拍品 · ${cards.length} 张真卡`} wide onClose={() => setInspect(false)}>
      <p className="night-modal-note">整批估值 {money(estimate)} · 可用现金 {money(state.cash)}{active && !pending ? ` · 下次举牌 ${money(nextBid)}` : ''}</p>
      <div className="night-prize-gallery auction-gallery">{cards.map(card =>
        <MarketPrize key={card.uid} card={card} detail={detail} value={marketValue(card,state)}/>)}</div>
      <details className="night-auction-record"><summary>现场叫价记录</summary>{board.log.map((line,i) => <p key={i}>{line}</p>)}</details>
    </Modal>}
  </>
}

type LiveProps = { board: BlindAuction; session: AuctionSession }
const buyer = (name:string) => name === 'player' ? '你' : name

function LiveMessages({board,session}: LiveProps) {
  const {index, lots, history} = session
  if(!auctionStarted(board))return <div className="bid-line"><Portrait name={auctioneer}/>
    <div><small>{auctioneer}</small><div className="bid-bubble">
      可以先查看公开拍品。点击「开始拍卖」后才会倒计时，压轴拍品最后揭晓。
    </div></div>
  </div>
  return <>
    <div className="bid-line"><Portrait name={auctioneer}/>
      <div><small>{auctioneer}</small><div className="bid-bubble">
        {index === lots.length-1 ? '压轴揭幕' : `第 ${index+1} 件`} · {displayName(board.cards[index].name)}，起拍 <b>{money(lots[index].opening)}</b>
      </div></div>
    </div>
    {history.map(({kind, name, price, call}, i) => {
      const key = session.step - history.length + i
      if (kind !== 'bid') return <div className={`bid-notice is-${kind}`} key={key}>
        {kind === 'fold' ? '你已放弃本件竞拍' : kind === 'unsold' ? '无人出价，本件流拍' :
          kind === 'sold' ? `落槌！${buyer(name)}以 ${money(price)} 拍得` :
          `拍卖师 · ${name === auctioneer ? '无人出价' : money(price)}，第${['','一','二','三'][call!]}次！`}
      </div>
      const mine = name === 'player'
      const number = mine ? '08' : '0' + (board.bidders.findIndex(b=>b.name===name)+1)
      return <div key={key} className={`bid-line${mine ? ' is-mine' : ''}`}>
        {mine ? <span className="bid-paddle">08</span> : <Portrait name={name}/>}
        <div><small>{buyer(name)} {number} 号</small><div className="bid-bubble">出价 <b>{money(price)}</b></div></div>
      </div>
    })}
  </>
}

function LiveAuction(props: LiveProps & HallProps) {
  const {state,board,session,act,blocked,detail} = props
  const {lots,index,remaining,folded,step,calls} = session
  const {cards,leader,currentBid,increment,round,id} = board
  const lot = lots[index], card = cards[index]
  const active = lot.status === 'active', leading = leader === 'player'
  const next = currentBid + increment, finished = board.status !== 'active'
  const seconds = useAuctionClock(props)
  const preview = !auctionStarted(board)
  const priceLabel = !active ? lot.winner ? `${buyer(lot.winner)} 拍得` : '本件流拍'
    : !round ? '起拍价' : `${buyer(leader)} 领先`
  const won = lots.filter(l=>l.winner==='player')
  const paddle = (type:'AUCTION_BID'|'AUCTION_FOLD') =>
    act({type,auctionId:id,round,step,id:newId()},'')
  return <AuctionHall title="星光拍卖会" index={index} label={priceLabel}
    value={lot.status === 'unsold' ? '—' : money(currentBid)} phase={preview?'preview':active?'bidding':'settled'}
    stamp={active ? undefined : lot.winner ? '落槌成交' : '流拍'}
    status={preview ? '拍品预览' : active ? folded ? '本件快进中' : `${calls ? ['','第一次','第二次'][calls] : '落槌倒计时'} · ${seconds} 秒` : finished ? '本场结束' : '下一件即将登场'}
    caption={<>
        <div><span><BadgeCheck size={16}/>{index+1} / {cards.length} · {displayName(card.name)}</span>
          <span>估值 <b>{money(lot.estimate)}</b></span></div>
        <button onClick={()=>detail(card)}><ScanSearch size={16}/>查看拍品</button>
    </>}
    seats={board.bidders.map((b,i) => <span key={b.name} className={b.name === leader ? 'is-leading' : ''} title={`${b.tell} · 剩余预算 ${money(remaining[i])}`}>
          <Portrait name={b.name}/><span>{b.name}<small>余 {money(remaining[i])}</small></span>
        </span>)}
    chat={<BidChat board={board} day={state.day}/>}
    controls={preview ? <StartPaddle board={board} act={act} blocked={blocked}/> : active ? <div className="bid-compose">
        <div><span>我的号牌 <b>08</b></span><span>每口加价 <b>{money(increment)}</b></span></div>
        <button className="bid-leave" disabled={blocked || leading || folded} title="放弃本件并快进到下一件"
          onClick={()=>paddle('AUCTION_FOLD')}>放弃本件</button>
        <button className="auction-bid-button" disabled={blocked || leading || folded || state.cash < next || next > 1_000_000}
          onClick={()=>paddle('AUCTION_BID')}>
          <Gavel size={18}/>{folded ? '已放弃本件' : leading ? '你暂时领先' : next > 1_000_000 ? '已达上限' :
            state.cash < next ? '资金不足' : <>举牌出价 <strong>{money(next)}</strong></>}
        </button>
      </div> : <div className="bid-result" role="status">
        <Gavel size={22}/><div><b>{lot.winner ? `${buyer(lot.winner)} 拍得 · ${money(currentBid)}` : '本件流拍'}</b>
          <span>{finished ? `本场拍得 ${won.length} 件 · 共支付 ${money(won.reduce((sum,l)=>sum+l.price!,0))}` : '即将自动进入下一件'}</span>
        </div>
        {!finished && <button onClick={()=>act({type:'AUCTION_NEXT',auctionId:id,step,id:newId()},'')}>下一件</button>}
      </div>}>
          {cards.map((item,i) => {
            const entry = lots[i]
            if (i === cards.length-1 && i > index) return <div key={item.uid} className="lot-mystery">
              <img src="/images/shop-rooms/cartoon/auction-mystery.webp" width="100%" draggable={false} alt="神秘拍品"/><small>压轴</small>
            </div>
            return <button key={item.uid} onClick={()=>detail(item)} aria-current={i===index}
              className={`lot-${entry.status}`} aria-label={`查看第 ${i+1} 件拍品 · ${displayName(item.name)}`}>
              <ConditionCard card={item} eager />
              <span>{entry.status === 'sold' ? '已成交' : entry.status === 'unsold' ? '流拍' : i === index&&!preview ? '竞拍中' : `第 ${i+1} 件`}</span>
            </button>
          })}
  </AuctionHall>
}
