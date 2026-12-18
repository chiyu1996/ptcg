import { useState } from 'react'
import { ArrowRight, BookOpen, Check, Coins, PackageOpen } from './PixelIcons'
import { money } from '../game/catalog'
import { RESIDENT, residentOf } from '../game/resident'
import { shopTier, weeklyRent } from '../game/shop-tiers'
import { guidesForLevels, pageUnlocked } from '../game/unlocks'
import { staffOffer } from '../game/staff'
import { formatStory } from '../game/story/format'
import { appraisalLesson, openingParagraphs, visits } from '../game/story/visits'
import { newId } from '../lib/crypto-random'
import { BOX_PACKS } from '../game/random'
import type { GameAction, GameState, Page, ResidentVisit } from '../game/types'
import '../styles/components/resident.css'

const { resident, opening, appraisal, finance, upgrade, rent } = visits

interface ResidentProps {
  state: GameState
  visit: ResidentVisit
  blocked: boolean
  act: (a: GameAction, text: string) => boolean
  navigate: (page: Page) => void
}

function AppraisalLesson({state, blocked, navigate}: Pick<ResidentProps, 'state'|'blocked'|'navigate'>) {
  const appraiser=staffOffer(state,'appraiser')
  const lesson=appraisalLesson(appraiser)
  return <>
    <div className="resident-seal"><BookOpen size={24}/>{appraisal.seal}</div>
    <h2>{lesson.title}</h2>
    <p>{lesson.text}</p>
    {!appraiser.working&&<button className="button secondary" disabled={blocked} onClick={()=>navigate('workshop')}>{upgrade.actions.workshop}</button>}
  </>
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
  const guides=visit.kind==='upgrade'?guidesForLevels(visit.fromLevel,visit.level):[]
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
          {state.cash<debt&&<p className="paper-contract">{rent.insufficient}</p>}
        </>
      case 'finance':
        return <>
          <h2>{finance.title}</h2><p>{finance.text}</p>
          <button className="button secondary" disabled={blocked} onClick={()=>{if(acknowledge())navigate('business')}}>{finance.action}</button>
        </>
      case 'appraisal':
        return <AppraisalLesson state={state} blocked={blocked} navigate={navigate}/>
      case 'upgrade':
        return <>
          <div className="resident-seal"><BookOpen size={24}/><span>{formatStory(upgrade.seal,{level:visit.level})}</span></div>
          <h2>{guide?.title??upgrade.fallback}</h2>{guide&&<p>{guide.text}</p>}
          <div className="resident-guide-progress"><span>{step+1} / {Math.max(1,guides.length)}</span></div>
          {guide&&guide.page!=='operations'&&pageUnlocked(state,guide.page)&&<button className="button secondary" disabled={blocked} onClick={()=>navigate(guide.page)}>{upgrade.actions[guide.page]} <ArrowRight size={14}/></button>}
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
