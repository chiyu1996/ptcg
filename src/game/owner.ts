import { appraisalRange as range } from '../data/balance/trading.json'
import type { Card, CardAuthenticity, GameState, OwnedCard, OwnerCraft, ShopOwner } from './types'
import { classifyPullCard, type PullTierId } from './pull-rates'

export const SKILL_THRESHOLDS = [0,24,64,120,200]
export const APPRAISAL_COST = 8
const APPRAISAL_LEVELS:Record<PullTierId,number> = {common:1,rare:1,double:2,art:2,super:3,special:4,gold:5}
export const appraisalRequiredLevel = (card:Card) => APPRAISAL_LEVELS[classifyPullCard(card).tier]
export const skillLevel = (xp: number) => SKILL_THRESHOLDS.filter(n=>xp>=n).length
export const newOwner = (): ShopOwner => ({appraisalXp:0,conversationXp:0,stamina:100,reputation:70,rests:0})
export const ownerOf = (state: GameState) => state.owner ?? newOwner()
export function ownerCraftCapacity(owner:ShopOwner, work:OwnerCraft) {
  const xp=work==='repair'?owner.repairXp:owner.forgeryXp
  return skillLevel(xp??0)>=3?2:1
}
export function ownerCraftRemaining(state:GameState, work:OwnerCraft) {
  const owner=ownerOf(state), used=owner.craftDay?.day===state.day?owner.craftDay[work]:0
  return Math.max(0,ownerCraftCapacity(owner,work)-used)
}
export function completeOwnerCraft(state:GameState, work:OwnerCraft):GameState {
  const owner=ownerOf(state),today=owner.craftDay?.day===state.day?owner.craftDay:{day:state.day,repair:0,forge:0}
  const skill=work==='repair'?'repairXp':'forgeryXp'
  return {...state,owner:{...owner,[skill]:(owner[skill]??0)+4,craftDay:{...today,[work]:today[work]+1}}}
}
export const authenticityLabel = (card: OwnedCard) => ({unverified:'真伪未鉴定',uncertain:'鉴定存疑',genuine:'已确认真卡',counterfeit:'已识别为假卡'}[card.authenticity?.assessment??'unverified'])
export function appraisalBlock(card:OwnedCard, level:number) {
  const known=card.authenticity
  if(known?.assessment==='genuine'||known?.assessment==='counterfeit')return '已有鉴定结论'
  const needed=appraisalRequiredLevel(card)
  if(level<needed)return `需鉴定 Lv.${needed}`
  if((known?.checkedLevel??0)>=level)return '需更高等级复核'
  return ''
}
export const canAppraise = (card: OwnedCard, level: number) => !appraisalBlock(card,level)
export function appraisalRange(card: OwnedCard, reference: number, level: number) {
  const spread=Math.max(range.minSpread,range.baseSpread-level*range.reductionPerLevel)
  // A fixed instance bias makes low-level estimates imprecise without rerolling.
  const bias=Array.from(card.uid).reduce((n,c)=>n+c.charCodeAt(0),0)%11/10-.5
  return [Math.max(1,Math.round(reference*(1-spread+bias*spread))),Math.max(1,Math.round(reference*(1+spread+bias*spread)))]
}
export function appraise(card: OwnedCard, level: number): OwnedCard | undefined {
  if(!canAppraise(card,level))return
  const previous=card.authenticity
  const counterfeit=previous?.counterfeit??false,quality=previous?.quality??1
  const assessment=counterfeit?(level>=quality?'counterfeit':'uncertain'):'genuine'
  return {...card,authenticity:{...previous,counterfeit,quality,assessment,checkedLevel:level}}
}
export function validOwner(owner: ShopOwner, currentDay:number) {
  const integer=(v:unknown,max=1_000_000_000)=>Number.isSafeInteger(v)&&Number(v)>=0&&Number(v)<=max
  return !!owner&&integer(owner.appraisalXp)&&integer(owner.conversationXp)&&integer(owner.stamina,100)&&integer(owner.reputation,100)&&integer(owner.rests,1)
    && [owner.repairXp,owner.forgeryXp,owner.charmXp].every(xp=>xp===undefined||integer(xp))
    && (owner.craftDay===undefined||!!owner.craftDay&&integer(owner.craftDay.day,currentDay)&&owner.craftDay.day>=1&&integer(owner.craftDay.repair,2)&&integer(owner.craftDay.forge,2))
}
export function validAuthenticity(a: CardAuthenticity | undefined) {
  return a===undefined||!!a&&typeof a.counterfeit==='boolean'&&[1,2,3].includes(a.quality)&&['unverified','uncertain','genuine','counterfeit'].includes(a.assessment)&&(a.checkedLevel===undefined||Number.isInteger(a.checkedLevel)&&a.checkedLevel>=1&&a.checkedLevel<=5)&&(a.forged===undefined||typeof a.forged==='boolean')&&(a.certified===undefined||typeof a.certified==='boolean')&&!(a.counterfeit&&a.assessment==='genuine'&&!a.certified)&&!(!a.counterfeit&&a.assessment==='counterfeit')&&(!a.certified||a.counterfeit&&a.assessment==='genuine')
}
