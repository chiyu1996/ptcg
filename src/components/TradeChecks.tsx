import { useId, useRef, useState, type ReactNode, type RefObject } from 'react'
import '../styles/components/trade-choices.css'

export function TradeChecks<T extends string|number>({label,icon,className,disabled,confirmText,confirm,children,popupRef,triggerRef,onOpenChange}:{
  label:string; icon:ReactNode; className?:string; disabled:boolean
  confirmText:string; confirm:(values:T[])=>void; children:(checkbox:(value:T)=>ReactNode)=>ReactNode
  popupRef?:RefObject<HTMLDivElement|null>; triggerRef?:RefObject<HTMLButtonElement|null>; onOpenChange?:(open:boolean)=>void
}){
  const id=useId()
  const own=useRef<HTMLDivElement>(null),popup=popupRef??own
  const [open,setOpen]=useState(false)
  const [choices,select]=useState<T[]>([])
  const checkbox=(value:T)=><input type="checkbox" value={value} checked={choices.includes(value)}
    onChange={()=>select(current=>current.includes(value)?current.filter(choice=>choice!==value):[...current,value])}/>
  return <>
    <button ref={triggerRef} type="button" className={className} disabled={disabled} popoverTarget={id} aria-expanded={open}>
      {icon}{label}
    </button>
    <div id={id} ref={popup} className="trade-choices" popover="auto" role="group" aria-label={label}
      onBeforeToggle={event=>{
        setOpen(event.newState==='open')
        onOpenChange?.(event.newState==='open')
        select([])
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
        {children(checkbox)}
        <div className="trade-choice-actions">
          <button type="button" className="button secondary" popoverTarget={id} popoverTargetAction="hide">再看看</button>
          <button type="button" className="button primary" disabled={choices.length===0||disabled}
            onClick={()=>{
              const selected=choices
              popup.current?.hidePopover()
              if(selected.length)confirm(selected)
            }}>{confirmText}</button>
        </div>
      </>}
    </div>
  </>
}
