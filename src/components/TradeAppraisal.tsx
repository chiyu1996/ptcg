import type { GameState, GameAction, OwnedCard } from '../game/types'
import { newId } from '../lib/crypto-random'
import { knownFraud } from '../game/authenticity'
import { tradeRevision } from '../game/reception'
import { ShieldAlert } from './PixelIcons'
import '../styles/components/mentor-appraisal.css'

export function TradeAppraisal({state,card,ready,act,inline=false}:{inline?:boolean;state:GameState;card:OwnedCard;ready:boolean;act:(action:GameAction,message:string)=>boolean}){
  const guest=state.reception?.active
  if(!guest||guest.kind==='buy'||guest.stage!=='negotiating')return null
  const offer=state.business?.offers.find(o=>o.id===guest.offerId&&o.card.uid===card.uid&&o.status==='open')
  if(!offer||offer.counterfeitPrice!==undefined)return null
  if(offer.accusation==='mistake')return <p role="status" className="accusation-result">误判了真卡，已扣声望。</p>
  if(knownFraud(offer.card))return <p role="status" className="accusation-result">{guest.kind==='consign'?'已识破假卡，不能接受寄售。':inline?'已识破，回柜台与卖家对质。':'已识破，向卖家要求解释。'}</p>
  const mentor=state.day===1&&card.uid.startsWith('mentor-')
  const button=<button type="button" className="accuse-seller" disabled={!ready} title="误判真卡会扣 5 点声望"
    onClick={()=>act({type:'ACCUSE_SELLER',uid:card.uid,expectedTrade:tradeRevision(guest),id:newId()},'')}>
    <ShieldAlert size={15}/>这是假卡！
  </button>
  return mentor?<div className="mentor-appraisal">
    <p>{inline?'看一下卡名和数字的方向。镜像印刷是假卡的破绽，磨损不算。':'放大看正面，检查卡名和数字有没有印反。误判会扣 5 点声望。'}</p>{button}
  </div>:button
}
