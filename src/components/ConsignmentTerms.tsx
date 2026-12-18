import { money } from '../game/catalog'
import { consignmentSettlement } from '../game/consignment'
import type { Listing } from '../game/types'
import '../styles/components/consignment-terms.css'

export function ConsignmentTerms({listing,price}:{listing:Listing;price:number}) {
  const terms=consignmentSettlement(listing,price)
  const valid=Number.isSafeInteger(price)&&price>=terms.basePrice&&price<=1_000_000
  return <div className="consignment-terms" aria-label="寄售分账预览">
    <div><span>寄售基准</span><b>{money(terms.basePrice)}</b></div>
    {valid?<><div><span>佣金 {Number(((listing.consignment?.commission??0)*100).toFixed(6))}%</span><b>{money(terms.commission)}</b></div><div className="consignment-profit"><span>店铺可赚</span><strong>{money(terms.shopIncome)}</strong></div><small>成交后结给委托人 {money(terms.ownerPayout)}</small></>:<small>售价不能低于约定的寄售基准。</small>}
  </div>
}
