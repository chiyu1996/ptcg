import { Download, HardDriveDownload, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { CardArtExtensionProgress, CardArtExtensionState } from '../lib/desktop'
import '../styles/components/card-art-extensions.css'

const megabytes = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(bytes > 10 * 1024 * 1024 ? 0 : 1)} MB`

export function CardArtExtensions({desktop}: {desktop: NonNullable<Window['pokemartDesktop']>}) {
  const [state,setState]=useState<CardArtExtensionState>()
  const [busy,setBusy]=useState('')
  const [progress,setProgress]=useState<CardArtExtensionProgress>()
  const [error,setError]=useState('')
  const get=desktop.getCardArtExtensions,install=desktop.installCardArtExtension,remove=desktop.removeCardArtExtension

  useEffect(()=>{
    if(!get)return
    let active=true
    get().then(value=>{if(active){setState(value);setError(value.error??'')}}).catch(()=>{if(active)setError('无法读取卡图扩展包。')})
    const stop=desktop.onCardArtExtensionProgress?.(value=>setProgress(value))
    return ()=>{active=false;stop?.()}
  },[desktop,get])

  async function run(id:string,action?: (id:string)=>Promise<CardArtExtensionState>){
    if(!action)return
    setBusy(id);setError('');setProgress(undefined)
    try{const next=await action(id);setState(next);setError(next.error??'')}
    catch(cause){setError(cause instanceof Error?cause.message:'扩展包操作失败，请重试。')}
    finally{setBusy('');setProgress(undefined)}
  }

  const packs=state?.packs??[]
  const installed=packs.filter(pack=>pack.installed).length
  return <section className="card-art-extensions" aria-labelledby="card-art-extensions-title">
    <header>
      <HardDriveDownload size={21}/>
      <div><strong id="card-art-extensions-title">高清卡图扩展包</strong><span>按系列直接从 TCGdex 下载高清鉴赏图，安装后可完全离线使用。</span></div>
      {packs.length>0&&<small>已安装 {installed} / {packs.length}</small>}
    </header>
    {!state&&!error&&<p className="card-art-extensions-status">正在读取扩展包目录…</p>}
    {state?.available&&packs.length===0&&<p className="card-art-extensions-status">当前没有可下载的扩展包。</p>}
    {packs.length>0&&<div className="card-art-extensions-list">{packs.map(pack=>{
      const active=busy===pack.id,current=progress?.id===pack.id?progress:undefined,percent=current?Math.min(100,Math.round(current.completed/current.total*100)):0
      return <article key={pack.id} data-installed={pack.installed} data-busy={active}>
        <div><b>{pack.title}</b><small>{megabytes(pack.bytes)}{pack.installed?' · 已安装':pack.updateAvailable?' · 有更新':''}</small></div>
        {active?<div className="card-art-extension-progress" role="status"><span><i style={{width:`${percent}%`}}/></span><small>{current?`${current.completed}/${current.total}`:'准备中'}</small></div>:
          pack.installed?<button type="button" aria-label={`卸载 ${pack.title}`} disabled={!!busy} onClick={()=>run(pack.id,remove)}><Trash2 size={15}/>卸载</button>:
          <button type="button" className="button primary" disabled={!install||!!busy} onClick={()=>run(pack.id,install)}><Download size={15}/>{pack.updateAvailable?'更新':'下载'}</button>}
      </article>
    })}</div>}
    {error&&<p className="card-art-extensions-error" role="alert">{error}</p>}
  </section>
}
