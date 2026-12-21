import { useState } from 'react'
import { displayGrade, knownFraud } from '../game/authenticity'
import { money } from '../game/catalog'
import { ownerOf, skillLevel } from '../game/owner'
import { collectionPitches, needsConsignmentChat, tradeRevision } from '../game/reception'
import type { CollectionClaim, GameAction, GameState, OwnedCard } from '../game/types'
import { newId } from '../lib/crypto-random'
import { displayName } from '../lib/locale'
import { Modal } from './Modal'
import { MessageCircle } from './PixelIcons'
import '../styles/components/trade-choices.css'

export function CollectionTalk({state,card,ready,act,className}:{
  state:GameState;card:OwnedCard;ready:boolean;act:(action:GameAction,message:string)=>boolean;className?:string
}){
  const [open,setOpen]=useState(false)
  const guest=state.reception?.active
  if(!guest)return null
  const chatFirst=needsConsignmentChat(state,guest)
  const enabled=ready&&!guest.chatted&&(!guest.finalOffer||chatFirst)
  const pitches=open?collectionPitches(state):[]
  const selling=guest.kind==='buy'
  const talk=(claim?:CollectionClaim)=>{
    setOpen(false)
    act({type:'CHAT_CUSTOMER',claim,expectedTrade:tradeRevision(guest),id:newId()},'')
  }
  return <>
    <button type="button" className={className} disabled={!enabled} aria-haspopup="dialog" onClick={()=>setOpen(true)}>
      <MessageCircle size={16}/>{guest.chatted?'已交谈':'聊聊收藏'}
    </button>
    {open&&<Modal title="聊聊收藏" onClose={()=>setOpen(false)}>
      <div className="trade-choices">
        <div className="talk-item"><strong>{displayName(card.name,card.language)}</strong>
          <span>{selling?'顾客出价':guest.kind==='sell'?'卖家要价':'寄售基准'} {money(guest.offer)}</span>
        </div>
        {pitches.length>0?<div className="talk-levels">
          <b>店主品鉴 Lv.{skillLevel(ownerOf(state).appraisalXp??0)}</b>
          <b>顾客品鉴 Lv.{guest.taste??guest.insight}</b>
        </div>:<p>{chatFirst?'先聊到寄售底价，才能继续谈。':displayGrade(card)?'评级已标明分数，可以聊聊收藏拉近关系。':knownFraud(card)?'已识破假卡，不能用品相谈价。':'这张卡已没有用报分调价的空间。'}</p>}
        {pitches.map(({claim,line,offer})=><button key={claim} type="button" className="talk-option" onClick={()=>talk(claim)}>
          <strong>“{line}”</strong>
          <span>{claim===9?'试探':'冒险'} · 成功{selling?'涨价':'压价'}至 {money(offer)}</span>
        </button>)}
        <button type="button" className="talk-option" onClick={()=>talk()}>
          <strong>“你平时都收哪一系？”</strong>
          <span>{chatFirst?'谈到寄售底价':'稳妥 · 拉近关系'}</span>
        </button>
        {pitches.length>0&&<p>每张只能聊一次，报分可得 4 点品鉴经验。双方品鉴差距和实际品相影响成败，夸大越多越容易被识破。失败维持原价，仍可还价。</p>}
      </div>
    </Modal>}
  </>
}
