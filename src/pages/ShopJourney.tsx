import journey from '../data/story/journey.json'
import { formatStory } from '../game/story/format'
import { useState } from 'react'
import { SHOP_TIERS, premisesOf, shopTier } from '../game/shop-tiers'
import { relocationRequirements } from '../game/premises'
import { money } from '../game/catalog'
import { newId } from '../lib/crypto-random'
import { ShopEnvironment } from '../components/ShopEnvironment'
import type { ViewProps } from '../ui-types'

export default function ShopJourney({state,act}:ViewProps) {
  const current=shopTier(state),premises=premisesOf(state)
  const [selected,setSelected]=useState(Math.min(7,current.tier+1))
  const preview=SHOP_TIERS[selected-1],next=selected===current.tier+1
  const requirements=relocationRequirements(state),settling=state.pendingDayReport!==undefined,ready=settling&&next&&requirements.every(c=>c.met)
  const complete=premises.completedDay!==undefined
  const legacy=state.legacyUnlockLevel??1
  function relocate() {
    act({type:'UPGRADE_PREMISES',fromTier:current.tier,id:newId()},selected===7?journey.completed:formatStory(journey.moved,{name:preview.name,level:preview.level}))
  }
  return <div className="shop-journey page-enter">
    <aside className="journey-route" aria-label="登顶路线">
      <div className="journey-heading"><h2>搬迁升级</h2><small>晴空镇 · 店铺路线</small></div>
      <ol>{SHOP_TIERS.map(shop=><li key={shop.tier} data-reached={shop.tier<=current.tier}><button aria-current={selected===shop.tier?'step':undefined} onClick={()=>setSelected(shop.tier)}><b>{shop.tier<=current.tier?'✓':String(shop.tier).padStart(2,'0')}</b><span>{shop.name}<small>Lv.{shop.level} · {shop.floor}{shop.tier===current.tier?' · 当前店铺':''}</small></span></button></li>)}</ol>
      <div className="journey-progress"><span>{complete?'登顶主线已完成':`已抵达 ${current.tier} / 7 站`}</span>{legacy>current.level&&<small style={{display:'block'}}>旧档保留至 Lv.{legacy} 的功能</small>}<progress aria-label="登顶主线进度" max="7" value={current.tier}/></div>
    </aside>
    <section className="journey-destination">
      <header className="destination-heading"><div><span>店铺 Lv.{preview.level}</span><h2>{preview.name}</h2></div><strong>{preview.floor}</strong></header>
      <div key={selected} className="journey-preview shop-material" data-shop-tier={selected} role="img" aria-label={`${preview.name}的背景与柜台预览`}>
        <ShopEnvironment tier={selected}/>
        <div className="preview-shop-sign">PTCG：可能是假的<small>{preview.area}</small></div>
        
      </div>
      <div className="destination-bottom">
        <section className="journey-lease" aria-label="店铺租约与收益"><h3>{selected===current.tier?'正在经营的店铺':'新店租约'}</h3><dl><div><dt>所在区域</dt><dd>{preview.area}</dd></div><div><dt>出售柜尺寸</dt><dd>{preview.cabinet.columns} × {preview.cabinet.rows} 格</dd></div><div><dt>地点客流加成</dt><dd>+{preview.guests} 位 / 天</dd></div><div className="lease-rent"><dt>每 7 天房租</dt><dd>{money(preview.rent)}{preview.rent>current.rent?<small>比当前 +{money(preview.rent-current.rent)}</small>:null}</dd></div></dl></section>
        <section className="journey-contract" aria-label="搬迁条件">
          {selected<=current.tier?<div className="journey-arrived"><span>{selected===7?'♛':'✓'}</span><h3>{selected===7&&complete?'登顶成功':selected===current.tier?'当前店铺':'已解锁店铺'}</h3>{selected===7&&complete?<p>第 {premises.completedDay} 天登顶</p>:null}</div>:<><h3>{next?`搬迁后升至 Lv.${preview.level}`:'未解锁店铺'}</h3>{next?<ul className="relocation-requirements">{requirements.map(item=><li key={item.label} data-met={item.met}><span>{item.met?'✓':'○'}</span>{item.label}</li>)}</ul>:<p className="journey-locked">前置店铺 · {SHOP_TIERS[selected-2].name}</p>}<button className="journey-move" disabled={!ready} onClick={relocate}>{!settling?'每日结算时可签约搬迁':next?`签约搬迁 · ${money(preview.fee)}`:'尚未解锁'}<span>↗</span></button></>}
        </section>
      </div>
    </section>
  </div>
}
