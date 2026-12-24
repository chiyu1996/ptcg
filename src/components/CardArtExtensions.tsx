import { Check, Download } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { CardArtExtensionProgress, CardArtExtensionState } from '../lib/desktop'
import '../styles/components/card-art-extensions.css'

const megabytes = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(bytes > 10 * 1024 * 1024 ? 0 : 1)} MB`

export function CardArtExtensions({desktop}: {desktop: NonNullable<Window['pokemartDesktop']>}) {
  const [state,setState]=useState<CardArtExtensionState>()
  const [busy,setBusy]=useState('')
  const [progress,setProgress]=useState<CardArtExtensionProgress>()
  const [error,setError]=useState('')
  const get=desktop.getCardArtExtensions,install=desktop.installCardArtExtension

  useEffect(()=>{
    if(!get)return
    let active=true
    get().then(value=>{if(active){setState(value);setError(value.error??'')}}).catch(()=>{if(active)setError('无法读取卡图扩展包。')})
    const stop=desktop.onCardArtExtensionProgress?.(value=>setProgress(value))
    return ()=>{active=false;stop?.()}
  },[desktop,get])

  async function download(id:string){
    if(!install)return
    setBusy(id);setError('');setProgress(undefined)
    try{const next=await install(id);setState(next);setError(next.error??'')}
    catch(cause){setError(cause instanceof Error?cause.message:'扩展包操作失败，请重试。')}
    finally{setBusy('');setProgress(undefined)}
  }

  const packs=state?.packs??[]
  const installed=packs.filter(pack=>pack.installed).length
  return <section className="card-art-extensions" aria-labelledby="card-art-extensions-title">
    <header>
      <img className="card-art-extension-logo" src="/images/resource-manager-logo.svg" alt=""/>
      <div><strong id="card-art-extensions-title">卡包高清资源</strong><span>按游戏内的卡包名称选择下载，完成后可离线鉴赏高清卡图。</span></div>
      {packs.length>0&&<small>已安装 {installed} / {packs.length}</small>}
    </header>
    {!state&&!error&&<p className="card-art-extensions-status">正在读取扩展包目录…</p>}
    {state?.available&&packs.length===0&&<p className="card-art-extensions-status">当前没有可下载的扩展包。</p>}
    {packs.length>0&&<div className="card-art-extensions-list">{packs.map(pack=>{
      const active=busy===pack.id,current=progress?.id===pack.id?progress:undefined,percent=current?Math.min(100,Math.round(current.completed/current.total*100)):0
      return <article key={pack.id} data-installed={pack.installed} data-busy={active}>
        <div><b>{pack.title}</b><small>{megabytes(pack.bytes)}{pack.installed?' · 已安装':pack.updateAvailable?' · 有更新':''}</small></div>
        {active?<div className="card-art-extension-progress" role="status"><span><i style={{width:`${percent}%`}}/></span><small>{current?`${current.completed}/${current.total}`:'准备中'}</small></div>:
          pack.installed?<button type="button" className="card-art-extension-installed" disabled><Check size={15}/>已下载</button>:
          <button type="button" className="button primary" disabled={!install||!!busy} onClick={()=>download(pack.id)}><Download size={15}/>{pack.updateAvailable?'更新':'下载'}</button>}
      </article>
    })}</div>}
    {error&&<p className="card-art-extensions-error" role="alert">{error}</p>}
  </section>
}
