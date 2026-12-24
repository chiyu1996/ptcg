import { useId, useState } from 'react'
import { certificateNumber, certificateRecord } from '../game/industry'
import type { GameState, OwnedCard } from '../game/types'
import { displayName, displaySetName } from '../lib/locale'
import { CardImage } from './CardImage'
import '../styles/components/certificate-lookup.css'

export function CertificateLookup({state,card}:{state:GameState;card?:OwnedCard}){
  const id=useId()
  const [number,setNumber]=useState(()=>card?certificateNumber(card)??'':'')
  const [checked,setChecked]=useState<string>()
  const record=checked?certificateRecord(state,checked):undefined
  const result=!checked?undefined:!record?'无记录':record.revokesDay!==undefined&&record.revokesDay<=state.day?'已注销':'有效'
  const print=record?.details
  const submit=()=>{if(number.trim())setChecked(number.trim())}
  return <div className="certificate-lookup">
    <label htmlFor={id}>证书编号</label>
    <div><input id={id} spellCheck={false} autoComplete="off" maxLength={35} value={number} onChange={event=>{setNumber(event.target.value);setChecked(undefined)}} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();submit()}}}/>
      <button type="button" onClick={submit} disabled={!number.trim()}>查号</button></div>
    {result?<output data-result={result} aria-live="polite">
      <strong>{result}</strong>
      {print?<span className="certificate-print">
        <CardImage src={print.image} name={displayName(print.name,print.language)} eager/>
        <span>
          <b>{displayName(print.name,print.language)}</b>
          <small>{displaySetName(print.setName)} · {print.setId} #{print.localId}</small>
          {print.number&&print.number!==print.localId?<small>印刷编号 {print.number}</small>:null}
          <small>{print.language==='ja'?'日版':'繁中'} · {print.agency} {print.grade} 分</small>
        </span>
      </span>:record?<small> · 旧档未留存卡片资料</small>:null}
    </output>:null}
  </div>
}
