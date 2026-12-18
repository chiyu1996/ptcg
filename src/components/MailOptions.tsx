import {useId} from 'react'
import {postalRate,type MailSpeed} from '../game/agency-pricing'
import {money} from '../game/catalog'
import type {AgencyId} from '../game/types'
import '../styles/components/mail.css'
export function MailOptions({agency,speed,choose,pause}:{agency:AgencyId;speed:MailSpeed;choose:(s:MailSpeed)=>void;pause?:string}){
  const group=useId()
  return <div className="mail-options" role="radiogroup" aria-label={agency+' 邮寄送评'}>
    {(['slow','fast'] as const).map(s=>{
      const {fee,days}=postalRate(agency,s)
      return <label key={s} data-chosen={s===speed}>
        <input type="radio" name={group} checked={s===speed} disabled={s==='slow'&&!!pause} onChange={()=>choose(s)}/>
        <span>{s==='slow'?'慢评':'快评'} · {days} 天<b>{s==='slow'&&pause?'暂停收件':money(fee)}</b></span>
      </label>
    })}
    {agency!=='CCIC'&&agency!=='PCG'&&<small className="mail-fee-note">高价值卡返件时可能需要补差价。</small>}
  </div>
}
