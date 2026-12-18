import { mentorAppraisalHint, visits } from '../game/story/visits'
import { featureUnlocked } from '../game/unlocks'
import { useState } from 'react'
import { activeStaff, appraisalOption, isMentorAppraisal } from '../game/staff'
import type { GameState, GameAction, OwnedCard } from '../game/types'
import { newId } from '../lib/crypto-random'
import { Eye } from './PixelIcons'
import '../styles/components/mentor-appraisal.css'

export function TradeAppraisal({state,card,ready,act,inline=false}:{inline?:boolean;state:GameState;card:OwnedCard;ready:boolean;act:(action:GameAction,message:string)=>boolean}){
  const [choosing,setChoosing]=useState(false)
  if(isMentorAppraisal(state,card)){
    const checked=card.authenticity?.assessment==='counterfeit'
    const found=card.inspectedDefectIds?.includes('mentor-spot')
    const admitted=state.business?.offers.some(o=>o.card.uid===card.uid&&o.counterfeitPrice!==undefined)
    if(admitted)return null
    return <div className="mentor-appraisal" data-checked={checked}>
      <p role="status">{mentorAppraisalHint(checked, !!found, inline)}</p>
      {!checked&&<button type="button" disabled={!ready} onClick={()=>act({type:'APPRAISE_CARD',uid:card.uid,id:newId()},'')}>
        <Eye size={15}/>{visits.mentorAppraisal.action}
      </button>}
    </div>
  }
  const operators=activeStaff(state,'appraiser')?(['owner','staff'] as const):(['owner'] as const)
  if(!featureUnlocked(state,'appraiser')||card.authenticity?.assessment==='genuine'||card.authenticity?.assessment==='counterfeit')return null
  return <>
    {!inline?<button disabled={!ready} aria-expanded={choosing} onClick={()=>setChoosing(!choosing)}><Eye size={16}/>鉴定</button>:null}
    {inline||choosing?<div className="appraisal-choices" role="group" aria-label="鉴定人员">{operators.map(operator=>{
      const option=appraisalOption(state,card,operator)
      return <button key={operator} disabled={!ready||!option.available} onClick={()=>{
        if(act({type:operator==='owner'?'APPRAISE_CARD':'STAFF_APPRAISE',uid:card.uid,id:newId()},''))setChoosing(false)
      }}><strong>{operator==='owner'?'店长':'鉴定师'} · Lv.{option.level}</strong><small>{option.available?`体力 ${option.stamina}/${option.maxStamina} · −${option.cost}`:option.reason}</small></button>
    })}</div>:null}
  </>
}
