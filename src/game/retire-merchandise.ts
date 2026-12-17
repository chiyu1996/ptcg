import { blendedCost } from './cost-basis'
import { recordFinance } from './accounting'
import type { GameState, LedgerEntry } from './types'

// Kept at the save boundary so old purchased/reserved stock is never discarded.
export function retireMerchandise(state: GameState): GameState {
  const packs=state.listings.filter(l=>l.kind==='product'&&state.stock[l.productId!]?.kind==='pack')
  if(packs.length){
    const stock={...state.stock}
    for(const listing of packs){
      const p=stock[listing.productId!]
      const unitCost=blendedCost(p.unitCost,p.quantity,listing.unitCost,listing.quantity)
      stock[p.id]={...p,unitCost,quantity:p.quantity+listing.quantity}
    }
    state={...state,stock,listings:state.listings.filter(l=>!packs.includes(l))}
  }
  const retired=Object.values(state.stock).filter(p=>p.kind!=='pack')
  const ids=new Set(retired.map(p=>p.id))
  const shelf=state.listings.filter(l=>l.kind==='product'&&ids.has(l.productId!))
  if(!retired.length&&!shelf.length)return state
  const refund=retired.reduce((n,p)=>n+p.quantity*p.cost,0)+shelf.reduce((n,l)=>n+l.quantity*state.stock[l.productId!].cost,0)
  const count=retired.reduce((n,p)=>n+p.quantity,0)+shelf.reduce((n,l)=>n+l.quantity,0)
  const entry:LedgerEntry={id:`retire-merchandise-${state.day}`,day:state.day,kind:'refund',amount:refund,text:`停止周边售卖，退回库存及在架周边 ${count} 件，按原进货价返还资金（不计营业额与经验）`}
  return {...state,cash:state.cash+refund,stock:Object.fromEntries(Object.entries(state.stock).filter(([,p])=>p.kind==='pack')),
    listings:state.listings.filter(l=>!shelf.some(s=>s.id===l.id)),ledger:[entry,...state.ledger].slice(0,100),finance:recordFinance(state,[entry])}
}
