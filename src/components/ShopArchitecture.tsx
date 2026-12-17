import { useId } from 'react'

const PALETTES = [
  ['#e9c6a0','#af6952','#744b40','#ead8b0','#b69b7c','#98cbd0'],
  ['#d9e9e2','#789f9e','#3f6567','#e5e5cf','#9ab7ae','#b1dbe2'],
  ['#304c56','#647a79','#20383f','#9daaa2','#6e8583','#97bcc1'],
  ['#d9d5ba','#796458','#3d525a','#c1c6b6','#85999a','#8cc2d5'],
  ['#e3e9e0','#a4b5b2','#5c727d','#d9ded5','#b3b6a2','#9ebacf'],
  ['#eee2bc','#b39a58','#514b50','#e6dbbe','#c3ae7a','#eeb18c'],
]

/** Integer geometry and flat colour keep the architecture in the trainers' pixel world. */
export function ShopArchitecture({tier}:{tier:number}) {
  const prefix=`room-${useId().replace(/:/g,'')}`
  const [wall,trim,dark,floor,seam,sky]=PALETTES[tier-2]
  const high=tier>=5,luxury=tier===7
  return <svg className="shop-environment pixel-shop-environment" viewBox="0 0 640 400" preserveAspectRatio="none" shapeRendering="crispEdges" aria-hidden="true" data-art-style="pixel-shop" data-architecture={tier}>
    <defs>
      <pattern id={`${prefix}-wall`} width={tier===2?36:64} height={tier===2?14:32} patternUnits="userSpaceOnUse"><rect width="64" height="32" fill={wall}/>{tier===2?<path d="M0 0h36v1H0m18 0h1v14h-1" fill="#d4a78e"/>:<path d="M0 31h64v1H0m63-31h1v32h-1" fill={trim} opacity=".25"/>}</pattern>
      <pattern id={`${prefix}-glass`} width="20" height="20" patternUnits="userSpaceOnUse"><rect width="20" height="20" fill={sky}/><path d="m0 20 20-20m-10 0L0 10m10 10 10-10" stroke="#fff" opacity=".12"/></pattern>
      <g id={`${prefix}-plant`}><path d="M10 25V6h4v19m-1-9H4V8h6v5m4 7h8V9h-5v7m-3-8h6V2h-7v6" fill={tier===7?'#536d62':'#4c7a67'}/><path d="M4 24h20l-3 17H7z" fill={high?trim:'#c88865'}/><path d="M5 24h18v3H5" fill="#f1d8a3"/></g>
    </defs>
    <rect width="640" height="183" fill={`url(#${prefix}-wall)`}/>
    {high?<>
      <path d="M12 16h616v145H12" fill={dark}/><path d="M18 21h604v134H18" fill={sky}/>
      {luxury?<><path d="M18 21h604v39H18" fill="#d79797"/><path d="M18 60h604v41H18" fill="#eab49c"/><path d="M18 101h604v54H18" fill="#f7d3a8"/><path d="M88 48h27v-7h28v7h17v8H88m310 13h24v-7h30v7h27v7h-81" fill="#fbe0ba"/><rect x="538" y="35" width="25" height="25" fill="#fff0c9"/></>:<path d="M30 39h44v-5h37v5h29v8H30m266-13h55v-6h34v6h30v8H296m131 34h38v-6h26v6h34v8h-98" fill="#eaf0dc"/>}
      <g fill={tier===5?'#789eae':tier===6?'#8a9cac':'#baa2a1'}>
        {Array.from({length:19},(_,i)=>{const height=(tier===5?29:tier===6?18:9)+(i*17%41),x=18+i*33;return <g key={i}><rect x={x} y={155-height} width={24+i%3*3} height={height}/><rect x={x+5} y={160-height} width="3" height="3" fill="#f5d7a5"/><rect x={x+13} y={170-height} width="3" height="4" fill="#d3d9c8"/></g>})}
      </g>
      {tier>=6?<path d="M18 119h37v-6h52v6h62v7H18m329 9h67v-6h53v6h155v9H347" fill={luxury?'#fae5c4':'#d6dfdc'}/>:null}
      {[17,174,329,484,619].map(x=><g key={x}><rect x={x} y="20" width={luxury?5:3} height="137" fill={trim}/><rect x={x+1} y="20" width="1" height="137" fill="#f7e9c7"/></g>)}
      <path d="M13 78h613v3H13m0 73h614v6H13" fill={trim}/>
    </>:tier===2?<g>
      <path d="M24 26h130v115H24" fill={dark}/><path d="M30 32h118v101H30" fill="#a6cbd0"/><path d="M30 104h118v29H30" fill="#88a38d"/><path d="M29 79h120v4H29m56-51h4v101h-4" fill="#f5dfb9"/>
      <path d="M17 24h145l-9 28H25z" fill="#eecc95"/>{[24,57,90,123].map(x=><path key={x} d={`M${x} 24h17l-3 28h-17z`} fill="#ac5f55"/>)}<path d="M19 52h140v5H19m2 82h135v6H21" fill={dark}/>
      <path d="M202 24h370v8H202m6 3h358v3H208" fill={trim}/><path d="M212 16h5v18h-5m338-18h5v18h-5" fill={dark}/>
    </g>:tier===3?<g>
      <path d="M20 22h151v142H20" fill={dark}/><path d="M26 28h139v130H26" fill={`url(#${prefix}-glass)`}/><path d="M26 111h139v47H26" fill="#a0b5af"/><path d="M37 62h38v49H37m14-63h12v14H51m37 26h63v23H88" fill="#dbd9c5"/><path d="M93 28h4v130h-4m-67-46h139v3H26" fill="#f2f0d4"/>
      <path d="M0 13h640v7H0m0 156h640v9H0" fill="#547d7b"/><path d="M195 25h421v4H195m0 6h421v2H195" fill="#fff3be"/>
    </g>:<g>
      <path d="M28 26h136v132H28" fill="#1c343d"/><path d="M36 34h120v116H36" fill="#527a80"/><path d="m36 126 38-77 7 3-38 98h-7m69 0 38-82 6 3-37 79" fill="#7d9e9d"/>
      {[66,132,269,399,537].map(x=><g key={x}><path d={`M${x} 15v19`} stroke="#202e34" strokeWidth="3"/><path d={`M${x-8} 33h16l4 7h-24z`} fill="#d0b87c"/><path d={`m${x-8} 42-24 49h64l-24-49z`} fill="#ead59c" opacity=".12"/></g>)}
      <path d="M166 146h24v36h-24m437-36h24v36h-24" fill="#647b7d"/><path d="M162 144h32v5h-32m433-5h32v5h-32" fill="#c6c8ae"/>
    </g>}
    <path d="M0 0h640v8H0m0 163h640v19H0" fill={dark}/><path d="M0 8h640v3H0m0 155h640v4H0m0 22h640v3H0" fill={trim}/>
    {high?[8,178,615].map(x=><g key={x}><path d={`M${x} 12h12v151h-12`} fill={wall}/><path d={`M${x-3} 10h18v6h-18m0 143h18v7h-18`} fill={trim}/><path d={`M${x+3} 18h2v140h-2`} fill="#fbf0d0"/></g>):null}
    <rect y="183" width="640" height="217" fill={floor}/>
    {[187,220,269,336].map((y,i)=><g key={y}><rect y={y} width="640" height={i?2:4} fill={seam}/><rect y={y+3} width="640" height="1" fill="#f0e8cc"/></g>)}
    {[12,114,216,318,420,522,624].map(x=><path key={x} d={`M${x} 183 ${320+(x-320)*2} 400`} stroke={seam} strokeWidth={tier===2?1:2}/>)}
    <path d="M196 224h194l45 91H150z" fill={luxury?'#927460':tier===4?'#4a6570':tier===3?'#829f98':'#7d8f87'}/><path d="M201 229h184l38 79H160z" fill="none" stroke={luxury?'#dec487':'#bfc9ad'} strokeWidth="3"/>
    {luxury?<path d="m284 247 9 13 10-13 9 13 10-13v29h-38zm-4 33h46v3h-46" fill="#dac18a"/>:null}
    <use href={`#${prefix}-plant`} x={tier===4?163:171} y="141"/><use href={`#${prefix}-plant`} x="603" y="141"/>
  </svg>
}
