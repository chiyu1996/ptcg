import { useState } from 'react'
import { ArrowRight, BookOpen, Check, Coins, PackageOpen } from './PixelIcons'
import { money } from '../game/catalog'
import { EMERGENCY_RATE, LENDER_NAME, LOAN_DAYS } from '../game/emergency-loan'
import { RESIDENT, residentOf } from '../game/resident'
import { shopTier, weeklyRent } from '../game/shop-tiers'
import { guidesForLevels, guideUnlocked, pageUnlocked } from '../game/unlocks'
import { formatStory } from '../game/story/format'
import { openingParagraphs, visits } from '../game/story/visits'
import { newId } from '../lib/crypto-random'
import { BOX_PACKS } from '../game/random'
import type { GameAction, GameState, ResidentVisit } from '../game/types'
import type { ViewProps } from '../ui-types'
import '../styles/components/resident.css'
import { ConditionCard } from './ConditionCard'

const { resident, opening, appraisal, appraisalReview, upgrade, rent } = visits

interface ResidentProps {
  state: GameState
  visit: ResidentVisit
  blocked: boolean
  act: (a: GameAction, text: string) => boolean
  navigate: ViewProps['navigate']
}

export function ResidentCounter({state,visit,blocked,act,navigate}:ResidentProps) {
  const [step,setStep]=useState(0)
  const acknowledge=()=>act({type:'ACK_GUIDANCE',visitId:visit.id,id:newId()},'')
  if(visit.kind==='opening'){
    const boxes=Math.floor((state.stock['pack:ja:SV8a']?.freePacks??0)/BOX_PACKS)
    return <aside className="trade-clipboard resident-clipboard supply-counter" aria-label={opening.panelLabel} data-resident-visit={visit.id}>
      <div className="clipboard-content">
        <h2>{opening.title}</h2>
        {openingParagraphs(boxes).map((line,index)=><p key={index}>{line}</p>)}
      </div>
      <div className="resident-decisions">
        {boxes>0&&<button className="game-button accept-trade" disabled={blocked} onClick={()=>{if(acknowledge())navigate('packs')}}><PackageOpen size={18}/>{opening.openBox}</button>}
        <button className={boxes?'text-button':'game-button accept-trade'} disabled={blocked} onClick={acknowledge}>{opening.start}</button>
      </div>
    </aside>
  }

  const debt=residentOf(state).debt
  const guides=visit.kind==='upgrade'?guidesForLevels(visit.fromLevel,visit.level).filter(g=>guideUnlocked(state,g.guide)):[]
  const guide=guides[Math.min(step,guides.length-1)],last=step>=guides.length-1
  const isRent=visit.kind==='rent'
  function content() {
    switch(visit.kind) {
      case 'rent':
        return <>
          <div className="resident-seal"><Coins size={24}/><span>{rent.seal}</span></div>
          <h2>{shopTier(state).name}</h2>
          <p>{money(weeklyRent(state))} / {RESIDENT.interval} 天</p>
          <div className="paper-price"><span>{rent.due}{debt>weeklyRent(state)?rent.arrears:''}</span><strong>{money(debt)}</strong></div>
          <p className="paper-contract">{state.cash<debt&&<strong>{rent.insufficient}</strong>}{formatStory(rent.terms,{lender:LENDER_NAME,rate:EMERGENCY_RATE,days:LOAN_DAYS})}</p>
        </>
      case 'appraisal':
        return <><h2>{appraisal.title}</h2><p>{appraisal.text}</p></>
      case 'appraisalReview': {
        const card=visit.accepted&&visit.cardUid?state.cards.find(item=>item.uid===visit.cardUid):undefined
        return visit.accepted?<>
          <h2>{appraisalReview.title}</h2><p>{appraisalReview.text}</p>
          {card&&<div className="appraisal-review-card"><ConditionCard card={card} highlightClues/></div>}
        </>:<><h2>{appraisalReview.goodTitle}</h2><p>{appraisalReview.goodText}</p></>
      }
      case 'upgrade':
        return <>
          <div className="resident-seal"><BookOpen size={24}/><span>{formatStory(upgrade.seal,{level:visit.level})}</span></div>
          <h2>{guide?.title??upgrade.fallback}</h2>{guide&&<p>{guide.text}</p>}
          <div className="resident-guide-progress"><span>{step+1} / {Math.max(1,guides.length)}</span></div>
          {guide&&guide.page!=='operations'&&guide.page!=='collectors'&&pageUnlocked(state,guide.page)&&<button className="button secondary" disabled={blocked} onClick={()=>navigate(guide.page,guide.page==='inventory'?'cabinet':undefined)}>{upgrade.actions[guide.page]} <ArrowRight size={14}/></button>}
        </>
    }
  }
  return <aside className="trade-clipboard resident-clipboard" aria-label={isRent?rent.panelLabel:resident.guideLabel} data-resident-visit={visit.id}>
    <span className="clipboard-clip"/>
    <div className="clipboard-content">
      <header className="clipboard-heading"><span>{isRent?rent.heading:resident.heading}</span><small>{resident.title}</small></header>
      {content()}
    </div>
    <div className="resident-decisions">
      {isRent?<><button className="game-button accept-trade" disabled={blocked||state.cash<debt} onClick={()=>act({type:'PAY_RENT',id:newId()},rent.paid)}><Check size={19}/>{formatStory(rent.pay,{amount:money(debt)})}</button>
        <button className="text-button" disabled={blocked} onClick={()=>act({type:'DEFER_RENT',visitId:visit.id,id:newId()},rent.deferred)}>{rent.defer}</button>
      </>:<button className="game-button accept-trade" disabled={blocked} onClick={()=>last?acknowledge():setStep(s=>s+1)}>{last?resident.finish:resident.next}<ArrowRight size={18}/></button>}
    </div>
  </aside>
}
