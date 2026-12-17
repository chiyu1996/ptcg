import { useState } from 'react'
import { Modal } from './Modal'
import { ProductArt } from './ProductArt'
import { money, packProduct } from '../game/catalog'
import { canBuyPack, CURATED_PACKS, curatedSet } from '../game/pack-catalog'
import { displaySetName } from '../lib/locale'
import type { ViewProps } from '../ui-types'

export function PackSupply({p,onClose}:{p:ViewProps;onClose:()=>void}) {
  const [tab,setTab]=useState<'stock'|'wholesale'>('stock')
  const stock=Object.values(p.state.stock).filter(s=>s.kind==='pack')
  const wholesale=CURATED_PACKS.map(pack=>packProduct(p.sets.find(s=>s.id===pack.id&&s.language==='ja')??curatedSet(pack,'ja')))
  return <Modal title="封包仓库与进货" onClose={onClose} wide>
    <nav className="supply-tabs" aria-label="封包补货方式"><button className="button secondary" aria-pressed={tab==='stock'} onClick={()=>setTab('stock')}>库存</button><button className="button secondary" aria-pressed={tab==='wholesale'} onClick={()=>setTab('wholesale')}>批发进货</button></nav>
    <div className="supply-crates">{(tab === 'stock' ? stock : wholesale).map(s => {
      const quantity = p.state.stock[s.id]?.quantity ?? 0
      const language = s.language && { ja: '日文', 'zh-tw': '繁中' }[s.language]
      const label = [s.setId, language].filter(Boolean).join(' · ')
      const buyable = canBuyPack(p.state, s)
      return <article className="supply-crate" key={s.id}>
        <ProductArt kind="pack" productId={s.id} setId={s.setId} language={s.language} image={s.image}/>
        <div>
          {label && <small>{label}</small>}
          <h3>{displaySetName(s.name)}</h3>
          <p>仓库 <b>{quantity}</b> 包{tab === 'wholesale' && <> · 进货 {money(s.cost*20)} / 盒</>}</p>
          <button className="button primary" disabled={tab === 'stock' ? !quantity||!s.setId||s.language!=='ja' : !buyable} onClick={() => tab === 'stock' ? (onClose(),p.selectSet(s.setId!),p.navigate('packs')) : p.buy(s)}>
            {tab === 'stock' ? '去开包' : buyable ? '进货' : '尚未解锁'}
          </button>
        </div>
      </article>
    })}</div>
    {!stock.length&&tab==='stock'?<p className="scene-small-note">暂无库存</p>:null}
  </Modal>
}
