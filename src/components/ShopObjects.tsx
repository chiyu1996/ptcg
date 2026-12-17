import { featureUnlocked } from '../game/unlocks'
import type { ViewProps } from '../ui-types'

// Coordinates in the 512 × 152 room paintings. In the mall and the second
// street shop the two displays swap sides.
const rooms = [
  {packs:[4,50,79,71], shelves:[380,59,115,65]},
  {packs:[352,43,145,71], shelves:[5,54,144,65]},
  {packs:[378,42,121,70], shelves:[4,48,116,67]},
  {packs:[6,51,123,64], shelves:[357,50,141,67]},
  {packs:[4,45,106,68], shelves:[363,48,133,64]},
  {packs:[5,51,129,65], shelves:[357,49,141,65]},
  {packs:[6,50,124,64], shelves:[369,48,129,66]},
] as const

function displayArea([x,y,w,h]:readonly number[]) {
  return {left:x/512*100+'%',top:y/152*100+'%',width:w/512*100+'%',height:h/152*100+'%'}
}

const tools = [
  {page:'inventory',art:'album',name:'查看收藏册',caption:'卡册'},
  {page:'grading',art:'grading',name:'卡片评级',caption:'评级',requires:'grading'},
  {page:'workshop',art:'workshop',name:'后台工作室',caption:'工作室',requires:'staff'},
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
