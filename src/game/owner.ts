import type { CardAuthenticity, GameState, OwnedCard, ShopOwner } from './types'

export const SKILL_THRESHOLDS = [0,24,64,120,200]
export const skillLevel = (xp: number) => SKILL_THRESHOLDS.filter(n=>xp>=n).length
export const newOwner = (): ShopOwner => ({conversationXp:0,stamina:100,reputation:70,rests:0})
export const ownerOf = (state: GameState) => state.owner ?? newOwner()
export const authenticityLabel = (card: OwnedCard) => card.slabExposed?'已识破虚假评级':({unverified:'真伪未鉴定',uncertain:'鉴定存疑',genuine:'已确认真卡',counterfeit:'已识别为假卡'}[card.authenticity?.assessment??'unverified'])
export function validOwner(owner: ShopOwner, currentDay:number) {
  const integer=(v:unknown,max=1_000_000_000)=>Number.isSafeInteger(v)&&Number(v)>=0&&Number(v)<=max
  return !!owner&&(owner.appraisalXp===undefined||integer(owner.appraisalXp))&&integer(owner.conversationXp)&&integer(owner.stamina,100)&&integer(owner.reputation,Number.MAX_SAFE_INTEGER)&&integer(owner.rests,1)
    && [owner.repairXp,owner.forgeryXp,owner.charmXp].every(xp=>xp===undefined||integer(xp))
    && (owner.craftDay===undefined||!!owner.craftDay&&integer(owner.craftDay.day,currentDay)&&owner.craftDay.day>=1&&integer(owner.craftDay.repair,2)&&integer(owner.craftDay.forge,2))
}
export function validAuthenticity(a: CardAuthenticity | undefined) {
  return a===undefined||!!a&&typeof a.counterfeit==='boolean'&&[1,2,3].includes(a.quality)&&['unverified','uncertain','genuine','counterfeit'].includes(a.assessment)&&(a.checkedLevel===undefined||Number.isInteger(a.checkedLevel)&&a.checkedLevel>=1&&a.checkedLevel<=5)&&(a.forged===undefined||typeof a.forged==='boolean')&&(a.certified===undefined||typeof a.certified==='boolean')&&!(a.counterfeit&&a.assessment==='genuine'&&!a.certified)&&!(!a.counterfeit&&a.assessment==='counterfeit')&&(!a.certified||a.counterfeit&&a.assessment==='genuine')
}
