import { useState } from 'react'
import type { GameState, GameAction, OwnedCard } from '../game/types'
import { newId } from '../lib/crypto-random'
import { accusationReasons, displayGrade, knownFraud, type AccusationReason } from '../game/authenticity'
import { tradeRevision } from '../game/reception'
import { displayName } from '../lib/locale'
import { Modal } from './Modal'
import { ShieldAlert } from './PixelIcons'
import '../styles/components/mentor-appraisal.css'
import '../styles/components/trade-choices.css'

const evidenceGroups: {label:string; reasons:AccusationReason[]}[] = [
  {label:'正面',reasons:['mirror','mirror-title','repeat-title']},
  {label:'背面',reasons:['wrong-back','inverted-back','mirrored-back']},
  {label:'证书',reasons:['certificate-missing','certificate-mismatch']},
]

function EvidenceChoice({card,close,confirm}:{card:OwnedCard;close:()=>void;confirm:(reason:AccusationReason)=>void}){
  const [reason,select]=useState<AccusationReason>()
  return <Modal title="指出假卡" onClose={close}>
    <div className="trade-choices">
      <strong>{displayName(card.name,card.language)} · 你发现了哪处破绽？</strong>
      <div className="trade-evidence" role="radiogroup" aria-label="可疑之处">
        {evidenceGroups.map(group=>group.label==='证书'&&!displayGrade(card)?null:
          <div key={group.label}><b>{group.label}</b>
            {group.reasons.map(key=><label key={key}>
              <input type="radio" name="evidence" value={key} checked={reason===key} onChange={()=>select(key)}/>
              {accusationReasons[key]}
            </label>)}
          </div>)}
      </div>
      <p>选一处能证实的错误。磨损不算破绽，每张只能指认一次，指错扣 5 点声望。</p>
      <div className="trade-choice-actions">
        <button className="button secondary" onClick={close}>再看看</button>
        <button className="button primary" disabled={!reason} onClick={()=>reason&&confirm(reason)}>确认指认</button>
      </div>
    </div>
  </Modal>
}

export function TradeAppraisal({state,card,ready,act,inline=false}:{inline?:boolean;state:GameState;card:OwnedCard;ready:boolean;act:(action:GameAction,message:string)=>boolean}){
  const [open,setOpen]=useState(false)
  const guest=state.reception?.active
  if(!guest||guest.kind==='buy'||guest.stage!=='negotiating')return null
  const offer=state.business?.offers.find(o=>o.id===guest.offerId&&o.card.uid===card.uid&&o.status==='open')
  if(!offer||offer.counterfeitPrice!==undefined)return null
  if(offer.accusation==='mistake')return <p role="status" className="accusation-result">所指破绽不成立，本张不能再指认。</p>
  if(knownFraud(offer.card))return <p role="status" className="accusation-result">{guest.kind==='consign'?'已识破假卡，不能接受寄售。':inline?'已识破，回柜台与卖家对质。':'已识破，向卖家要求解释。'}</p>
  const mentor=state.day===1&&card.uid.startsWith('mentor-')
  const button=<>
    <button type="button" className="accuse-seller" disabled={!ready} aria-haspopup="dialog" onClick={()=>setOpen(true)}>
      <ShieldAlert size={15}/>指出假卡
    </button>
    {open&&<EvidenceChoice card={card} close={()=>setOpen(false)} confirm={reason=>{
      setOpen(false)
      act({type:'ACCUSE_SELLER',uid:card.uid,reason,expectedTrade:tradeRevision(guest),id:newId()},'')
    }}/>}
  </>
  return mentor?<div className="mentor-appraisal">
    <p>{inline?'看一下卡名和数字的方向。镜像印刷是假卡的破绽，磨损不算。':'放大看正面，检查卡名和数字有没有印反。误判会扣 5 点声望。'}</p>{button}
  </div>:button
}
