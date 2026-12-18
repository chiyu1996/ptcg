import { useEffect, useRef, useState } from 'react'
import { newId } from '../lib/crypto-random'
import { tradeRevision, cashierPrice, exposedSellerOffer, hasMoreCards, isAppraisalLessonTrade } from '../game/reception'
import { activeStaff, staffOf } from '../game/staff'
import { buyerNeedsStock } from '../game/shopping'
import { planShelfWork } from '../game/merchandising'
import type { GameAction, GameState } from '../game/types'
import { needsDailyBriefing } from '../game/daily-briefing'

export function useReception(state: GameState, act: (action: GameAction, message: string) => boolean, blocked: boolean, tradeVisit?: string) {
  const [running, setRunning] = useState(true)
  const [visible, setVisible] = useState(() => !document.hidden)
  const latestAct = useRef(act)
  useEffect(() => { latestAct.current = act }, [act])
  useEffect(() => {
    const update = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])
  const reception = state.reception, guest = reception?.active
  const atCounter = visible && !blocked && !needsDailyBriefing(state) && state.pendingDayReport===undefined && state.businessClosedDay!==state.day
  const active = running && atCounter
  useEffect(() => {
    if (!active || !reception || (guest && guest.stage !== 'arriving') || (!guest && !reception.queue.length) || guest?.wish || buyerNeedsStock(state,guest)) return
    const timer = setTimeout(() => latestAct.current({ type: guest ? 'SEAT_CUSTOMER' : 'NEXT_CUSTOMER', id: newId() }, ''), guest ? 1500 : 1000)
    return () => clearTimeout(timer)
  }, [active, reception?.day, guest?.id, guest?.stage, reception?.queue.length, reception?.retail, state.listings])
  useEffect(()=>{
    if(!active||planShelfWork(state)===state)return
    const timer=setTimeout(()=>latestAct.current({type:'STAFF_STOCK_SHELVES',id:newId()},'收银员已按指令完成货柜补货与定价。'),600)
    return ()=>clearTimeout(timer)
  },[active,state])
  const staff = staffOf(state)
  const cashier = !!activeStaff(state, 'cashier')
  const retail = reception?.retail
  const checkoutPrice = guest ? cashierPrice(state, guest) : 0
  const expectedTrade = guest ? tradeRevision(guest) : undefined
  const canCheckout = cashier && guest?.stage === 'negotiating' && !guest.wish && guest.kind !== 'consign'
    && !exposedSellerOffer(state,guest) && !isAppraisalLessonTrade(state,guest)
    && checkoutPrice > 0 && checkoutPrice < staff.highPriceThreshold
    && (guest.kind === 'buy' ? guest.wallet === undefined || guest.wallet >= guest.offer : state.cash >= checkoutPrice)
  useEffect(() => {
    if (!active || !canCheckout || tradeVisit===guest?.id) return
    const timer = setTimeout(() => latestAct.current({ type: 'STAFF_CHECKOUT', expectedTrade, id: newId() }, '收银员已为这一张卡单独结账。'), 1800)
    return () => clearTimeout(timer)
  }, [active, canCheckout, expectedTrade, tradeVisit, guest?.id, guest?.itemIndex, checkoutPrice, guest?.wallet, staff.highPriceThreshold])
  const moreCards = hasMoreCards(guest)
  const nextAtDesk = atCounter && moreCards && tradeVisit === guest?.id
  const autoAdvance = guest?.stage === 'resolved' && (nextAtDesk || active && (guest.autoHandled || !moreCards))
  useEffect(() => {
    if (!autoAdvance) return
    const timer = setTimeout(() => latestAct.current({ type: moreCards ? 'NEXT_CARD' : 'NEXT_CUSTOMER', id: newId() }, ''), nextAtDesk ? 320 : moreCards ? 1200 : 1800)
    return () => clearTimeout(timer)
  }, [autoAdvance, nextAtDesk, moreCards, guest?.id, guest?.itemIndex])
  const hasRetail = !!retail || !!reception?.retailQueue?.length
  useEffect(() => {
    if (!active || !hasRetail) return
    const timer = setInterval(() => latestAct.current({ type: 'RETAIL_TICK', id: newId() }, '收银柜台正在接待顾客。'), 2000)
    return () => clearInterval(timer)
  }, [active, hasRetail, reception?.day])
  return { running, setRunning, active, guest, reception }
}
