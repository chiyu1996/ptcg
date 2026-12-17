export interface LensPoint { x: number; y: number }
export interface LensSize { width: number; height: number }
export type FaceCorners = [LensPoint, LensPoint, LensPoint, LensPoint]

/** Perspective projection of the physical card from its four measured corners. */
export function projectCardFace([tl,tr,br,bl]: FaceCorners, width:number, height:number) {
  const dx1=tr.x-br.x, dx2=bl.x-br.x, dx3=tl.x-tr.x+br.x-bl.x
  const dy1=tr.y-br.y, dy2=bl.y-br.y, dy3=tl.y-tr.y+br.y-bl.y
  const det=dx1*dy2-dx2*dy1
  if(Math.abs(det)<.01||!width||!height)return
  const g=(dx3*dy2-dx2*dy3)/det, h=(dx1*dy3-dx3*dy1)/det
  const a=tr.x*(1+g)-tl.x, b=bl.x*(1+h)-tl.x
  const d=tr.y*(1+g)-tl.y, e=bl.y*(1+h)-tl.y
  return {
    transform:`matrix3d(${[a/width,d/width,0,g/width,b/height,e/height,0,h/height,0,0,1,0,tl.x,tl.y,0,1].join(',')})`,
    point(x:number,y:number):LensPoint {
      const divisor=g*x+h*y+1
      return {x:(a*x+b*y+tl.x)/divisor,y:(d*x+e*y+tl.y)/divisor}
    },
  }
}

/** Include the exact outer border, with a few pixels of pointer tolerance. */
export function cardSample(corners: FaceCorners, p:LensPoint):LensPoint|undefined {
  let positive=false, negative=false, nearest=p, distance=Infinity
  for(let i=0;i<4;i++){
    const a=corners[i], b=corners[(i+1)%4], dx=b.x-a.x, dy=b.y-a.y
    const t=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1),0,1)
    const edge={x:a.x+t*dx,y:a.y+t*dy}
    const gap=Math.hypot(edge.x-p.x,edge.y-p.y)
    if(gap<distance){distance=gap;nearest=edge}
    const cross=dx*(p.y-a.y)-dy*(p.x-a.x)
    positive ||= cross>.001; negative ||= cross<-.001
  }
  if(!positive||!negative)return p
  return distance<=4?nearest:undefined
}

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))

export function lensGeometry(size: LensSize, point: LensPoint, zoom: number) {
  const diameter = size.width < 280 ? 124 : 154
  const radius = diameter / 2
  const innerRadius = radius - 2
  const targetX = clamp(point.x, 0, 1), targetY = clamp(point.y, 0, 1)
  // Keep the actual target centered even at the edge. Sampling beyond the
  // artwork exposes the mat, so every corner can be inspected without a crop.
  const sampleX = targetX * size.width
  const sampleY = targetY * size.height
  const contentX = innerRadius - sampleX * zoom, contentY = innerRadius - sampleY * zoom
  return {
    diameter, targetX, targetY,
    sampleX: sampleX / size.width, sampleY: sampleY / size.height,
    left: clamp(targetX * size.width - radius, 0, size.width - diameter),
    top: clamp(targetY * size.height - radius, 0, size.height - diameter),
    contentX, contentY,
    reticleX: innerRadius + (targetX * size.width - sampleX) * zoom,
    reticleY: innerRadius + (targetY * size.height - sampleY) * zoom,
  }
}
