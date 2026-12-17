import { useState } from 'react'
import { ArrowRight, BookOpen, Check, Coins, PackageOpen } from './PixelIcons'
import { money } from '../game/catalog'
import { RESIDENT, residentOf } from '../game/resident'
import { shopTier, weeklyRent } from '../game/shop-tiers'
import { guidesForLevels, pageUnlocked } from '../game/unlocks'
import { staffOffer } from '../game/staff'
import { newId } from '../hooks/useGame'
import { BOX_PACKS } from '../game/random'
import type { GameAction, GameState, Page, ResidentVisit } from '../game/types'
import './resident.css'

export function ResidentCounter({state,visit,blocked,act,navigate}:{state:GameState;visit:ResidentVisit;blocked:boolean;act:(a:GameAction,text:string)=>boolean;navigate:(page:Page)=>void}) {
  const [step,setStep]=useState(0)
  const debt=residentOf(state).debt
  const appraiser=staffOffer(state,'appraiser')
  const guides=visit.kind==='upgrade'?guidesForLevels(visit.fromLevel,visit.level):[]
  const guide=guides[Math.min(step,guides.length-1)],last=step>=guides.length-1
  if(visit.kind==='opening'){
    const boxes=Math.floor((state.stock['pack:ja:SV8a']?.freePacks??0)/BOX_PACKS)
    const start=()=>act({type:'ACK_GUIDANCE',visitId:visit.id,id:newId()},'')
    return <aside className="trade-clipboard resident-clipboard supply-counter" aria-label="周叔的开店课" data-resident-visit={visit.id}>
      <div className="clipboard-content">
        <h2>开张第一单</h2>
        <p>{boxes?`我留了 ${boxes} 盒「太晶庆典 ex」给你。先拆一盒，`:''}点桌上的蓝色卡册，挑张喜欢的卡直接上架。</p>
        <p>点结算区的卡就能谈价。要是有人来卖卡，先放大检查，头一张我陪你验。</p>
        <p>今天最后一位是供货商林经理，记得收下名片，以后进货就能打电话了。</p>
      </div>
      <div className="resident-decisions">
        {boxes>0&&<button className="game-button accept-trade" disabled={blocked} onClick={()=>{if(start())navigate('packs')}}><PackageOpen size={18}/>拆第一盒 · 免费</button>}
        <button className={boxes?'text-button':'game-button accept-trade'} disabled={blocked} onClick={start}>先去迎客</button>
      </div>
    </aside>
  }
  return <aside className="trade-clipboard resident-clipboard" aria-label={visit.kind==='rent'?'周叔的房租账单':'周叔的升级指导'} data-resident-visit={visit.id}>
    <span className="clipboard-clip"/>
    <div className="clipboard-content">
      <header className="clipboard-heading"><span>{visit.kind==='rent'?'七日租约':'小店成长手记'}</span><small>周叔来访</small></header>
      {visit.kind==='rent'?<>
        <div className="resident-seal"><Coins size={24}/><span>周租</span></div>
        <h2>{shopTier(state).name}</h2>
        <p>{money(weeklyRent(state))} / {RESIDENT.interval} 天</p>
        <div className="paper-price"><span>本次应付{debt>weeklyRent(state)?' · 含此前欠租':''}</span><strong>{money(debt)}</strong></div>
        {state.cash<debt?<p className="paper-contract">现金不足</p>:null}
      </>:visit.kind==='finance'?<><h2>投资和贷款</h2><p>商场的经营账本多了两项业务。卡市投资三天结算，有赚也有赔。周转不够时可以借一笔，七天后自动还款。</p><button className="button secondary" disabled={blocked} onClick={()=>{if(act({type:'ACK_GUIDANCE',visitId:visit.id,id:newId()},''))navigate('business')}}>打开经营账本</button></>:visit.kind==='appraisal'?<>
        <div className="resident-seal"><BookOpen size={24}/>验卡课</div>
        {appraiser.working?<><h2>鉴定师已到岗</h2><p>等卖家摆出 AR 卡，点「鉴定」，选「鉴定师」验卡。</p></>:<>
          <h2>有人带着插画卡来了</h2>
          <p>{appraiser.shortfall?`请鉴定师还差 ${money(appraiser.shortfall)}，可以先营业，拿不准的卡先别收。`:`AR 卡要鉴定 Lv.2 才能看准。工作室招募鉴定师共需 ${money(appraiser.cost)}，含今天的工资。`}</p>
          <button className="button secondary" disabled={blocked} onClick={()=>navigate('workshop')}>去工作室</button>
        </>}
      </>:<>
        <div className="resident-seal"><BookOpen size={24}/><span>Lv.{visit.level} · 新本领</span></div>
        <h2>{guide?.title??'小店又成长了。'}</h2>{guide&&<p>{guide.text}</p>}
        
        <div className="resident-guide-progress"><span>{step+1} / {Math.max(1,guides.length)}</span></div>
        {guide&&pageUnlocked(state,guide.page)&&guide.page!=='operations'?<button className="button secondary" disabled={blocked} onClick={()=>navigate(guide.page)}>{guide.page==='workshop'?'去工作室':guide.page==='shelves'?'去货架':'去评级'} <ArrowRight size={14}/></button>:null}
      </>}
    </div>
    <div className="resident-decisions">
      {visit.kind==='rent'?<><button className="game-button accept-trade" disabled={blocked||state.cash<debt} onClick={()=>act({type:'PAY_RENT',id:newId()},'房租已缴纳，账本已记下这笔开销。')}><Check size={19}/>缴纳房租 {money(debt)}</button><button className="text-button" disabled={blocked} onClick={()=>act({type:'DEFER_RENT',visitId:visit.id,id:newId()},'已记为欠租，可在经营账本补缴。')}>暂缓缴租</button></>:<button className="game-button accept-trade" disabled={blocked} onClick={()=>last?act({type:'ACK_GUIDANCE',visitId:visit.id,id:newId()},''):setStep(s=>s+1)}>{last?'继续营业':'下一项'}<ArrowRight size={18}/></button>}
    </div>
  </aside>
}
