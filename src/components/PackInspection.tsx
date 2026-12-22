import { useMemo, useState } from 'react'
import { money } from '../game/catalog'
import { PACK_INSPECTION_FEES } from '../game/inspection-record'
import { cardRarityLabel, PULL_TIERS, type PullTierId } from '../game/pull-rates'
import type { OwnedCard } from '../game/types'
import { Modal } from './Modal'
import '../styles/components/pack-inspection.css'

type Candidate = {card:OwnedCard; tier:PullTierId}

function groupByRarity(items:Candidate[]) {
  const groups = new Map<string,{label:string; tier:PullTierId; uids:string[]}>()
  for (const {card,tier} of items) {
    const label = cardRarityLabel(card)
    // Keep inferred labels (e.g. C档) with the matching printed code.
    const key = tier + ':' + label.replace(/档$/,'')
    const group = groups.get(key) ?? {label,tier,uids:[]}
    if (label.endsWith('档')) group.label=label
    group.uids.push(card.uid)
    groups.set(key,group)
  }
  const rank = (tier:PullTierId) => PULL_TIERS.findIndex(t=>t.id===tier)
  return [...groups.entries()].sort(([,a],[,b])=>rank(b.tier)-rank(a.tier))
}

export function PackInspection({items, cash, scope, close, pay, returnFocusTo}:{
  items:Candidate[]; cash:number; scope:string; close:()=>void
  returnFocusTo:HTMLElement|null
  pay:(uids:string[],total:number)=>boolean
}) {
  const groups = useMemo(()=>groupByRarity(items),[items])
  const [excluded,setExcluded] = useState(new Set<string>())
  const [failed,setFailed] = useState(false)
  const selected = groups.filter(([key])=>!excluded.has(key))
  const uids = selected.flatMap(([,group])=>group.uids)
  const total = selected.reduce((sum,[,g])=>sum + g.uids.length*PACK_INSPECTION_FEES[g.tier],0)
  const all = selected.length===groups.length
  return <Modal title="一键鉴定" onClose={close} returnFocusTo={returnFocusTo}>
    <section className="pack-inspection">
      <p>检查正反面，记录全部瑕疵并给出品相估分。已鉴定的卡不重复收费。</p>
      <div className="inspection-selection">
        <label><input type="checkbox" checked={all}
          ref={input=>{if(input)input.indeterminate=!all && selected.length>0}}
          onChange={()=>setExcluded(new Set(all ? groups.map(([key])=>key) : []))}/>全选</label>
        <span>{scope}还有 {items.length} 张待鉴定</span>
      </div>
      <div className="inspection-rarities" role="group" aria-label="选择鉴定稀有度">
        {groups.map(([key,{label,tier,uids}])=>{
          const fee=PACK_INSPECTION_FEES[tier]
          return <label key={key}>
            <input type="checkbox" aria-label={label} checked={!excluded.has(key)}
              onChange={()=>setExcluded(prev=>{
                const next=new Set(prev)
                if(next.has(key)) next.delete(key)
                else next.add(key)
                return next
              })}/>
            <b>{label}</b><span>{uids.length} 张 × {money(fee)}</span><strong>{money(fee*uids.length)}</strong>
          </label>
        })}
      </div>
      <div className="inspection-total" aria-live="polite">
        <span>已选 {uids.length} 张 · 余额 {money(cash)}</span><strong>合计 {money(total)}</strong>
      </div>
      {failed&&<p role="alert">未扣费，请检查可用资金和卡牌状态。</p>}
      <button type="button" className="button primary" disabled={!uids.length || total>cash}
        onClick={()=>{if(pay(uids,total))close();else setFailed(true)}}>
        {!uids.length?'请选择稀有度':total>cash?'余额不足，还差 '+money(total-cash):'支付 '+money(total)+' 并鉴定'}
      </button>
    </section>
  </Modal>
}
