import { X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { CardArtExtensions } from './CardArtExtensions'
import { ArrowRight } from './PixelIcons'
import '../styles/components/title-resource-manager.css'

const GUIDE_KEY='ptcg-card-art-resource-guide-v1'

export function TitleResourceManager({desktop}: {desktop: NonNullable<Window['pokemartDesktop']>}) {
  const [open,setOpen]=useState(false)
  const [guideOpen,setGuideOpen]=useState(false)
  const get=desktop.getCardArtExtensions

  function markSeen(){try{localStorage.setItem(GUIDE_KEY,'seen')}catch{}}
  function openManager(){markSeen();setGuideOpen(false);setOpen(true)}
  function dismissGuide(){markSeen();setGuideOpen(false)}

  useEffect(()=>{
    if(!open&&!guideOpen)return
    const close=(event: KeyboardEvent)=>{if(event.key!=='Escape')return;if(open)setOpen(false);else dismissGuide()}
    window.addEventListener('keydown',close)
    return ()=>window.removeEventListener('keydown',close)
  },[open,guideOpen])

  useEffect(()=>{
    if(!get)return
    try{if(localStorage.getItem(GUIDE_KEY))return}catch{}
    let active=true
    get().then(value=>{
      if(!active||!value.packs.length)return
      if(value.packs.some(pack=>pack.installed)){markSeen();return}
      setGuideOpen(true)
    }).catch(()=>{})
    return ()=>{active=false}
  },[get])

  return <>
    <div className="title-resource-control">
      {guideOpen&&<aside className="title-resource-guide" role="status" aria-labelledby="title-resource-guide-heading">
        <div className="title-resource-guide-heading">
          <img src="/images/resource-manager-logo.svg" alt=""/>
          <strong id="title-resource-guide-heading">先下载卡图资源</strong>
        </div>
        <p>高清鉴赏卡图没有随安装包附带。打开资源管理，按卡包下载需要的高清资源。</p>
        <div className="title-resource-guide-actions">
          <button type="button" onClick={dismissGuide}>以后再说</button>
          <button type="button" className="primary" onClick={openManager}>打开资源管理</button>
        </div>
      </aside>}
      <button type="button" className="title-menu-button title-resource-trigger" onClick={openManager}>
        <img className="title-resource-logo title-menu-icon-logo" src="/images/resource-manager-logo.svg" alt=""/><span>资源管理</span><ArrowRight size={17}/>
      </button>
    </div>
    {open&&createPortal(<div className="title-resource-modal" role="presentation" onClick={()=>setOpen(false)}>
      <section className="title-resource-dialog" role="dialog" aria-modal="true" aria-labelledby="title-resource-heading" onClick={event=>event.stopPropagation()}>
        <header>
          <img className="title-resource-header-logo" src="/images/resource-manager-logo.svg" alt=""/>
          <div><h2 id="title-resource-heading">资源管理</h2><p>下载卡包高清资源，已下载的文件会保存在本机。</p></div>
          <button type="button" className="title-resource-close" aria-label="关闭资源管理" autoFocus onClick={()=>setOpen(false)}><X size={20}/></button>
        </header>
        <CardArtExtensions desktop={desktop}/>
      </section>
    </div>,document.body)}
  </>
}
