import { money } from '../game/catalog'
import type { GameState, Page } from '../game/types'
import { FEATURE_LEVELS, pageUnlocked } from '../game/unlocks'
import { ArrowLeft, BadgeCheck, BookOpen, Coins, LibraryBig, LockKeyhole, PackageOpen, ReceiptText, Settings2, ShieldCheck, Store, Wrench, X } from './PixelIcons'

export type Room = Exclude<Page, 'shop' | 'catalog' | 'operations'> | 'settings'
export type Desk = {
  state: GameState
  room?: Room
  select: (next: Room) => void
  locked: boolean
}

const tabs = [
  ['inventory','收藏册',BookOpen], ['packs','开包',PackageOpen], ['grading','评级',ShieldCheck],
  ['workshop','工作室',Wrench], ['collectors','收卡委托',LibraryBig], ['business','账本',ReceiptText],
  ['skills','成就',BadgeCheck], ['journey','店铺',Store], ['settings','设置',Settings2],
] as const satisfies readonly (readonly [Room, string, typeof Store])[]

type HeaderProps = {
  desk?: Desk
  title: string
  titleId: string
  back?: () => void
  close: () => void
  closeLabel?: string
}

export function WindowHeader({desk,title,titleId,back,close,closeLabel}: HeaderProps) {
  return <div className="desk-frame">
    <header className="desk-heading">
      {back && <button type="button" className="window-back" onClick={back}><ArrowLeft size={15}/>返回</button>}
      <h2 id={titleId}>{title}</h2>
      <span className="room-panorama" aria-hidden="true"/>
      {desk && <>
        <span className="page-day">第 {desk.state.day} 天 · {desk.state.businessClosedDay===desk.state.day?'夜间':'营业'}</span>
        <strong className="scene-cash"><Coins size={17}/>{money(desk.state.cash)}</strong>
      </>}
      <button type="button" className="icon-button panel-close" aria-label={closeLabel??'关闭视窗'} title={desk?'关闭并回到柜台':'关闭视窗'} onClick={close}><X size={18}/></button>
    </header>
    {desk && <nav className="desk-tabs" aria-label="店务导航">
      {tabs.map(([id,label,Icon])=>{
        const locked=id!=='settings'&&!pageUnlocked(desk.state,id)
        const level=id==='grading'?FEATURE_LEVELS.grading:FEATURE_LEVELS.restoration
        return <button type="button" key={id} data-room={id} aria-current={desk.room===id?'page':undefined}
          disabled={locked||desk.locked} onClick={()=>desk.select(id)}>
          {locked?<LockKeyhole size={16}/>:<Icon size={18}/>}{label}{locked&&<small>Lv.{level}</small>}
        </button>
      })}
    </nav>}
  </div>
}
