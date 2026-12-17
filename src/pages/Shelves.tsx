import { useState } from 'react'
import { Settings2 } from '../components/PixelIcons'
import { Modal } from '../components/Modal'
import { ShelfAutomation } from '../components/ShelfAutomation'
import { featureUnlocked } from '../game/unlocks'
import type { ViewProps } from '../ui-types'
import Inventory from './Inventory'

export default function Shelves(p:ViewProps) {
  const [automation,setAutomation]=useState(false)
  const tools=featureUnlocked(p.state,'shelfAutomation')&&(
    <button className="button secondary" onClick={()=>setAutomation(true)}><Settings2 size={16}/>自动理货</button>
  )
  return <>
    <Inventory {...p} tools={tools}/>
    {automation&&<Modal title="自动理货" onClose={()=>setAutomation(false)}><ShelfAutomation state={p.state} act={p.act}/></Modal>}
  </>
}
