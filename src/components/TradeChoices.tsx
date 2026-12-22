import { useId, useRef, useState, type ReactNode } from 'react'
import '../styles/components/trade-choices.css'

export function TradeChoices<T extends string|number>({label,icon,className,disabled,confirmText,confirm,children}:{
  label:string; icon:ReactNode; className?:string; disabled:boolean
  confirmText:string; confirm:(value:T)=>void; children:(radio:(value:T)=>ReactNode)=>ReactNode
}){
  const id=useId()
  const popup=useRef<HTMLDivElement>(null)
  const [open,setOpen]=useState(false)
  const [choice,select]=useState<T>()
  const radio=(value:T)=><input type="radio" name={id} value={value} checked={choice===value} onChange={()=>select(value)}/>
  return <>
    <button type="button" className={className} disabled={disabled} popoverTarget={id} aria-expanded={open}>
      {icon}{label}
    </button>
    <div id={id} ref={popup} className="trade-choices" popover="auto" role="group" aria-label={label}
      onBeforeToggle={event=>{
        setOpen(event.newState==='open')
        select(undefined)
      }}
      onToggle={event=>{
        if(event.newState==='open')event.currentTarget.querySelector('input')?.focus({preventScroll:true})
      }}
      onKeyDown={event=>{
        if(event.key!=='Escape')return
        event.preventDefault()
        event.stopPropagation()
        event.currentTarget.hidePopover()
      }}>
      {open&&<>
        {children(radio)}
        <div className="trade-choice-actions">
          <button type="button" className="button secondary" popoverTarget={id} popoverTargetAction="hide">再看看</button>
          <button type="button" className="button primary" disabled={choice===undefined||disabled}
            onClick={()=>{
              popup.current?.hidePopover()
              if(choice!==undefined)confirm(choice)
            }}>{confirmText}</button>
        </div>
      </>}
    </div>
  </>
}
