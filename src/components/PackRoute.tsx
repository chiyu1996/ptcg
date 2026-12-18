import { LockKeyhole } from './PixelIcons'
import { PackArt } from './PackArt'
import { money } from '../game/catalog'
import { CURATED_PACKS, packProgressionOf } from '../game/pack-catalog'
import type { ViewProps } from '../ui-types'
import '../styles/components/pack-route.css'

export function PackRoute({ p }: { p: ViewProps }) {
  const progress = packProgressionOf(p.state)
  return <section className="pack-route" aria-label="卡包解锁路线">
    <ol className="pack-route-track">
      {CURATED_PACKS.map((pack, i) => {
        const unlocked = i < progress.unlocked
        const current = p.setId.toUpperCase() === pack.id.toUpperCase()
        const isNext = i === progress.unlocked
        const held = !unlocked && (p.state.stock['pack:ja:'+pack.id]?.quantity??0)>0
        return <li key={pack.id}>
          <button type="button" className={`pack-route-stop ${current ? 'selected' : ''} ${unlocked ? 'unlocked' : isNext ? 'next' : 'locked'}`} aria-pressed={current} aria-label={`${pack.name}，每盒 ${money(pack.cost*20)}，${unlocked ? '已解锁' : held ? '现货可开，订货未解锁' : `升级费用 ${money(pack.unlockCost)}`}`} onClick={() => p.selectSet(pack.id)}>
            <span className="pack-route-icon" aria-hidden="true"><PackArt setId={pack.id} name={pack.name}/>{!unlocked && !held && <i><LockKeyhole size={10}/></i>}</span>
            <strong>{pack.name}</strong>
            <span className="pack-route-price">{held?'现货可开':pack.id} · {money(pack.cost*20)} / 盒</span>
          </button>
        </li>
      })}
    </ol>
  </section>
}
