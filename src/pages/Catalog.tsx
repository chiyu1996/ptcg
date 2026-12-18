import { useMemo, useState } from 'react'
import { cardRarityLabel } from '../game/pull-rates'
import { cardValue } from '../game/valuation'
import { money } from '../game/catalog'
import { CardImage } from '../components/CardImage'
import { BookPager } from '../components/SceneFurniture'
import { displayName } from '../lib/locale'
import type { ViewProps } from '../ui-types'
import { printKey, seriesBonus, seriesMilestones } from '../game/collectors'

const PAGE_SIZE=12

export default function Catalog({data,detail,state}:ViewProps) {
  const [missing,onlyMissing]=useState(false)
  const seen=new Set(state.discoveries)
  const [query,setQuery]=useState(''),[rarity,setRarity]=useState(''),[page,setPage]=useState(1)
  const entries=useMemo(()=>data?.cards.map(card=>({
    card,name:displayName(card.name,card.language),code:cardRarityLabel(card),
  }))??[],[data])
  const codes=[...new Set(entries.map(e=>e.code))]
  const term=query.trim().toLowerCase().replace(/^#/,'')
  const found=entries.filter(e=>seen.has(printKey(e.card))).length
  const matched=entries.filter(({card,name,code})=>
    (!missing||!seen.has(printKey(card)))&&
    (!rarity||code===rarity)&&`${name} ${card.name} ${card.localId} ${card.id}`.toLowerCase().includes(term))
  const pages=Math.max(1,Math.ceil(matched.length/PAGE_SIZE)),current=Math.min(page,pages)
  const reset=()=>{
    setQuery('')
    setRarity('')
    onlyMissing(false)
    setPage(1)
  }
  const nextMilestone=seriesMilestones(data?.set.id??'').find(goal=>goal>found)
  return <section className="pool-dex" aria-label="本系列卡牌图鉴">
    <div className="print-progress">
      <i aria-hidden="true" className="dex-lights"/>
      <strong>已收录 {found} / {entries.length}</strong>
      <progress aria-label="系列收录进度" value={found} max={entries.length||1}/>
      {state.collectorAccess&&<span>预约额外 +{seriesBonus(state,data?.set.id??'')}%{nextMilestone?` · 再收录 ${nextMilestone-found} 种加 5%`:''}</span>}
      <label><input type="checkbox" checked={missing} onChange={e=>{onlyMissing(e.target.checked);setPage(1)}}/> 只看缺卡</label>
    </div>
    <div className="pool-dex-tools">
      <input type="search" aria-label="搜索本系列" placeholder="中文名、日文名或编号" value={query} onChange={e=>{setQuery(e.target.value);setPage(1)}}/>
      <select aria-label="按稀有度筛选" value={rarity} onChange={e=>{setRarity(e.target.value);setPage(1)}}>
        <option value="">全部稀有度</option>{codes.map(code=><option key={code} value={code}>{code}</option>)}
      </select>
      <strong role="status">{data?.set.id} · {matched.length} 张</strong>
      {(query||rarity||missing)&&<button className="text-button" onClick={reset}>清除筛选</button>}
    </div>
    <div className="pool-dex-grid">
      {matched.slice((current-1)*PAGE_SIZE,current*PAGE_SIZE).map(({card,name,code})=>
        <button key={card.id} title={name} data-found={seen.has(printKey(card))} onClick={()=>detail(card)}>
          <CardImage src={card.image} name={name}/>
          <strong>{name}</strong>
          <span>#{card.localId} · {code} · {seen.has(printKey(card))?'已收录':'未收录'}</span>
          <b>{money(cardValue(card))}</b>
        </button>)}
    </div>
    {!matched.length?<p>{missing&&found===entries.length&&entries.length?'本系列已全部收录！':'没有匹配的卡牌'}</p>:null}
    <BookPager page={current} pages={pages} onChange={setPage} label="图鉴翻页"/>
  </section>
}
