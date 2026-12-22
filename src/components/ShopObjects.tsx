import { featureUnlocked } from '../game/unlocks'
import type { ViewProps } from '../ui-types'

const tools = [
  {page:'packs',art:'packs',name:'开包时刻',caption:'开包'},
  {page:'inventory',art:'album',name:'查看收藏册',caption:'卡册'},
  {page:'grading',art:'grading',name:'卡片评级',caption:'评级',requires:'grading'},
  {page:'collectors',art:'collectors',name:'收卡委托',caption:'委托'},
  {page:'workshop',art:'workshop',name:'后台工作室',caption:'工作室',requires:'restoration'},
  {page:'business',art:'ledger',name:'经营账本',caption:'账本'},
  {page:'skills',art:'trophy',name:'成就册',caption:'成就'},
] as const

export function ShopObjects({state,navigate,blocked}:Pick<ViewProps,'state'|'navigate'> & {blocked:boolean}) {
  return <nav className="shop-objects" aria-label="店内可互动物品">
    <div className="desk-objects">
      {tools.map(tool=>'requires' in tool&&!featureUnlocked(state,tool.requires)?null:
        <button key={tool.page} type="button" className={'desk-'+tool.art} aria-label={tool.name}
          aria-haspopup="dialog" disabled={blocked} onClick={()=>navigate(tool.page)}>
          <img alt="" draggable={false} src={'/images/shop-tools/'+tool.art+(tool.art==='packs'?'.webp':'.svg')}/>
          <span>{tool.caption}</span>
        </button>)}
    </div>
  </nav>
}
