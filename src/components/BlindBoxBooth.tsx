import { useCallback, useRef, useState } from 'react'
import { ChevronRight, Gift, RefreshCw, ScrollText } from './PixelIcons'
import {
  BLIND_AGENCIES, BLIND_AGENCY_LEVELS, blindAgencyOf, blindDrawHistory, blindJackpots, blindRankOf, BLIND_RANKS, canRemindBlindRestock,
} from '../game/after-hours'
import { unlockLevel } from '../game/progression'
import { money } from '../game/catalog'
import { cardRarityLabel } from '../game/pull-rates'
import { newId, randomRoll } from '../lib/crypto-random'
import { displayName } from '../lib/locale'
import { CardImage } from './CardImage'
import { BagDispenser, type BagArrival } from './BagDispenser'
import { MarketPrize } from './MarketPrize'
import { BoxReveal } from './BoxReveal'
import { Modal } from './Modal'
import type { BlindPool, BlindRank, OwnedCard } from '../game/types'
import type { AfterHoursMarketProps } from './AfterHoursMarket'
import '../styles/components/blind-wheel.css'

const ranks:Record<BlindRank,string> = {
  1:'一等奖', 2:'二等奖', 3:'三等奖', 4:'四等奖', 5:'五等奖', 6:'六等奖', 7:'七等奖',
}
function valueRange(cards: OwnedCard[]) {
  const values = cards.map(c=>c.value)
  const low = Math.min(...values), high = Math.max(...values)
  return low===high ? money(low) : money(low)+'～'+money(high)
}
type Panel = BlindRank | 'all' | 'history' | 'restock'

export function BlindBoxBooth({state,act,detail,blocked,cardPool=[]}:{blocked:boolean}&AfterHoursMarketProps) {
  const [failed,setFailed] = useState(false)
  const [dispensing,setDispensing] = useState(false)
  const [arrival,setArrival] = useState<BagArrival>()
  const collect = useCallback((from?:BagArrival)=>{
    setArrival(from)
    setDispensing(false)
  },[])
  const [panel,setPanel] = useState<Panel|null>(null)
  // The purchase commits once. Keep the display frozen until the player finishes opening.
  const [opening,setOpening] = useState<BlindPool|'replay'|null>(null)
  const lock = useRef(false)
  const busy = opening!==null
  const pool = opening && opening!=='replay' ? opening : state.blindPool
  if (!pool || pool.rankVersion!==1) return <div className="night-preparing"><Gift size={38}/><h2>{cardPool.length?'卡库不完整，暂时无法补货':'福袋准备中'}</h2></div>

  const agency = blindAgencyOf(pool)
  const unlockedAgencies = BLIND_AGENCIES.filter(id=>unlockLevel(state)>=BLIND_AGENCY_LEVELS[id])
  const drawn = new Set(pool.drawn)
  const remaining = pool.cards.length-drawn.size
  const closed = !!pool.closed || !remaining
  const scheduled = pool.restockRequestedDay!==undefined || closed
  const canRemind = canRemindBlindRestock(pool)
  const jackpots = [...blindJackpots(pool)].sort((a,b)=>b.value-a.value)
  const jackpotIds = new Set(jackpots.map(c=>c.uid))
  const leftTop = jackpots.filter(c=>!drawn.has(c.uid)).length
  const rows = BLIND_RANKS.filter(rank=>rank>=3).map(id=>({
    id,cards:pool.cards.filter(c=>blindRankOf(pool,c)===id),
  }))
  const reveal = busy && !dispensing ? state.blindPool?.cards.find(c=>c.uid===state.blindPool?.drawn.at(-1)) : undefined
  const selectedRow = rows.find(t=>t.id===panel)
  const exhibits = panel==='all' ? jackpots.concat(rows.flatMap(t=>t.cards)) : selectedRow?.cards
  const buy = () => {
    if(lock.current || blocked || closed || state.cash<pool.price)return false
    lock.current=true
    if(act({type:'DRAW_BLIND_BOX',roll:randomRoll(),expectedDrawCount:pool.drawn.length,poolId:pool.id,id:newId()},'')===false){
      lock.current=false
      return false
    }
    setDispensing(!matchMedia('(prefers-reduced-motion: reduce)').matches)
    setOpening(pool)
    return true
  }
  const closeReveal = () => { setOpening(null); setArrival(undefined); lock.current=false }
  const closePanel = () => setPanel(null)
  const history = panel==='history' ? blindDrawHistory(pool) : []
  return <>
    <nav className="bag-agencies" aria-label="评级机构卡池">
      {unlockedAgencies.map(id=><button key={id} aria-pressed={agency===id}
        disabled={blocked||busy||!cardPool.length}
        onClick={()=>{if(id!==agency)setFailed(act({type:'SELECT_BLIND_AGENCY',agency:id,pool:cardPool,poolId:pool.id,id:newId()},'')===false)}}>
        {id} <small>10</small>
      </button>)}
    </nav>
    {failed&&<p role="alert">卡库不完整，暂时无法切换机构。</p>}
    <div className="blind-booth-stage agency-booth" data-blind-shop={pool.id}>
      <header className="bag-marquee">
        <i aria-hidden="true"/><h2><span>{agency} 10</span> 满分福袋</h2><i aria-hidden="true"/>
      </header>
      <section className="bag-window" aria-label="福袋奖池">
        <div className="bag-window-label">
          <b>大奖 {leftTop} / {jackpots.length}</b>
          <span>余 {remaining} / {pool.cards.length} 袋</span>
          <button onClick={()=>setPanel('all')}>全部奖品 <ChevronRight size={12}/></button>
        </div>
        <div className="bag-top-prizes">
          {jackpots.map(card=>{
            const gone=drawn.has(card.uid)
            const rank=blindRankOf(pool,card)
            return <button key={card.uid} className={gone?'is-drawn':''} data-rank={rank}
              onClick={()=>detail(card)} aria-label={`查看${ranks[rank]} ${displayName(card.name,card.language)}${gone?'，已抽出':''}`}>
              <strong>{ranks[rank]}</strong>
              <CardImage eager src={card.image} name={displayName(card.name,card.language)}/>
              <span>{gone?'已抽出':money(card.value)}</span>
            </button>
          })}
        </div>
        <div className="bag-ranks">
          {rows.map(t=>{
            const left=t.cards.filter(c=>!drawn.has(c.uid))
            return <button key={t.id} data-rank={t.id} onClick={()=>setPanel(t.id)}>
              <b>{ranks[t.id]}</b>
              <span>{valueRange(t.cards)}</span>
              <span className="bag-samples">{(left.length?left:t.cards).slice(0,5).map(c=>
                <CardImage key={c.uid} src={c.image} name=""/>)}</span>
              <span>余 {left.length} / {t.cards.length}</span>
              <ChevronRight size={13}/>
            </button>
          })}
        </div>
      </section>
      <BagDispenser agency={agency} price={pool.price} remaining={remaining} buy={buy} collect={collect}
        busy={busy} dispensing={dispensing}
        status={blocked?'暂未开放':closed?'明天再来':state.cash<pool.price?'资金不足':''}/>
      <div className="bag-controls">
        <span>大奖概率 <b>{remaining?(leftTop/remaining*100).toFixed(2):'0'}%</b></span>
        <button className="bag-history" onClick={()=>setPanel('history')}><ScrollText size={15}/>抽奖记录</button>
        {!!drawn.size&&<button disabled={busy} onClick={()=>setOpening('replay')}>回看上次开奖</button>}
        <button disabled={blocked||busy||scheduled||!canRemind} onClick={()=>setPanel('restock')}>
          <RefreshCw size={14}/>{scheduled?'明日补货':'提醒老板补货'}
        </button>
      </div>
    </div>
    {exhibits&&<Modal title={`${agency} 10 · ${!selectedRow?'全部奖品':ranks[selectedRow.id]}`} wide onClose={closePanel}>
      <div className="blind-prize-ledger">
        <b>剩余 {exhibits.filter(c=>!drawn.has(c.uid)).length} / {exhibits.length} 张</b>
        <span>单袋 {money(pool.price)}</span>
        <span>全池估值 {money(pool.cards.reduce((sum,c)=>sum+c.value,0))}</span>
        <span>全开花费 {money(pool.price*pool.cards.length)}</span>
      </div>
      <div className="night-prize-gallery blind-prize-gallery">
        {exhibits.map(card=><div key={card.uid} className={jackpotIds.has(card.uid)?'blind-prize-top':''}>
          <small>{ranks[blindRankOf(pool,card)]} · {drawn.has(card.uid)?'已抽出':'可抽取'}</small>
          <MarketPrize card={card} detail={detail} drawn={drawn.has(card.uid)} slab/>
        </div>)}
      </div>
    </Modal>}
    {panel==='history'&&<Modal title={`${agency} · 抽奖记录`} onClose={closePanel}>
      {!history.length?<p>这家机构还没有抽奖记录。</p>:<div className="bag-log">
        <p>最近 {history.length} 次抽奖 · 最新在前</p>
        {history.map(({card,day,price,jackpot,rank})=><button key={card.uid} onClick={()=>detail(card)}>
          <CardImage src={card.image} name=""/>
          <span><b>{jackpot?'★ ':''}{ranks[rank]} · {displayName(card.name,card.language)}</b>
            <small>{day?`第 ${day} 天`:'旧记录'} · {card.gradingAgency} 10 · {cardRarityLabel(card)}</small></span>
          <span><b>{money(card.value)}</b><small>{price?`花费 ${money(price)}`:'费用未记录'}</small></span>
          <ChevronRight size={14}/>
        </button>)}
      </div>}
    </Modal>}
    {panel==='restock'&&<Modal title={`提醒老板补货 · ${agency}`} onClose={closePanel}>
      <p>明天将换上 100 张新卡，现有的 {remaining} 袋今晚仍可抽取。已入库的卡和其他机构的奖池不受影响。</p>
      <div className="scene-modal-actions">
        <button className="button secondary" onClick={closePanel}>取消</button>
        <button className="button primary" disabled={!canRemind||blocked} onClick={()=>{
          if(act({type:'REMIND_BLIND_RESTOCK',poolId:pool.id,id:newId()},'')!==false)closePanel()
        }}>免费提醒</button>
      </div>
    </Modal>}
    {reveal&&<BoxReveal key={reveal.uid} card={reveal} replay={opening==='replay'} jackpot={jackpotIds.has(reveal.uid)}
      rank={blindRankOf(pool,reveal)} arrival={arrival}
      close={closeReveal} detail={()=>detail(reveal)}/>}
  </>
}
