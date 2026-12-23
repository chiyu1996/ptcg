import { useState } from 'react'
import type { CounterCustomer } from '../game/types'

/** Bind edits to the actual card, even when an empty counter is restocked mid-visit. */
export function useCounterBid(guest?: CounterCustomer) {
  const key=JSON.stringify([guest?.id,guest?.itemIndex,guest?.listingId,guest?.offerId])
  const [draft,setDraft]=useState<{key:string;text:string}>()
  const text=guest?.finalOffer ? String(guest.offer) : draft?.key===key ? draft.text : String(guest?.playerOffer ?? guest?.offer ?? 1)
  const bid=text.trim()===''?Number.NaN:Number(text)
  return [bid,(price:number|string)=>setDraft({key,text:String(price)}),text] as const
}
