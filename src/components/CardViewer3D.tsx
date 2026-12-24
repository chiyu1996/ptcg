import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import type { Card, CardCondition, CardFace, OwnedCard } from '../game/types'
import { dragCardRotation, presetCardRotation, visibleCardFace, type CardRotation } from '../lib/card-rotation'
import { cardSample, lensGeometry, projectCardFace, type FaceCorners, type LensPoint } from '../lib/inspection-lens'
import { GradedCase } from './GradedCase'
import { CardSurface } from './ConditionCard'
import { CardSheen } from './CardSheen'
import { InspectionLoupe } from './InspectionLoupe'

interface ViewerProps {
  card: (Card & {uid?:never}) | OwnedCard
  condition: CardCondition
  focusMark?:{id:string}
  marks?:string[]
  lensEnabled?: boolean
  onInspectFace?: (face: CardFace) => void
  onDiscoverDefects?: (ids: string[]) => void
}
const corners = [[0,0],[100,0],[100,100],[0,100]] as const

export function CardViewer3D({card,condition,marks,focusMark,lensEnabled=true,onInspectFace,onDiscoverDefects}:ViewerProps) {
  const scene=useRef<HTMLDivElement>(null), solid=useRef<HTMLDivElement>(null)
  const glass=useRef<HTMLDivElement>(null), projection=useRef<HTMLDivElement>(null), artwork=useRef<HTMLDivElement>(null)
  const [face,setFace]=useState<CardFace>('front'), [zoom,setZoom]=useState(3)
  const pose=useRef<CardRotation>({x:-8,y:-18}), lastFace=useRef<CardFace>('front')
  const sample=useRef<LensPoint|undefined>(undefined), scan=useRef(false), frame=useRef<number|null>(null)
  const bounds=useRef<DOMRect|undefined>(undefined), dirty=useRef(true)
  const geometry=useRef<{quad:FaceCorners;map:NonNullable<ReturnType<typeof projectCardFace>>}|undefined>(undefined)
  const pointer=useRef<{id:number;x:number;y:number;start:CardRotation;moved:boolean}|undefined>(undefined)
  const reported=useRef(new Set<string>()), seenFaces=useRef(new Set<CardFace>())
  const live=useRef({condition,lensEnabled,onInspectFace,onDiscoverDefects,zoom})
  useLayoutEffect(()=>{live.current={condition,lensEnabled,onInspectFace,onDiscoverDefects,zoom}})

  const paint=useCallback(()=>{
    frame.current=null
    const stage=scene.current, model=solid.current, lens=glass.current
    if(!stage||!model||!lens||!artwork.current||!projection.current)return
    const {x,y}=pose.current, side=visibleCardFace(pose.current)
    const config=live.current, deliberate=scan.current
    scan.current=false
    if(dirty.current){
      model.style.transform=`rotateX(${x}deg) rotateY(${y}deg)`
      model.style.setProperty('--light-x',`${50+Math.sin(y*Math.PI/180)*40}%`)
      model.style.setProperty('--light-y',`${50+x*.5}%`)
      model.dataset.visibleFace=side;model.dataset.pitch=String(x);model.dataset.yaw=String(y)
      const rect=stage.getBoundingClientRect()
      bounds.current=rect
      const physical=model.querySelector<HTMLElement>('.card-3d-'+side)!
      const quad=Array.from(physical.querySelectorAll('.card-corner-anchor'),node=>{
        const p=node.getBoundingClientRect()
        return {x:p.left-rect.left,y:p.top-rect.top}
      }) as FaceCorners
      const width=physical.offsetWidth, height=physical.offsetHeight
      const map=projectCardFace(quad,width,height)
      geometry.current=map?{quad,map}:undefined
      if(map){
        artwork.current.style.width=width+'px';artwork.current.style.height=height+'px'
        artwork.current.style.transform=map.transform
      }
      dirty.current=false
      if(lastFace.current!==side){
        lastFace.current=side;setFace(side)
      }
    }
    const surface=geometry.current, rect=bounds.current, cursor=sample.current
    const point=surface&&rect&&cursor?cardSample(surface.quad,{x:cursor.x-rect.left,y:cursor.y-rect.top}):undefined
    if(!config.lensEnabled||!surface||!rect||!point){lens.hidden=true;return}
    const g=lensGeometry(rect,{x:point.x/rect.width,y:point.y/rect.height},config.zoom)
    lens.hidden=false
    lens.dataset.face=side;lens.dataset.zoom=String(config.zoom)
    lens.style.width=g.diameter+'px';lens.style.height=g.diameter+'px'
    lens.style.transform=`translate(${g.left}px,${g.top}px)`
    projection.current.style.transform=`translate(${g.contentX}px,${g.contentY}px) scale(${config.zoom})`
    if(!deliberate)return
    const newFace=!seenFaces.current.has(side)
    if(newFace){
      seenFaces.current.add(side);config.onInspectFace?.(side)
    }
    const radius=(g.diameter/2-3)/config.zoom
    const found:string[]=[]
    for(const defect of config.condition.defects){
      if(defect.face!==side||reported.current.has(defect.id))continue
      const hit=surface.map.point(defect.x/100,defect.y/100)
      if(Math.hypot(hit.x-point.x,hit.y-point.y)>radius)continue
      reported.current.add(defect.id);found.push(defect.id)
    }
    // An empty report means both faces were examined without seeing a mark.
    if(found.length || (newFace && seenFaces.current.size===2 && !reported.current.size))
      config.onDiscoverDefects?.(found)
  },[])
  const schedule=useCallback(()=>{if(frame.current===null)frame.current=requestAnimationFrame(paint)},[paint])
  const hideLens=()=>{sample.current=undefined;scan.current=false;schedule()}
  const turnTo=(next:CardRotation)=>{pose.current=next;dirty.current=true;hideLens()}
  useLayoutEffect(()=>{
    if(!focusMark)return
    const mark=live.current.condition.defects.find(d=>d.id===focusMark.id)
    if(!mark)return
    pose.current=presetCardRotation(mark.face)
    dirty.current=true;scan.current=false
    if(frame.current!==null)cancelAnimationFrame(frame.current)
    paint()
    const p=geometry.current?.map.point(mark.x/100,mark.y/100)
    const r=bounds.current
    if(p&&r){sample.current={x:r.left+p.x,y:r.top+p.y};schedule()}
  },[focusMark,paint,schedule])
  const adjustZoom=(amount:number)=>setZoom(n=>Math.max(2,Math.min(5,n+amount)))
  const zoomFromButton=(amount:number)=>{
    if(lensEnabled&&!sample.current&&geometry.current&&bounds.current){
      const center=geometry.current.map.point(.5,.5),rect=bounds.current
      sample.current={x:rect.left+center.x,y:rect.top+center.y};scan.current=true
    }
    adjustZoom(amount);schedule()
  }
  useLayoutEffect(()=>{
    const stage=scene.current!
    const measure=()=>{dirty.current=true;scan.current=false;schedule()}
    const wheel=(e:WheelEvent)=>{
      if(!live.current.lensEnabled||!sample.current||glass.current?.hidden||!e.deltaY)return
      e.preventDefault();adjustZoom(e.deltaY<0?.5:-.5)
    }
    const observer=new ResizeObserver(measure)
    observer.observe(stage);document.addEventListener('scroll',measure,true)
    stage.addEventListener('wheel',wheel,{passive:false});measure()
    return ()=>{
      observer.disconnect();document.removeEventListener('scroll',measure,true)
      stage.removeEventListener('wheel',wheel)
      if(frame.current!==null)cancelAnimationFrame(frame.current)
      frame.current=null
    }
  },[schedule])
  useLayoutEffect(()=>{
    reported.current.clear();seenFaces.current.clear()
    pose.current={x:-8,y:-18};dirty.current=true;sample.current=undefined;scan.current=false;schedule()
  },[card.uid,card.id,schedule])
  useLayoutEffect(()=>{schedule()},[lensEnabled,zoom,schedule])
  const release=(id:number,inspect=false)=>{
    if(pointer.current?.id!==id)return
    if(inspect&&!pointer.current.moved&&lensEnabled&&bounds.current){
      const rect=bounds.current,p=pointer.current
      sample.current={x:Math.max(rect.left,Math.min(rect.right,p.x)),y:Math.max(rect.top,Math.min(rect.bottom,p.y))}
      scan.current=true;schedule()
    }
    pointer.current=undefined
    if(scene.current?.hasPointerCapture(id))scene.current.releasePointerCapture(id)
  }
  return <div className="card-3d-viewer">
    <div className={`card-3d-scene${lensEnabled?' with-loupe':''}`} ref={scene} role="group" tabIndex={0}
      aria-label="卡牌鉴赏。轻点放置放大镜，拖动旋转，缩放按钮调整倍率。"
      onPointerEnter={()=>{dirty.current=true;schedule()}} onPointerLeave={()=>{if(!pointer.current)hideLens()}}
      onPointerDown={e=>{
        if(pointer.current||e.button!==0)return
        e.preventDefault();e.currentTarget.focus({preventScroll:true});e.currentTarget.setPointerCapture(e.pointerId)
        pointer.current={id:e.pointerId,x:e.clientX,y:e.clientY,start:{...pose.current},moved:false}
      }}
      onPointerMove={e=>{
        const drag=pointer.current
        if(drag?.id===e.pointerId){
          if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<4)return
          drag.moved=true;turnTo(dragCardRotation(drag.start,e.clientX-drag.x,e.clientY-drag.y));return
        }
        const rect=bounds.current
        if(!rect||!lensEnabled||(!e.movementX&&!e.movementY))return
        sample.current={x:e.clientX,y:e.clientY}
        scan.current=true;schedule()
      }}
      onPointerUp={e=>release(e.pointerId,true)} onPointerCancel={e=>release(e.pointerId)} onLostPointerCapture={e=>release(e.pointerId)}
      onKeyDown={e=>{
        const {x,y}=pose.current
        if(lensEnabled&&e.shiftKey&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
          const center=geometry.current?.map.point(.5,.5)
          if(!center)return
          const rect=bounds.current!,p=sample.current??{x:center.x+rect.left,y:center.y+rect.top}
          sample.current={x:Math.max(rect.left,Math.min(rect.right,p.x+(e.key==='ArrowRight'?5:e.key==='ArrowLeft'?-5:0))),y:Math.max(rect.top,Math.min(rect.bottom,p.y+(e.key==='ArrowDown'?5:e.key==='ArrowUp'?-5:0)))}
          e.preventDefault();scan.current=true;schedule();return
        }
        if(lensEnabled&&['+','=','-'].includes(e.key)){e.preventDefault();adjustZoom(e.key==='-'?-.5:.5);return}
        const moves:Record<string,CardRotation>={ArrowLeft:{x,y:y-15},ArrowRight:{x,y:y+15},ArrowUp:{x:Math.min(70,x+10),y},ArrowDown:{x:Math.max(-70,x-10),y},' ':{x,y:y+180},Home:presetCardRotation('front')}
        if(moves[e.key]){e.preventDefault();turnTo(moves[e.key])}
      }}>
      <div className="card-3d-ground"/>
      <div className={`card-3d-solid${card.uid&&(card.grade||card.fakeSlab)?' in-holder':''}`} ref={solid} data-visible-face="front">
        {(['front','back'] as CardFace[]).map(side=><div className={'card-3d-face card-3d-'+side} key={side}>
          {card.uid&&(card.grade||card.fakeSlab)?<GradedCase card={card} back={side==='back'}/>:null}
          <CardSurface card={card} condition={condition} face={side} markers={marks} selectedDefect={focusMark?.id} highResolution/>
          <CardSheen card={card} back={side === 'back'}/>
          {corners.map(([left,top],i)=><i key={i} className="card-corner-anchor" style={{left:left+'%',top:top+'%'}}/>)}
        </div>)}
      </div>
      <span className="card-3d-badge">{face==='front'?'正面':'背面'}</span>
      <InspectionLoupe markers={marks} card={card} condition={condition} glass={glass} projection={projection} artwork={artwork} zoom={zoom}/>
    </div>
    <div className="card-3d-controls" aria-label="卡牌鉴赏操作">
      <button type="button" onClick={()=>zoomFromButton(-.5)} disabled={zoom<=2} aria-label="缩小放大镜">−</button>
      <span aria-live="polite">放大镜 {zoom.toFixed(1)}×</span>
      <button type="button" onClick={()=>zoomFromButton(.5)} disabled={zoom>=5} aria-label="放大放大镜">＋</button>
      <button type="button" onClick={()=>{turnTo({...pose.current,y:pose.current.y+180})}}>翻面</button>
      <button type="button" onClick={()=>{pose.current=presetCardRotation('front');dirty.current=true;hideLens()}}>复位</button>
    </div>
  </div>
}
