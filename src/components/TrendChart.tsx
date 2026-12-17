import { useEffect, useId, useRef, useState } from 'react'
import type { PricePoint } from '../game/types'
import { money } from '../game/catalog'

function geometry(points: PricePoint[], width: number, height: number, padding: number) {
  const values=points.map(p=>p.value),lo=Math.min(...values),hi=Math.max(...values)
  const spread=Math.max(hi-lo,Math.abs(hi)*.08,10),min=lo<0?lo-spread*.18:Math.max(0,lo-spread*.18),max=hi+spread*.18
  const first=points[0]?.day??1,last=points.at(-1)?.day??first
  const x=(day:number)=>first===last?width/2:padding+(day-first)/(last-first)*(width-padding*2)
  const y=(value:number)=>height-padding-(value-min)/(max-min)*(height-padding*2)
  const path=points.map((p,i)=>`${!i||p.day>points[i-1].day+1?'M':'L'}${x(p.day).toFixed(2)},${y(p.value).toFixed(2)}`).join(' ')
  return {x,y,path,min,max}
}

export function Sparkline({points}: {points:PricePoint[]}) {
  if(!points.length)return null
  const {x,y,path}=geometry(points,120,32,4),last=points.at(-1)!
  return <svg viewBox="0 0 120 32" className="price-sparkline" aria-hidden="true"><path d={path}/><circle cx={x(last.day)} cy={y(last.value)} r="2.5"/></svg>
}

export function TrendChart({points,label,selectedDay,onSelectDay}: {points:PricePoint[];label:string;selectedDay?:number;onSelectDay?:(day:number)=>void}) {
  const host=useRef<HTMLDivElement>(null),[width,setWidth]=useState(640),[localDay,setLocalDay]=useState<number>()
  const titleId=useId(),descriptionId=useId()
  useEffect(()=>{
    const element=host.current;if(!element)return
    const observer=new ResizeObserver(entries=>setWidth(Math.max(260,Math.round(entries[0].contentRect.width))))
    observer.observe(element);return()=>observer.disconnect()
  },[])
  if(!points.length)return <div className="finance-chart-empty">暂无走势记录</div>
  const requested=selectedDay??localDay,active=points.find(p=>p.day===requested)??points.at(-1)!,chosen=active.day
  const height=width<500?200:230,padding=width<500?40:55,{x,y,path,min,max}=geometry(points,width,height,padding)
  const select=(day:number)=>{setLocalDay(day);onSelectDay?.(day)}
  const middle=Math.floor((points.length-1)/2),ticks=[points[0],...(points.length>2?[points[middle]]:[]),...(points.length>1?[points.at(-1)!]:[])]
  const nearestIndex=Math.max(0,points.findIndex(p=>p.day===chosen))
  return <div ref={host} className="trend-chart">
    <div className="chart-readout" aria-live="polite"><span>第 {chosen} 天{chosen===points.at(-1)!.day?' · 最新记录':''}</span><strong>{active?money(active.value):'无资产记录'}</strong></div>
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-labelledby={`${titleId} ${descriptionId}`} onPointerDown={e=>{
      const box=e.currentTarget.getBoundingClientRect(),position=(e.clientX-box.left)/box.width*width
      select(points.reduce((nearest,p)=>Math.abs(x(p.day)-position)<Math.abs(x(nearest.day)-position)?p:nearest,points[0]).day)
    }}>
      <title id={titleId}>{label}</title><desc id={descriptionId}>{points.length} 个营业日的实际记录。可拖动下方滑块或点选曲线查看数值。</desc>
      {[max,(min+max)/2,min].map((v,i)=><g key={i}><line className="chart-gridline" x1={padding} x2={width-padding} y1={y(v)} y2={y(v)}/><text className="chart-tick" x={padding-9} y={y(v)+4} textAnchor="end">{v>=10000?`${(v/10000).toFixed(1)}万`:Math.round(v).toLocaleString()}</text></g>)}
      <path className="chart-data-line" d={path}/>
      {points.map(p=><circle className="chart-data-point" key={p.day} cx={x(p.day)} cy={y(p.value)} r={points.length<3?4:2}/>)}
      {active?<><line className="chart-selection" x1={x(active.day)} x2={x(active.day)} y1={padding} y2={height-padding}/><circle className="chart-selected-point" cx={x(active.day)} cy={y(active.value)} r="5"/></>:null}
      {ticks.map(p=><text className="chart-tick" key={p.day} x={x(p.day)} y={height-11} textAnchor="middle">第 {p.day} 天</text>)}
    </svg>
    {points.length>1?<input className="chart-slider" aria-label={`查看${label}的营业日`} aria-valuetext={`第 ${points[nearestIndex].day} 天，${money(points[nearestIndex].value)}`} type="range" min={0} max={points.length-1} value={nearestIndex} onChange={e=>select(points[Number(e.target.value)].day)}/>:null}
  </div>
}
