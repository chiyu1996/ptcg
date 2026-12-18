import { useLayoutEffect, useRef } from 'react'
import type { AgencyId } from '../game/types'
import { money } from '../game/catalog'
import { BlackFoil } from './BoxReveal'

export type BagArrival = {x:number; y:number; width:number}
type DispenserProps = {
  agency: AgencyId
  remaining: number
  price: number
  status: string
  busy: boolean
  dispensing: boolean
  buy: () => boolean
  collect: (arrival?: BagArrival) => void
}

// Bottom to top, with the front row overlapping the packets behind it.
const pile = [
  [50,0,5], [17,0,-28], [84,-2,23], [35,5,64], [67,6,-62],
  [8,22,-9], [91,22,11], [34,21,24], [63,21,-28], [47,34,4],
  [16,39,-36], [80,40,32], [62,44,-14], [35,46,13],
]

// Short pitched clicks for the ratchet, paper sliding down, then a heavier latch.
function startMotor() {
  if (typeof AudioContext === 'undefined') return
  const ctx = new AudioContext()
  const now = ctx.currentTime
  const tap = (delay:number, hz:number, volume:number) => {
    const at = now+delay
    const note = ctx.createOscillator(), gain = ctx.createGain()
    note.type = 'triangle'
    note.frequency.setValueAtTime(hz,at)
    note.frequency.exponentialRampToValueAtTime(hz*.28,at+.04)
    gain.gain.setValueAtTime(volume,at)
    gain.gain.exponentialRampToValueAtTime(.0001,at+.06)
    note.connect(gain).connect(ctx.destination)
    note.start(at)
    note.stop(at+.065)
  }
  tap(0,480,.16)
  for (const [i,delay] of [.12,.2,.26,.31,.36,.41,.46,.52,.59,.68].entries()) tap(delay,i%2?1300:960,.07)
  const slide = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain()
  slide.buffer = ctx.createBuffer(1,Math.floor(.32*ctx.sampleRate),ctx.sampleRate)
  const data = slide.buffer.getChannelData(0)
  for(let i=0;i<data.length;i++) data[i]=(Math.random()-.5)*Math.sin(Math.PI*i/data.length)
  filter.type='bandpass'
  filter.frequency.setValueAtTime(3300,now+.72)
  filter.frequency.exponentialRampToValueAtTime(550,now+1.04)
  gain.gain.value=.15
  slide.connect(filter).connect(gain).connect(ctx.destination)
  slide.start(now+.72)
  tap(1.02,350,.2)
  tap(1.075,210,.14)
  return ctx
}

export function BagDispenser({agency,remaining,price,status,busy,dispensing,buy,collect}:DispenserProps) {
  const outlet = useRef<HTMLDivElement>(null)
  const crank = useRef<HTMLButtonElement>(null)
  const sound = useRef<AudioContext | undefined>(undefined)
  useLayoutEffect(()=>{
    if(!dispensing) return
    // During the paid animation only the crank remains interactive. Keep the
    // machine in its scene so the packet can travel from the actual outlet.
    const button = crank.current!
    // The standalone test page mounts the machine directly in the market.
    const dialog = button.closest('dialog') ?? button.closest<HTMLElement>('.night-market')!
    const locked: HTMLElement[] = []
    for (let node: HTMLElement = button; node !== dialog; node = node.parentElement!) {
      for (const sibling of node.parentElement!.children) {
        if (sibling !== node && sibling instanceof HTMLElement && !sibling.inert) {
          sibling.inert = true
          locked.push(sibling)
        }
      }
    }
    function skip(event: Event) {
      if (event instanceof KeyboardEvent && event.key !== 'Escape') return
      event.preventDefault()
      event.stopImmediatePropagation()
      collect()
    }
    function blockBackdrop(event: MouseEvent) {
      if (event.target === dialog) event.stopPropagation()
    }
    dialog.addEventListener('keydown', skip, true)
    dialog.addEventListener('cancel', skip, true)
    dialog.addEventListener('click', blockBackdrop, true)
    button.focus({preventScroll:true})
    const timer = window.setTimeout(()=>{
      const rect = outlet.current!.getBoundingClientRect()
      collect({x:rect.left+rect.width/2,y:rect.top+rect.height/2,width:rect.width})
    },1150)
    return ()=>{
      window.clearTimeout(timer)
      dialog.removeEventListener('keydown', skip, true)
      dialog.removeEventListener('cancel', skip, true)
      dialog.removeEventListener('click', blockBackdrop, true)
      for (const sibling of locked) sibling.inert = false
      void sound.current?.close()
      sound.current=undefined
    }
  },[dispensing,collect])

  function turn() {
    if (!buy() || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    try { sound.current = startMotor() } catch { /* Sound is optional. */ }
  }

  return <aside className="bag-dispenser" data-turning={dispensing} aria-label="福袋扭蛋机">
    <div className="bag-hopper" aria-hidden="true">
      {pile.slice(0,Math.ceil(remaining*pile.length/100)).reverse().map(([x,y,angle])=>
        <div className="hopper-packet" key={x+'-'+y} style={{left:x+'%',bottom:y+'%',transform:'translateX(-50%) rotate('+angle+'deg)'}}>
          <BlackFoil agency={agency}/>
        </div>)}
      <i className="hopper-shine"/>
    </div>
    <div className="machine-price"><i/><span>每袋</span><strong>{money(price)}</strong><i/></div>
    <button type="button" className="bag-crank" ref={crank} disabled={!dispensing && (busy||!!status)}
      onClick={dispensing?()=>collect():turn} aria-label={dispensing?'跳过出袋动画':status || '转动摇柄抽一袋，'+money(price)}>
      <span className="crank-rim" aria-hidden="true">
        <svg viewBox="0 0 120 120" className="crank-arrow">
          <path d="M12 49 A49 49 0 0 1 98 29" fill="none" stroke="currentColor" strokeWidth="5"/>
          <path d="M106 40 87 30 102 20Z" fill="currentColor"/>
        </svg>
        <span className="crank-rotor"><i/><b/><i/></span>
      </span>
      <strong>{dispensing?'跳过出袋动画':status || (busy?'出袋中…':'点击转动摇柄')}</strong>
    </button>
    <div className="bag-outlet" aria-hidden="true">
      <div ref={outlet} className="outlet-packet"><BlackFoil agency={agency}/></div>
      <div className="outlet-flap">▼　取袋口　▼</div>
    </div>
  </aside>
}
