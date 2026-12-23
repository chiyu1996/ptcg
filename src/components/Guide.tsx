import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { Check, ScanSearch, Sparkles } from './PixelIcons'
import '../styles/components/beginner-guide.css'

interface GuideProps {
  targetRef: RefObject<HTMLElement | null>
  mode?: 'counter' | 'inspect' | 'feature' | 'evidence'
  frontChecked?: boolean
  backChecked?: boolean
  title?: string
  detail?: string
  progress?: string
  guideId?: string
  actionLabel?: string
  onAction?: () => void
  onSkip: () => void
}

interface TargetRect { left:number; top:number; right:number; bottom:number; width:number; height:number }

const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value))

export function Guide({targetRef,mode='inspect',frontChecked=false,backChecked=false,title,detail,progress,guideId,actionLabel,onAction,onSkip}:GuideProps) {
  const [rect,setRect]=useState<TargetRect>()
  const [portal,setPortal]=useState<HTMLElement>(document.body)
  const [viewport,setViewport]=useState({width:window.innerWidth,height:window.innerHeight})
  const layer=useRef<HTMLDivElement>(null)
  useEffect(()=>{if(mode==='evidence')layer.current?.showPopover()},[mode,rect])
  useLayoutEffect(()=>{
    const target=targetRef.current
    if(!target)return
    let frame=0
    const measure=()=>{
      frame=0
      const box=target.getBoundingClientRect()
      if(!box.width||!box.height)return
      setRect({left:box.left,top:box.top,right:box.right,bottom:box.bottom,width:box.width,height:box.height})
      setViewport({width:window.innerWidth,height:window.innerHeight})
      setPortal(target.closest<HTMLElement>('dialog[open]')??document.body)
    }
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure)}
    const observer=new ResizeObserver(schedule)
    observer.observe(target)
    window.addEventListener('resize',schedule)
    document.addEventListener('scroll',schedule,true)
    measure()
    return ()=>{
      observer.disconnect()
      window.removeEventListener('resize',schedule)
      document.removeEventListener('scroll',schedule,true)
      if(frame)cancelAnimationFrame(frame)
    }
  },[targetRef])
  if(!rect)return null

  const pad=6,box={left:rect.left-pad,top:rect.top-pad,width:rect.width+pad*2,height:rect.height+pad*2}
  const feature=mode==='feature'
  const evidence=mode==='evidence',custom=feature||evidence
  const step=evidence?'evidence':feature?'feature':mode==='counter'?'open':!frontChecked?'front':'back'
  const heading=feature?(title??'新功能'):evidence?(title??'核对破绽'):''
  const copy=custom?detail??'':mode==='counter'
    ? '点击高亮的「放大检查」，用放大镜看这张未验品卡牌的正反两面。'
    :frontChecked
      ? '先点一下卡牌，再按空格翻到背面；也可以按住卡牌拖动。移动放大镜检查背面的划痕、白边、污渍和折痕。'
      : '把鼠标移到卡牌上并轻轻移动，放大镜会显示细节；滚轮可调倍率。留意四角、边缘和卡面瑕疵。'
  const progressText=feature?progress??'新功能解锁':evidence?progress??'指认结果':mode==='counter'?'第 1 步 / 共 3 步':frontChecked?'第 3 步 / 共 3 步':'第 2 步 / 共 3 步'
  const popupWidth=Math.min(custom?340:310,viewport.width-24),popupHeight=custom?210:176,gap=16
  let left=rect.left+(rect.width-popupWidth)/2,top=rect.bottom+gap
  let placement='below'
  if(mode==='inspect'){
    left=rect.right+gap
    if(left+popupWidth>viewport.width-12)left=rect.left-popupWidth-gap
    top=rect.top+28
    if(left<12){left=clamp(rect.left+(rect.width-popupWidth)/2,12,viewport.width-popupWidth-12);top=rect.bottom+gap}
  }
  if(top+popupHeight>viewport.height-12){top=rect.top-popupHeight-gap;placement='above'}
  top=clamp(top,12,Math.max(12,viewport.height-popupHeight-12))
  left=clamp(left,12,Math.max(12,viewport.width-popupWidth-12))
  const blocker=(style:CSSProperties)=><i className="guide-blocker" aria-hidden="true" style={style}/>

  return createPortal(<div ref={layer} popover={evidence?'manual':undefined} className="guide-layer" data-mode={mode} data-guide-step={step} data-guide-id={guideId} data-layer={portal===document.body?'body':'dialog'}>
    {blocker({left:0,top:0,right:0,height:Math.max(0,box.top)})}
    {blocker({left:0,top:box.top,width:Math.max(0,box.left),height:box.height})}
    {blocker({left:box.left+box.width,top:box.top,right:0,height:box.height})}
    {blocker({left:0,top:box.top+box.height,right:0,bottom:0})}
    <div className="guide-spotlight" style={box} aria-hidden="true"/>
    <aside className="guide-popover" data-placement={placement} style={{left,top,width:popupWidth}} role="dialog" aria-modal="false" aria-label={feature?'新功能指引':evidence?'假卡指认指引':'新手指引'}>
      <header><span>{feature?<Sparkles size={16}/>:<ScanSearch size={16}/>}{progressText}</span><small>{custom?heading:mode==='counter'?'先打开放大检查':frontChecked?'最后检查背面':'先检查正面'}</small></header>
      <p>{copy}</p>
      <footer>
        {evidence?<span>核对后只勾选确实存在的破绽</span>:feature?<span>完成入口操作后自动收起</span>:mode==='inspect'?<div className="beginner-guide-progress" aria-label={`已检查${Number(frontChecked)+Number(backChecked)}面，共2面`}>
          <i data-done={frontChecked}>正面{frontChecked&&<Check size={11}/>}</i><i data-done={backChecked}>背面{backChecked&&<Check size={11}/>}</i>
        </div>:<span>四角、边缘和卡面都别漏看</span>}
        <div className="guide-popover-actions">
          {actionLabel&&onAction&&<button type="button" className="guide-next" onClick={onAction}>{actionLabel}</button>}
          <button type="button" onClick={onSkip}>跳过指引</button>
        </div>
      </footer>
    </aside>
  </div>,portal)
}
