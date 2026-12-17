import type { RefObject } from 'react'
import type { Card, CardCondition, CardFace } from '../game/types'
import { CardSurface } from './ConditionCard'

interface LoupeProps {
  card: Card & { uid?: string }
  condition: CardCondition
  glass: RefObject<HTMLDivElement | null>
  projection: RefObject<HTMLDivElement | null>
  artwork: RefObject<HTMLDivElement | null>
  markers?:string[]
  zoom: number
}

/** Draw a flat copy of the visible surface. Its four corners receive the
 * physical face's measured perspective transform, even on the reverse side. */
export function InspectionLoupe({card,condition,glass,projection,artwork,zoom,markers}:LoupeProps) {
  return <div className="inspection-lens inspection-3d-lens" ref={glass} hidden aria-hidden="true">
    <div className="inspection-3d-glass">
      <div className="loupe-sampling-plane" ref={projection}>
        <div className="loupe-artwork" ref={artwork}>
          {(['front','back'] as CardFace[]).map(face=><div key={face} data-loupe-art={face}>
            <CardSurface card={card} condition={condition} face={face} markers={markers} highResolution/>
          </div>)}
        </div>
      </div>
    </div>
    <span className="inspection-3d-crosshair"/><span className="lens-magnification">{zoom}×</span>
  </div>
}
