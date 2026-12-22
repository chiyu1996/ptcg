import { useId } from 'react'
import { WindowView } from './WindowHost'
import type { ReactNode } from 'react'

export function Modal({ title, children, onClose, wide = false, returnFocusTo }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean; returnFocusTo?: HTMLElement | null }) {
  const titleId=useId()
  return <WindowView title={title} labelledBy={titleId} className={`modal ${wide ? 'modal-wide' : ''}`} onBack={onClose} onBackdrop={onClose} returnFocusTo={returnFocusTo}>
    <div className="modal-content">{children}</div>
  </WindowView>
}
