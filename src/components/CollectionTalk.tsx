import { displayGrade, knownFraud } from '../game/authenticity'
import { money } from '../game/catalog'
import { ownerOf, skillLevel } from '../game/owner'
import { collectionPitches, needsConsignmentChat, tradeRevision } from '../game/reception'
import type { CollectionClaim, GameAction, GameState, OwnedCard } from '../game/types'
import { newId } from '../lib/crypto-random'
import { displayName } from '../lib/locale'
import { TradeChoices } from './TradeChoices'
import { MessageCircle } from './PixelIcons'

export function CollectionTalk({state,card,ready,act,className}:{
  state:GameState;card:OwnedCard;ready:boolean;act:(action:GameAction,message:string)=>boolean;className?:string
}){
  const guest=state.reception?.active
  if(!guest)return null
  const chatFirst=needsConsignmentChat(state,guest)
  const enabled=ready&&!guest.chatted&&(!guest.finalOffer||chatFirst)
  const selling=guest.kind==='buy'
  const talk=(choice:CollectionClaim|'chat')=>{
    act({type:'CHAT_CUSTOMER',claim:choice==='chat'?undefined:choice,expectedTrade:tradeRevision(guest),id:newId()},'')
  }
  return <TradeChoices label={guest.chatted?'已交谈':'聊聊收藏'} icon={<MessageCircle size={16}/>}
    className={className} disabled={!enabled} confirmText="确认交谈" confirm={talk}>
    {radio=>{
      const pitches=collectionPitches(state)
      return <>
        <div className="talk-item"><strong>{displayName(card.name,card.language)}</strong>
          <span>{selling?'顾客出价':guest.kind==='sell'?'卖家要价':'寄售基准'} {money(guest.offer)}</span>
        </div>
        {pitches.length>0?<div className="talk-levels">
          <b>店主品鉴 Lv.{skillLevel(ownerOf(state).appraisalXp??0)}</b>
          <b>顾客品鉴 Lv.{guest.taste??guest.insight}</b>
        </div>:<p>{chatFirst?'先聊到寄售底价，才能继续谈。':displayGrade(card)?'评级已标明分数，可以聊聊收藏拉近关系。':knownFraud(card)?'已识破假卡，不能用品相谈价。':'这张卡已没有用报分调价的空间。'}</p>}
        {pitches.map(({claim,line,offer})=><label key={claim} className="talk-option">
          {radio(claim)}<strong>{line}</strong>
          <span>{claim===9?'试探':'冒险'} · {selling?'涨价':'压价'}至 {money(offer)}</span>
        </label>)}
        <label className="talk-option">
          {radio('chat')}<strong>你平时都收哪一系？</strong>
          <span>{chatFirst?'谈到寄售底价':'稳妥 · 拉近关系'}</span>
        </label>
        {pitches.length>0&&<p>每张限聊一次。报分可得 4 点品鉴经验，夸大分数更容易被识破。失败后仍可还价。</p>}
      </>
    }}
  </TradeChoices>
}
