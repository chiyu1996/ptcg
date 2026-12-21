import { useEffect, useRef } from 'react'
import { ConditionCard } from './ConditionCard'
import { ProductArt } from './ProductArt'
import { displayName } from '../lib/locale'
import type { Card, CounterCustomer, GameState, OwnedCard } from '../game/types'

const STATUS = { pending: '待结算', sold: '已售出', bought: '已收购', consigned: '已寄售', declined: '已跳过', exposed: '已取消', reported: '警方收走', empty: '已失效' } as const

export function SettlementTray({state, guest, card, blocked, detail,trade}: {
  state: GameState; guest: CounterCustomer; card?: OwnedCard; blocked: boolean; detail: (card: Card | OwnedCard) => void;trade:(index:number)=>void
}) {
  const current = guest.itemIndex ?? 0, scroll = useRef<HTMLDivElement>(null)
  const entries = guest.items?.length ? guest.items : [{ id: guest.id, listingId: guest.listingId, offerId: guest.offerId, card, status: 'pending' as const }]
  useEffect(() => { scroll.current?.querySelector('[aria-current=step]')?.scrollIntoView({block:'nearest',inline:'nearest'}) }, [guest.id,current])
  return <div className="settlement-cards">
    <header><strong>结算区</strong><span>{Math.min(current+1,entries.length)} / {entries.length}</span></header>
    <div className="settlement-card-row" ref={scroll} role="group" aria-label="顾客本次交易的全部卡牌">
      {entries.map((item,index)=>{
        const listing=state.listings.find(l=>l.id===item.listingId), offer=state.business?.offers.find(o=>o.id===item.offerId)
        const shown=listing?.card??offer?.card??item.card, active=index===current
        const name=shown?displayName(shown.name,shown.language):displayName(listing?.name??'卡包'),next=guest.stage==='resolved'&&index===entries.findIndex(i=>i.status==='pending'),tradable=(active&&guest.stage!=='resolved')||next
        return <button key={item.id} className={`settlement-card${active?' is-current':''}`} data-status={item.status} aria-current={active?'step':undefined}
          aria-label={tradable?`与顾客交易第 ${index+1} 张：${name}`:`第 ${index+1} 张 ${name}，${STATUS[item.status]}`}
          title={`${name} · ${tradable?'谈价':STATUS[item.status]}`} disabled={blocked||(!tradable&&!shown)||(item.status==='pending'&&!tradable)} onClick={()=>tradable?trade(index):shown&&detail(shown)}>
          <span className="settlement-card-art">{shown?<ConditionCard card={shown}/>:<ProductArt kind="pack" productId={listing?.productId} image={listing?.image}/>}</span>
          {shown && (shown.fakeSlab??shown).grade != null && <span className="settlement-grade">{shown.fakeSlab?.agency??shown.gradingAgency} {shown.fakeSlab?.grade??shown.grade}</span>}
          <small>{tradable?'谈价':item.status==='pending'?index+1:STATUS[item.status]}</small>
        </button>
      })}
    </div>
  </div>
}
