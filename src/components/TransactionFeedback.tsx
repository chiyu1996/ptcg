import { useEffect, useRef } from 'react'
import { Coins, X } from './PixelIcons'
import { displayName } from '../lib/locale'
import { chineseCardName } from '../lib/card-names'
import type { TransactionReceipt } from '../game/transaction-feedback'
import '../styles/components/transaction-feedback.css'

const money=(n:number)=>'¥'+n.toLocaleString('zh-CN',{maximumFractionDigits:2})

export function TransactionFeedback({receipt,close}:{receipt:TransactionReceipt;close:()=>void}) {
  const notice=useRef<HTMLElement>(null)
  const dismiss = useRef(close)
  useEffect(()=>{dismiss.current=close},[close])
  useEffect(()=>{
    if(receipt.bulk)notice.current?.showPopover()
    const timer=window.setTimeout(()=>dismiss.current(),3600)
    return ()=>window.clearTimeout(timer)
  },[receipt.id,receipt.bulk])
  const {card,price,cost,gain}=receipt
  const name=(card&&chineseCardName(card)) || displayName(receipt.name,card?.language)
  const amount=gain??price
  return <aside ref={notice} popover={receipt.bulk?'manual':undefined} data-bulk={!!receipt.bulk} className={`trade-profit-toast${amount<0?' is-loss':''}`} role="status" data-basket-sale={true} data-receipt-id={receipt.id}>
    <Coins size={24}/><div><span>{name}</span>
      <strong>{gain===undefined?'成交':amount<0?'亏损':'利润'} {amount<0?'−':gain!==undefined&&amount>0?'+':''}{money(Math.abs(amount))}</strong>
      <p>{receipt.kind==='consignment'?`差价 ${money(receipt.spread??0)} · 佣金 ${money(receipt.commission??0)}`:`成交 ${money(price)} · 成本 ${cost===undefined?'未记录':money(cost)}`}</p></div>
    <button type="button" aria-label="关闭成交通知" onClick={close}><X size={16}/></button><i className="trade-profit-timer"/>
  </aside>
}
