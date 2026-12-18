import { useId, useState } from 'react'
import { queryCertificate, certificateNumber } from '../game/industry'
import type { GameState, OwnedCard } from '../game/types'
import '../styles/components/certificate-lookup.css'

export function CertificateLookup({state,card}:{state:GameState;card?:OwnedCard}){
  const id=useId()
  const [number,setNumber]=useState(()=>card?certificateNumber(card)??'':'')
  const [checked,setChecked]=useState<string>()
  const result=checked?queryCertificate(state,checked):undefined
  return <form className="certificate-lookup" onSubmit={event=>{event.preventDefault();if(number.trim())setChecked(number.trim())}}>
    <label htmlFor={id}>证书编号</label>
    <div><input id={id} spellCheck={false} autoComplete="off" maxLength={35} value={number} onChange={event=>{setNumber(event.target.value);setChecked(undefined)}}/>
      <button type="submit" disabled={!number.trim()}>查号</button></div>
    {result?<output data-result={result} aria-live="polite">{result}</output>:null}
  </form>
}
