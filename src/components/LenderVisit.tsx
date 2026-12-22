import { money } from '../game/catalog'
import { emergencyOwed, EMERGENCY_RATE, isBankrupt, LENDER_NAME } from '../game/emergency-loan'
import { shopTier } from '../game/shop-tiers'
import type { GameState } from '../game/types'
import { ArrowRight, Store } from './PixelIcons'
import { TrainerSpriteImage } from './TrainerSpriteImage'
import '../styles/components/lender-visit.css'

interface LenderVisitProps {
  state: GameState
  onContinue: () => void
  exit: () => void
}

export function LenderVisit({state,onContinue,exit}:LenderVisitProps) {
  const bankrupt=isBankrupt(state)
  const loan=state.emergencyLoans?.at(bankrupt?0:-1)
  if(!loan)return null
  const owed=emergencyOwed(loan.principal)
  const shop=shopTier(state)
  return <main className="lender-visit pixel-world cartoon-ui" data-bankrupt={bankrupt} aria-labelledby="lender-title">
    <img className="lender-shop" src={`/images/shop-rooms/cartoon/counter-${shop.tier}.webp`} alt=""/>
    <div className="lender-scene">
      <figure className="lender-host">
        <TrainerSpriteImage visitorId="emergency-lender" spriteId="guest-009"/>
        <figcaption>
          <strong>{LENDER_NAME}</strong>
          <p>{bankrupt?'“店长，今天到期的这笔钱，你没能还上。把店门锁好吧。”':'“店长，账上差的那笔钱，我已经替你垫上了。还款日可别忘了。”'}</p>
        </figcaption>
      </figure>
      <section className="lender-note">
        <header><Store size={19}/>{shop.name}<span>第 {state.day} 天</span></header>
        <h1 id="lender-title">{bankrupt?'经营破产':'应急借款已到账'}</h1>
        <p>{bankrupt
          ?'打烊前的现金不足以偿还到期借款。你取下门口的营业牌，合上了最后一本账册。'
          :`本次自动借入 ${money(loan.principal)}，刚好补足现金缺口。第 ${loan.due} 天营业结束时，顾先生会上门收取本息。`}</p>
        <dl className="lender-amounts">
          <div><dt>借款本金</dt><dd>{money(loan.principal)}</dd></div>
          <div><dt>利息（{EMERGENCY_RATE}%）</dt><dd>{money(owed-loan.principal)}</dd></div>
          <div><dt>第 {loan.due} 天应还</dt><dd>{money(owed)}</dd></div>
          {bankrupt&&<>
            <div><dt>可用现金</dt><dd>{money(state.cash)}</dd></div>
            <div><dt>还款缺口</dt><dd>{money(owed-state.cash)}</dd></div>
          </>}
        </dl>
        {bankrupt?<div className="lender-summary">
          <span>累计营业额 <b>{money(state.revenue)}</b></span>
          <span>累计开包 <b>{state.packsOpened.toLocaleString('zh-CN')} 包</b></span>
        </div>:<p className="lender-warning">请提前留足现金。到期还不清，小店将破产，经营结束。</p>}
        <button autoFocus onClick={bankrupt?exit:onContinue}>{bankrupt?'返回标题页':'我知道了'}<ArrowRight size={18}/></button>
      </section>
    </div>
  </main>
}
