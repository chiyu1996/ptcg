import { useId } from 'react'
import { ArrowLeft, X } from './PixelIcons'
import { WindowView } from './WindowHost'
import { useWindowNavigation } from '../hooks/useWindow'
import type { ReactNode } from 'react'

export function Modal({ title, children, onClose, wide = false, returnFocusTo }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean; returnFocusTo?: HTMLElement | null }) {
  const titleId=useId()
  const {canBack, closeAll} = useWindowNavigation()
  return <WindowView labelledBy={titleId} className={`modal ${wide ? 'modal-wide' : ''}`} onBack={onClose} onBackdrop={onClose} returnFocusTo={returnFocusTo}>
    <div className="modal-heading">
      {canBack && <button type="button" className="window-back" onClick={onClose}><ArrowLeft size={15}/>返回</button>}
      <h2 id={titleId}>{title}</h2>
      <button type="button" className="icon-button" aria-label="关闭视窗" title={canBack?'关闭并回到柜台':'关闭视窗'} onClick={canBack?closeAll:onClose}><X size={20} /></button>
    </div>
    <div className="modal-content">{children}</div>
  </WindowView>
}
