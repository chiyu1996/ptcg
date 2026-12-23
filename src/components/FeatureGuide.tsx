import { useEffect, type RefObject } from 'react'
import { guideFor } from '../game/unlocks'
import type { GameAction, GameState, UnlockGuideId } from '../game/types'
import { newId } from '../lib/crypto-random'
import { Guide } from './Guide'

export function FeatureGuide({state,guide,targetRef,act,when=true}:{
  state:GameState; guide:UnlockGuideId; targetRef:RefObject<HTMLElement|null>
  act:(action:GameAction,message:string)=>unknown; when?:boolean
}){
  const pending=state.pendingUnlockGuides?.includes(guide)&&state.beginnerGuide!=='disabled'
  const definition=guideFor(guide)
  const dismiss=()=>act({type:'DISMISS_UNLOCK_GUIDE',guide,id:newId()},'')
  useEffect(()=>{
    if(!pending||!when)return
    const target=targetRef.current
    if(!target)return
    target.addEventListener('click',dismiss)
    return ()=>target.removeEventListener('click',dismiss)
  },[pending,when,guide,targetRef,act])
  if(!pending||!definition||!when)return null
  return <Guide targetRef={targetRef} mode="feature" guideId={guide} title={definition.title} detail={definition.text} onSkip={dismiss}/>
}
