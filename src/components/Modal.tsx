import { useEffect, useId, useRef } from 'react'
import { X } from './PixelIcons'
import type { ReactNode } from 'react'

export function Modal({ title, children, onClose, wide = false, returnFocusTo }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean; returnFocusTo?: HTMLElement | null }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId=useId()
  useEffect(() => {
    const d = dialog.current!
    const opener=returnFocusTo??(document.activeElement instanceof HTMLElement?document.activeElement:null)
    d.showModal()
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { d.close(); document.body.style.overflow = previous; requestAnimationFrame(()=>{if(opener?.isConnected)opener.focus({preventScroll:true})}) }
  }, [])
  return <dialog ref={dialog} aria-labelledby={titleId} className={`modal ${wide ? 'modal-wide' : ''}`} onCancel={e => { e.preventDefault(); e.stopPropagation(); onClose() }} onClick={e => { if (e.target === e.currentTarget) onClose() }}>
    <div className="modal-heading"><h2 id={titleId}>{title}</h2><button className="icon-button" aria-label="关闭视窗" onClick={onClose}><X size={20} /></button></div>
    <div className="modal-content">{children}</div>
  </dialog>
}
