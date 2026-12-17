import * as React from 'react'

export const GAME_NAME = 'PTCG：可能是假的'
export const GUIDE_LINKS = [
  { path: '/guides/start/', label: '新手开店' },
  { path: '/guides/packs/', label: '卡包图鉴' },
  { path: '/guides/odds/', label: '开包概率' },
  { path: '/guides/grading/', label: '卡片评级' },
  { path: '/guides/shops/', label: '店铺搬迁' },
] as const

// Shared by the initial HTML and the interactive title screen.
export function TitleBrand(): React.ReactElement {
  return <header className="title-brand">
    <h1><img className="title-wordmark" src="/images/ptcg.svg" alt="PTCG" width="240" height="65"/><span>：可能是假的</span></h1>
    <p>宝可梦卡牌开包与卡店经营模拟器</p>
  </header>
}

export function GuideLinks(): React.ReactElement {
  return <nav className="title-guides" aria-label="游戏攻略">
    {GUIDE_LINKS.map(({ path, label }) => <a key={path} href={path}>{label}</a>)}
  </nav>
}
