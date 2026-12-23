import { useEffect, useRef, type ReactNode } from 'react'
import { Check, Coins, ShieldAlert, X } from './PixelIcons'
import { displayName } from '../lib/locale'
import { chineseCardName } from '../lib/card-names'
import type { TransactionReceipt } from '../game/transaction-feedback'
import '../styles/components/transaction-feedback.css'

const money=(n:number)=>'¥'+n.toLocaleString('zh-CN',{maximumFractionDigits:2})

function NoticeCard({children,className='',close}:{children:ReactNode;className?:string;close:()=>void}) {
  return <aside className={`game-notice ${className}`} role="status">
    {children}
    <button type="button" aria-label="关闭通知" onClick={close}><X size={16}/></button>
    <i className="game-notice-timer" aria-hidden="true"/>
  </aside>
}

export function AppNotice({message,close}:{message:string;close:()=>void}) {
  return <NoticeCard className="app-notice" close={close}>
    <Check size={22}/>
    <div className="game-notice-copy"><span>店铺通知</span><strong>{message}</strong></div>
  </NoticeCard>
}

export function TransactionFeedback({receipt,close}:{receipt:TransactionReceipt;close:()=>void}) {
  const dismiss = useRef(close)
  useEffect(()=>{dismiss.current=close},[close])
  useEffect(()=>{
    const timer=window.setTimeout(()=>dismiss.current(),3600)
    return ()=>window.clearTimeout(timer)
  },[receipt.id])
  const {card,price,cost,gain,reputationChange,detail}=receipt
  const name=(card&&chineseCardName(card)) || displayName(receipt.name,card?.language)
  const amount=gain??price
  const headline=reputationChange===undefined
    ? `${gain===undefined?'成交':amount<0?'亏损':'利润'} ${amount<0?'−':gain!==undefined&&amount>0?'+':''}${money(Math.abs(amount))}`
    : `声望 ${reputationChange<0?'−':'+'}${Math.abs(reputationChange)}`
  const note=reputationChange===undefined
    ? receipt.kind==='consignment'?`差价 ${money(receipt.spread??0)} · 佣金 ${money(receipt.commission??0)}`:`成交 ${money(price)} · 成本 ${cost===undefined?'未记录':money(cost)}`
    : detail??'店铺声望发生变化。'
  return <NoticeCard className={`trade-profit-toast${amount<0||(reputationChange??0)<0?' is-loss':''}${reputationChange===undefined?'':' is-reputation'}`} close={close}>
    {reputationChange===undefined?<Coins size={24}/>:<ShieldAlert size={24}/>}<div><span>{name}</span>
      <strong>{headline}</strong><p>{note}</p></div>
  </NoticeCard>
}
