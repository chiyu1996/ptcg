import { useLayoutEffect, useId, useRef, type ReactNode } from 'react'
import { X, BookOpen, Coins, Gavel, LibraryBig, PackageOpen, ReceiptText, ShieldCheck, Store, TrendingUp, Wrench } from './PixelIcons'
import { money } from '../game/catalog'
import type { GameState, Page } from '../game/types'

const LABELS:Record<Page,string>={shop:'PTCG：可能是假的',skills:'技能与成就',packs:'开包时刻',inventory:'我的收藏册',shelves:'店内货架',catalog:'宝可梦卡牌图鉴',grading:'评级委托',operations:'小店后街',business:'经营账本',workshop:'后台工作室',journey:'店铺与登顶主线'}
type Room = Page | 'encyclopedia'
const ROOM_ICONS: Record<Room,typeof Store> = {encyclopedia:BookOpen,shop:Store,skills:BookOpen,packs:PackageOpen,inventory:BookOpen,shelves:LibraryBig,catalog:BookOpen,grading:ShieldCheck,operations:Gavel,business:ReceiptText,workshop:Wrench,journey:TrendingUp}

export function GamePage({title,scene,state,back,children}:{title:string;scene:Room;state:GameState;back:()=>void;children:ReactNode}) {
  const titleId=useId()
  const RoomIcon=ROOM_ICONS[scene]
  const panel=useRef<HTMLDialogElement>(null)
  useLayoutEffect(()=>{
    const dialog=panel.current!
    dialog.showModal()
    return ()=>dialog.close()
  },[])
  return <dialog ref={panel} className="game-panel in-notebook standalone-game-page" data-room-art={scene} aria-labelledby={titleId}
    onCancel={event=>{event.preventDefault();event.stopPropagation();back()}}
    onClick={event=>{
      if(event.target!==event.currentTarget)return
      const {left,right,top,bottom}=event.currentTarget.getBoundingClientRect()
      if(event.clientX<left||event.clientX>right||event.clientY<top||event.clientY>bottom)back()
    }}>
    <header className="game-panel-heading">
      <h2 id={titleId}><RoomIcon size={22}/>{title}</h2>
      <span className="room-panorama" aria-hidden="true"/>
      <span className="page-day">第 {state.day} 天 · {state.businessClosedDay===state.day?'夜间':'营业'}</span>
      <span className="scene-cash"><Coins size={16}/>{money(state.cash)}</span>
      <button className="panel-close" aria-label={scene==='encyclopedia'?'关闭百科':`关闭${title}`} onClick={back}><X size={17}/></button>
    </header>
    <div className={`game-scene scene-${scene}`} data-game-scene={scene}><div className="scene-wall" aria-hidden="true"><i/><i/><i/></div><div className="scene-workspace">{children}</div></div>
  </dialog>
}

export function GameNotebook({page,navigate,state,children}:{page:Page;navigate:(page:Page)=>void;state:GameState;children:ReactNode}) {
  return page==='shop'?null:<GamePage title={LABELS[page]} scene={page} state={state} back={()=>navigate('shop')}>{children}</GamePage>
}
