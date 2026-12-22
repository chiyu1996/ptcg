import { useId, type ReactNode } from 'react'
import { WindowView } from './WindowHost'
import type { GameState, Page } from '../game/types'

type NotebookPage = Exclude<Page,'operations'>
const LABELS: Record<NotebookPage,string> = {
  shop:'PTCG：可能是假的',skills:'成就册',packs:'开包时刻',inventory:'我的收藏册',
  catalog:'宝可梦卡牌图鉴',grading:'评级委托',business:'经营账本',collectors:'收卡委托',
  workshop:'后台工作室',journey:'店铺与登顶主线',
}
type Room = NotebookPage | 'encyclopedia'

export function GamePage({title,scene,back,hasSubpage,children}:{title:string;scene:Room;state:GameState;back:()=>void;hasSubpage?:boolean;children:ReactNode}) {
  return <WindowView className="game-panel in-notebook standalone-game-page" data={{roomArt:scene}}
    labelledBy={useId()} title={title} hasSubpage={hasSubpage} closeLabel={scene==='encyclopedia'?'关闭百科':'关闭'+title}
    onBack={back} onBackdrop={back}>
    <div className={`game-scene scene-${scene}`} data-game-scene={scene}><div className="scene-wall" aria-hidden="true"><i/><i/><i/></div><div className="scene-workspace">{children}</div></div>
  </WindowView>
}

export function GameNotebook({page,navigate,state,children}:{page:NotebookPage;navigate:(page:Page)=>void;state:GameState;children:ReactNode}) {
  return page==='shop'?null:<GamePage title={LABELS[page]} scene={page} state={state} back={()=>navigate('shop')}>{children}</GamePage>
}
