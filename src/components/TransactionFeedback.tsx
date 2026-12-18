import { useEffect, useRef } from 'react'
import { Modal } from './Modal'
import { Coins, X } from './PixelIcons'
import { displayName } from '../lib/locale'
import { chineseCardName } from '../lib/card-names'
import type { TransactionReceipt } from '../game/transaction-feedback'
import '../styles/components/transaction-feedback.css'

const money=(n:number)=>'¥'+n.toLocaleString('zh-CN',{maximumFractionDigits:2})

export function TransactionFeedback({receipt,close}:{receipt:TransactionReceipt;close:()=>void}) {
  const dismiss = useRef(close)
  useEffect(()=>{dismiss.current=close},[close])
  useEffect(()=>{
    if(receipt.bulk)return
    const timer=window.setTimeout(()=>dismiss.current(),3600)
    return ()=>window.clearTimeout(timer)
  },[receipt.id,receipt.bulk])
  const {card,price,cost,gain}=receipt
  const name=(card&&chineseCardName(card)) || displayName(receipt.name,card?.language)
  const amount=gain??price
  if(receipt.bulk)return <Modal title={receipt.name} onClose={close}>
    <div className="bulk-sale">
      <output><span>成交 <b>{money(price)}</b></span><span>成本 <b>{cost===undefined?'未记录':money(cost)}</b></span></output>
      <strong>{amount<0?'亏损':'利润'}　{gain===undefined?'未知':money(Math.abs(gain))}</strong>
      <button className="button primary" onClick={close}>完成</button>
    </div>
  </Modal>
  return <aside className={`trade-profit-toast${amount<0?' is-loss':''}`} role="status" data-basket-sale={true} data-receipt-id={receipt.id}>
    <Coins size={24}/><div><span>{receipt.automatic?'收银员 · ':''}{name}</span>
      <strong>{gain===undefined?'成交':amount<0?'亏损':'利润'} {amount<0?'−':gain!==undefined&&amount>0?'+':''}{money(Math.abs(amount))}</strong>
      <p>{receipt.kind==='consignment'?`差价 ${money(receipt.spread??0)} · 佣金 ${money(receipt.commission??0)}`:`成交 ${money(price)} · 成本 ${cost===undefined?'未记录':money(cost)}`}</p></div>
    <button type="button" aria-label="关闭成交通知" onClick={close}><X size={16}/></button><i className="trade-profit-timer"/>
  </aside>
}
