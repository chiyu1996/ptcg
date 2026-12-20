import { listingValue, marketValue } from './business'
import { unlockLevel } from './progression'
import { canPlaceInCabinet, isSalePaused } from './sale-cabinet'
import { reservedShoppingUnits } from './shopping'
import { validShelfAutomation } from './staff'
import type { GameAction, GameState, OwnedCard, ShelfAutomation } from './types'

export const SHELF_STAFF_LEVEL=4
const DEFAULTS: ShelfAutomation={autoRestock:false,autoPrice:false,cardTarget:4}
export const shelfAutomationOf=(state:GameState):ShelfAutomation=>state.shelves??state.staff?.shelves??DEFAULTS
export const canStaffShelves=(state:GameState)=>unlockLevel(state)>=SHELF_STAFF_LEVEL
const safeCard=(card:OwnedCard,state:GameState)=>!card.fakeSlab&&card.grade===undefined&&card.authenticity?.assessment==='genuine'
  &&card.authenticity.counterfeit===false&&marketValue(card,state)<(state.shelfThreshold??state.staff?.highPriceThreshold??300)

/** Move only owned stock. No purchasing, opening packs, changing contracts or taking reserved cards. */
export function planShelfWork(state:GameState,id='preview'):GameState {
  if(!canStaffShelves(state))return state
  const settings=shelfAutomationOf(state)
  let listings=state.listings,cards=state.cards,changed=false,serial=0
  if(settings.autoPrice){
    listings=listings.map(l=>{
      if(l.consignment||reservedShoppingUnits(state,l.id)>0||!l.card||!safeCard(l.card,state))return l
      const price=listingValue(l,state)
      if(l.price===price)return l
      changed=true;return {...l,price}
    })
  }
  if(settings.autoRestock){
    let needed=settings.cardTarget-listings.filter(l=>l.kind==='card'&&!isSalePaused(l)).length
    const moved=new Set<string>()
    for(const card of cards){
      if(needed<=0)break
      if(!safeCard(card,state))continue
      if(!canPlaceInCabinet(state,false,listings))break
      const price=marketValue(card,state)
      listings=[...listings,{id:`shelf-${id}-${serial++}`,kind:'card',card,name:card.name,image:card.image,quantity:1,price,basePrice:price}]
      moved.add(card.uid);needed--;changed=true
    }
    if(moved.size)cards=cards.filter(card=>!moved.has(card.uid))
  }
  return changed?{...state,listings,cards}:state
}

export function merchandisingReducer(state:GameState,action:GameAction):GameState|undefined {
  if(action.type!=='SET_STAFF_THRESHOLD'&&action.type!=='SET_SHELF_AUTOMATION'&&action.type!=='STAFF_STOCK_SHELVES')return
  if(!action.id||state.processed.includes(action.id)||!canStaffShelves(state))return state
  let next:GameState
  if(action.type==='SET_STAFF_THRESHOLD'){
    if(!Number.isSafeInteger(action.amount)||action.amount<1||action.amount>1_000_000||action.amount===(state.shelfThreshold??300))return state
    next={...state,shelfThreshold:action.amount}
  }else if(action.type==='SET_SHELF_AUTOMATION'){
    if(!validShelfAutomation(action.settings))return state
    const current=shelfAutomationOf(state)
    if((Object.keys(current) as (keyof ShelfAutomation)[]).every(key=>current[key]===action.settings[key]))return state
    next={...state,shelves:{...action.settings}}
  }else next=planShelfWork(state,action.id)
  return next===state?state:{...next,processed:[...state.processed,action.id].slice(-500)}
}
