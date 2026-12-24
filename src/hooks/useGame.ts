import { useCallback, useEffect, useRef, useState } from 'react'
import { gameReducer } from '../game/engine'
import { readSave, SAVE_KEY } from '../game/storage'
import type { GameAction } from '../game/types'
import { transactionReceipts } from '../game/transaction-feedback'
import type { TransactionReceipt } from '../game/transaction-feedback'
import { persistSaveSlot } from '../game/save-slots'
import type { SaveRepository } from '../game/save-repository'
import type { GameState } from '../game/types'

export function useGame(session?:{slotId:string;state:GameState;warning?:string;repository?:SaveRepository}) {
  const [initial] = useState(()=>session?{state:session.state,warning:session.warning,canSave:true}:readSave())
  const [state, setState] = useState(initial.state)
  const [saveWarning, setSaveWarning] = useState(initial.warning)
  const [cloudWarning, setCloudWarning] = useState('')
  const [receipts, setReceipts] = useState<TransactionReceipt[]>([])
  const ref = useRef(state)
  useEffect(()=>{
    const repository=session?.repository
    if(!repository)return
    const unbind=repository.bindLifecycle()
    const unsubscribe=repository.subscribe(snapshot=>{
      setCloudWarning(snapshot.message&&['unavailable','pending','conflict'].includes(snapshot.status)?snapshot.message:'')
    })
    return ()=>{unbind();unsubscribe()}
  },[session?.repository])
  const commit = useCallback((action: GameAction, onCommitted?: (hasReceipt: boolean, next: GameState) => void) => {
    const before = ref.current
    const next = gameReducer(before, action)
    if (next === ref.current) return false
    const guideChoice=action.type==='ANSWER_BEGINNER_GUIDE'||action.type==='START_BEGINNER_GUIDE'||action.type==='COMPLETE_BEGINNER_GUIDE'||action.type==='DISMISS_UNLOCK_GUIDE'||action.type==='COMPLETE_ACCUSATION_GUIDE'||action.type==='COMPLETE_AFTER_HOURS_TOUR'
    const moving=action.type==='UPGRADE_PREMISES'
    const critical=next.bankrupt||action.type==='NEXT_DAY'||action.type==='ACK_GRADING_REVIEW'||guideChoice||moving
    try {
      if(session?.repository)session.repository.persist(session.slotId,next,critical)
      else if(session)persistSaveSlot(session.slotId,next)
      else localStorage.setItem(SAVE_KEY,JSON.stringify(next))
      setSaveWarning(undefined)
    }
      catch{
        if(next.bankrupt){setSaveWarning('破产结局未能保存，请检查本机存储空间后再次结清借款。');return false}
        if(action.type==='NEXT_DAY'){setSaveWarning('每日结算未能保存，请检查本机存储空间后再次结算。');return false}
        if(guideChoice){setSaveWarning('新手指引设置未能保存，请检查本机存储空间后重试。');return false}
        if(moving){setSaveWarning('搬迁结果未能保存，请检查本机存储空间后重试。');return false}
        if(critical)setSaveWarning('评级提醒的已读状态未能保存，将在下次日结时重试。')
        else setSaveWarning('本次操作已生效，但未能写入存档，请检查浏览器存储空间。')
      }
    ref.current = next
    setState(next)
    const added = transactionReceipts(before, next, action)
    if (added.length) setReceipts(pending => [
      ...pending.filter(receipt => !receipt.continuesBasket || receipt.automatic || added.every(next => next.automatic)),
      ...added,
    ])
    if (action.type === 'RESET') { setReceipts([]); setSaveWarning(undefined) }
    onCommitted?.(added.length > 0, next)
    return true
  }, [])
  useEffect(()=>{commit({type:'RETIRE_MERCHANDISE',id:'retire-merchandise-v1'})},[commit])
  const dismissReceipt = useCallback((id: string) => setReceipts(pending => pending.filter(receipt => receipt.id !== id)), [])
  return { state, commit, saveWarning: saveWarning||cloudWarning||undefined, receipts, dismissReceipt }
}
