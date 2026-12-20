import { useEffect, useRef, useState } from 'react'
import { newId } from '../lib/crypto-random'
import { hasMoreCards } from '../game/reception'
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
    const timer=setTimeout(()=>latestAct.current({type:'STAFF_STOCK_SHELVES',id:newId()},'已按设置自动理货。'),600)
    return ()=>clearTimeout(timer)
  },[active,state])
  const moreCards = hasMoreCards(guest)
  const nextAtDesk = atCounter && moreCards && tradeVisit === guest?.id
  const autoAdvance = guest?.stage === 'resolved' && (nextAtDesk || active && (guest.autoHandled || !moreCards))
  useEffect(() => {
    if (!autoAdvance) return
    // The police arrive, pause, then escort the seller out in three hops (950 + 1500 ms).
    const advanceDelay = guest?.result === 'reported' ? 2500 : nextAtDesk ? 320 : moreCards ? 1200 : 1800
    const timer = setTimeout(() => latestAct.current({ type: moreCards ? 'NEXT_CARD' : 'NEXT_CUSTOMER', id: newId() }, ''), advanceDelay)
    return () => clearTimeout(timer)
  }, [autoAdvance, nextAtDesk, moreCards, guest?.id, guest?.itemIndex, guest?.result])
  return { running, setRunning, active, guest, reception }
}
