import { useRef, useState } from 'react'
import type { GameState, GameAction, OwnedCard } from '../game/types'
import { newId } from '../lib/crypto-random'
import { accusationReasons, displayGrade, knownFraud, type AccusationReason } from '../game/authenticity'
import { tradeRevision } from '../game/reception'
import { displayName } from '../lib/locale'
import { TradeChecks } from './TradeChecks'
import { ShieldAlert } from './PixelIcons'
import { Guide } from './Guide'
import '../styles/components/mentor-appraisal.css'

const evidenceGroups: {label:string; reasons:AccusationReason[]}[] = [
  {label:'正面',reasons:['mirror','mirror-title','repeat-title']},
  {label:'背面',reasons:['wrong-back','inverted-back','mirrored-back']},
  {label:'证书',reasons:['certificate-missing','certificate-mismatch']},
]

function EvidenceChoice({card,ready,retry,guide,onGuideSeen,confirm}:{card:OwnedCard;ready:boolean;retry:boolean;guide:boolean;onGuideSeen:()=>void;confirm:(reasons:AccusationReason[])=>void}){
  const popup=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null)
  const [open,setOpen]=useState(false),[showGuide,setShowGuide]=useState(guide)
  return <>
  <TradeChecks label={retry?'再次指出假卡':'指出假卡'} icon={<ShieldAlert size={15}/>} className="accuse-seller"
    disabled={!ready} confirmText="确认指认" confirm={confirm} popupRef={popup} triggerRef={trigger} onOpenChange={next=>{setOpen(next);if(next){setShowGuide(false);if(guide)onGuideSeen()}}}>
    {checkbox=><>
      <strong>{displayName(card.name,card.language)} · 你发现了哪处破绽？</strong>
      <div className="trade-evidence" role="group" aria-label="可疑之处">
        {evidenceGroups.map(group=>group.label==='证书'&&!displayGrade(card)?null:
          <div key={group.label}><b>{group.label}</b>
            {group.reasons.map(key=><label key={key}>
              {checkbox(key)}
              {accusationReasons[key]}
            </label>)}
          </div>)}
      </div>
      <p>勾选任意真实破绽即可，不必全选；不要选不存在的破绽，指错后仍可继续指认。</p>
    </>}
  </TradeChecks>
  {!open&&guide&&showGuide&&<Guide targetRef={trigger} mode="evidence" title="指出假卡" progress="确认假卡"
    detail="点击这里后，按区域核对正面图案、卡名，以及卡背版本和方向；只有评级卡才检查证书。可以少选真实破绽，但不要选中不存在的破绽。" onSkip={()=>{setShowGuide(false);onGuideSeen()}}/>}
  </>
}

export function TradeAppraisal({state,card,ready,act,inline=false}:{inline?:boolean;state:GameState;card:OwnedCard;ready:boolean;act:(action:GameAction,message:string)=>boolean}){
  const guest=state.reception?.active
  if(!guest||guest.kind==='buy'||guest.stage!=='negotiating')return null
  const offer=state.business?.offers.find(o=>o.id===guest.offerId&&o.card.uid===card.uid&&o.status==='open')
  if(!offer||offer.counterfeitPrice!==undefined)return null
  if(knownFraud(offer.card))return <p role="status" className="accusation-result">{guest.kind==='consign'?'已识破假卡，不能接受寄售。':inline?'已识破，回柜台与卖家对质。':'已识破，向卖家要求解释。'}</p>
  const guide=card.uid.startsWith('mentor-')&&!state.accusationGuideSeen&&
    (state.beginnerGuide===undefined||state.beginnerGuide==='completed')&&offer.accusation!=='mistake'
  const button=<EvidenceChoice card={card} ready={ready} retry={offer.accusation==='mistake'} guide={guide} onGuideSeen={()=>act({type:'COMPLETE_ACCUSATION_GUIDE',id:newId()},'')} confirm={reasons=>{
    act({type:'ACCUSE_SELLER',uid:card.uid,reasons,expectedTrade:tradeRevision(guest),id:newId()},'')
  }}/>
  return button
}
