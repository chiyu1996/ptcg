import { useEffect, useRef, useState } from 'react'
import { auctionStarted, callSeconds, nextRival } from '../game/auction-session'
import type { AuctionSession, BlindAuction, GameAction } from '../game/types'
import { newId } from '../lib/crypto-random'
import { useWindowActive } from './useWindow'

interface AuctionClockProps {
  board: BlindAuction
  session: AuctionSession
  act: (action: GameAction, message: string) => boolean | void
  blocked: boolean
}

// Timers only drive the visible auction. The reducer checks the saved step
// on each transition, including callbacks racing a bid or a room change.
export function useAuctionClock({board,session,act,blocked}: AuctionClockProps) {
  const visible = useWindowActive()
  const latest = useRef({act,session,round:board.round})
  latest.current = {act,session,round:board.round}
  const [seconds,setSeconds] = useState(10)
  const {index,calls,folded,step} = session
  const {id,round,status} = board
  const started = auctionStarted(board)
  const rival = nextRival(board)
  useEffect(() => {
    if (!visible || blocked || !started || status !== 'active') return
    const changing = calls === 3
    const start = callSeconds[calls]
    const delay = folded ? (changing ? 1000 : rival ? 160 : 280)
      : changing ? 3200 : rival ? 1350 + (index + round * 3) % 5 * 235
      : (callSeconds[calls+1] - start) * 1000
    const from = Date.now()
    setSeconds(10-start)
    const countdown = folded || changing ? undefined : window.setInterval(() => {
      setSeconds(Math.max(0, 10-start-Math.floor((Date.now()-from)/1000)))
    }, 150)
    const timer = window.setTimeout(() => {
      const {act,session:s} = latest.current
      if(s.step !== step || s.index !== index || latest.current.round !== round) return
      act({type:changing ? 'AUCTION_NEXT' : 'AUCTION_TICK', auctionId:id, step, id:newId()}, '')
    }, delay)
    return () => { window.clearTimeout(timer); window.clearInterval(countdown) }
  },[visible,blocked,started,id,index,round,calls,status,rival,folded,step])
  return seconds
}
