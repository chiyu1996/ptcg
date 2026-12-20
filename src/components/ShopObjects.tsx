import { featureUnlocked } from '../game/unlocks'
import type { ViewProps } from '../ui-types'

// [left, top, width, height] as percentages of the painting. The framed
// cards open the shelves. The collectible on the opposite side opens packs.
const rooms = [
  {packs:[11,39,12,32], shelves:[59.5,24,23,40]},
  {packs:[78,38,13,29], shelves:[6.5,20,23,42]},
  {packs:[78,48,16,31], shelves:[12,31,22,43]},
  {packs:[17,39,11,34], shelves:[68,26,23,37]},
  {packs:[12,39,11,34], shelves:[66.5,15,23,43]},
  {packs:[10,46,12,29], shelves:[75,20,21,40]},
  {packs:[6,27,17,46], shelves:[78,23,17,46]},
] as const

function displayArea([x,y,w,h]:readonly number[]) {
  return {left:x+'%',top:y+'%',width:w+'%',height:h+'%'}
}

const tools = [
  {page:'inventory',art:'album',name:'查看收藏册',caption:'卡册'},
  {page:'grading',art:'grading',name:'卡片评级',caption:'评级',requires:'grading'},
  {page:'workshop',art:'workshop',name:'后台工作室',caption:'工作室',requires:'restoration'},
  {page:'business',art:'ledger',name:'经营账本',caption:'账本'},
  {page:'skills',art:'trophy',name:'技能与成就',caption:'技能成就'},
] as const

export function ShopObjects({tier,state,navigate,blocked}:Pick<ViewProps,'state'|'navigate'> & {tier:number;blocked:boolean}) {
  const room=rooms[tier-1]??rooms[0]
  return <nav className="shop-objects" aria-label="店内可互动物品">
    <div className="room-displays">
      <button type="button" aria-label="开包时刻" aria-haspopup="dialog" style={displayArea(room.packs)}
        disabled={blocked} onClick={()=>navigate('packs')}><span>开包</span></button>
      <button type="button" aria-label="店内货架" aria-haspopup="dialog" style={displayArea(room.shelves)}
        disabled={blocked} onClick={()=>navigate('shelves')}><span>货架</span></button>
    </div>
    <div className="desk-objects">
      {tools.map(tool=>'requires' in tool&&!featureUnlocked(state,tool.requires)?null:
        <button key={tool.page} type="button" className={'desk-'+tool.art} aria-label={tool.name}
          aria-haspopup="dialog" disabled={blocked} onClick={()=>navigate(tool.page)}>
          <img alt="" draggable={false} src={'/images/shop-tools/'+tool.art+'.svg'}/>
          <span>{tool.caption}</span>
        </button>)}
    </div>
  </nav>
}
