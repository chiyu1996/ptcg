import { useState } from 'react'
import type { CounterCustomer } from '../game/types'

/** Bind edits to the actual card, even when an empty counter is restocked mid-visit. */
export function useCounterBid(guest?: CounterCustomer) {
  const key=JSON.stringify([guest?.id,guest?.itemIndex,guest?.listingId,guest?.offerId])
  const [draft,setDraft]=useState<{key:string;price:number}>()
  const bid=guest?.finalOffer ? guest.offer : draft?.key===key ? draft.price : guest?.playerOffer ?? guest?.offer ?? 1
  return [bid,(price:number)=>setDraft({key,price})] as const
}
