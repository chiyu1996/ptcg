import { achievementProgress, badges } from '../game/achievements'
import type { GameState } from '../game/types'

export function AchievementLedger({state}:{state:GameState}) {
  const progress=achievementProgress(state)
  const total=Object.keys(progress.unlocked).length
  return <section className="achievement-book" aria-label="全部成就">
    <header>
      <img src="/images/shop-tools/trophy.svg" alt=""/>
      <h3>已达成 <strong>{total} / {badges.length}</strong></h3>
      <progress aria-label="成就总进度" max={badges.length} value={total}/>
    </header>
    <ul className="achievement-list">
      {badges.map(b=>{
        const earned=progress.unlocked[b.id]
        const current=progress[b.metric]
        const amount=b.metric==='bestSale'||b.metric==='turnover'
          ? '¥'+current.toLocaleString('zh-CN')
          : current+' / '+b.target
        return <li key={b.id} data-earned={!!earned}>
          <span className="achievement-star" aria-hidden="true">{earned?'★':'☆'}</span>
          <b>{b.name}</b>
          <span className="achievement-hint">{b.hint}</span>
          {earned?<strong className="achievement-status">第 {earned} 天达成</strong>:
            <span className="achievement-status">
              {amount}
              <progress aria-label={b.name} max={b.target} value={Math.min(current,b.target)}/>
            </span>}
        </li>
      })}
    </ul>
  </section>
}
