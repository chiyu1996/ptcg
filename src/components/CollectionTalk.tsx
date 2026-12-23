import { needsConsignmentChat, tradeRevision } from '../game/reception'
import type { GameAction, GameState } from '../game/types'
import { newId } from '../lib/crypto-random'
import { MessageCircle } from './PixelIcons'

export function CollectionTalk({state,ready,act,className}:{
  state:GameState;ready:boolean;act:(action:GameAction,message:string)=>boolean;className?:string
}){
  const guest=state.reception?.active
  if(!guest)return null
  const chatFirst=needsConsignmentChat(state,guest)
  const enabled=ready&&!guest.chatted&&(!guest.finalOffer||chatFirst)
  return <button type="button" className={className} disabled={!enabled}
    onClick={()=>act({type:'CHAT_CUSTOMER',expectedTrade:tradeRevision(guest),id:newId()},'')}>
    <MessageCircle size={16}/>{guest.chatted?'已交谈':chatFirst?'聊到寄售底价':'聊聊收藏'}
  </button>
}
