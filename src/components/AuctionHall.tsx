import { useEffect, useRef, type ReactNode } from 'react'
import { Gavel, MessageCircle } from './PixelIcons'
import { TrainerSpriteImage } from './TrainerSpriteImage'
import { auctioneer } from '../game/story/auctions'
import '../styles/components/auction-hall.css'

export function AuctionBackdrop() {
  return <img src="/images/shop-rooms/cartoon/auction-hall.webp" width="100%" height="100%" draggable={false} alt=""/>
}

export function Portrait({ name }: { name: string }) {
  const host = name === auctioneer
  return <span className={`bid-portrait${host ? ' is-host' : ''}`}>
    <TrainerSpriteImage framing="avatar" visitorId={host ? 'warehouse-auctioneer' : `auction-rival-${name}`} />
  </span>
}

export function AuctionChat({ children, revision, quiet=false }: {children:ReactNode;revision:unknown;quiet?:boolean}) {
  const feed=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const el=feed.current
    if(el)el.scrollTop=el.scrollHeight
  },[revision])
  return <div ref={feed} className="bid-chat" role="log" aria-label="现场叫价记录" aria-live={quiet?'off':'polite'}>{children}</div>
}

type HallProps = {
  title:string; index:number; label:string; value:string; stamp?:string
  phase:'preview'|'bidding'|'settled'|'registering'; sale?:{phase:string;step:number}
  caption:ReactNode; seats:ReactNode; status:ReactNode; controls:ReactNode; chat:ReactNode; children:ReactNode
}
export function AuctionHall({title,index,label,value,stamp,phase,sale,caption,seats,status,controls,chat,children}:HallProps) {
  return <section className={`auction-hall live-auction ${sale?'weekly-hall':'warehouse-stage'}`}
    data-auction-phase={phase} data-weekly-phase={sale?.phase} data-weekly-step={sale?.step}
    data-bid-motion="idle" aria-label={title} data-lot={index+1}>
    <div className="lot-screen">
      <div className="lot-theatre">
        <AuctionBackdrop/>
        <div className="lot-price" aria-live="polite">
          <span>{label}</span><strong key={value}>{value}</strong>
        </div>
        <div className="lot-display" aria-label="本场拍品">{children}</div>
        {stamp&&<div className="lot-hammer"><Gavel size={23}/>{stamp}</div>}
      </div>
      <div className="lot-caption">{caption}</div>
    </div>
    <aside className="bid-room" aria-label="竞价区">
      <header><MessageCircle size={19}/>现场竞价<small>{status}</small></header>
      <div className="bid-guests" aria-label="现场竞拍者">{seats}</div>
      {chat}
      {controls}
    </aside>
  </section>
}
