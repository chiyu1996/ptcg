import { Check, Download } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { CardArtExtensionProgress, CardArtExtensionState } from '../lib/desktop'
import '../styles/components/card-art-extensions.css'

const megabytes = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(bytes > 10 * 1024 * 1024 ? 0 : 1)} MB`

export function CardArtExtensions({desktop}: {desktop: NonNullable<Window['pokemartDesktop']>}) {
  const [state,setState]=useState<CardArtExtensionState>()
  const [active,setActive]=useState<Record<string,CardArtExtensionProgress>>({})
  const [error,setError]=useState('')
  const get=desktop.getCardArtExtensions,install=desktop.installCardArtExtension

  useEffect(()=>{
    if(!get)return
    let mounted=true
    get().then(value=>{if(!mounted)return;setState(value);setError(value.error??'');setActive(Object.fromEntries((value.downloads??[]).map(item=>[item.id,item])))}).catch(()=>{if(mounted)setError('无法读取卡图扩展包。')})
    const stop=desktop.onCardArtExtensionProgress?.(value=>setActive(previous=>({...previous,[value.id]:value})))
    return ()=>{mounted=false;stop?.()}
  },[desktop,get])

  async function download(id:string){
    if(!install)return
    setActive(previous=>({...previous,[id]:{id,completed:0,total:0}}));setError('')
    const title=state?.packs.find(pack=>pack.id===id)?.title??id
    void install(id).then(next=>{setState(next);setError(next.error??'')})
      .catch(cause=>setError(`${title}：${cause instanceof Error?cause.message:'下载失败，请重试。'}`))
      .finally(()=>setActive(previous=>{const next={...previous};delete next[id];return next}))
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
      const current=active[pack.id],percent=current?.total?Math.min(100,Math.round(current.completed/current.total*100)):0
      return <article key={pack.id} data-installed={pack.installed} data-busy={!!current}>
        <div><b>{pack.title}</b><small>{megabytes(pack.bytes)}{pack.installed?' · 已安装':pack.updateAvailable?' · 有更新':''}</small></div>
        {current?<div className="card-art-extension-progress" role="status" data-waiting={!current.total}><span><i style={{width:`${percent}%`}}/></span><small>{current.total?`${current.completed}/${current.total} 张 · ${percent}%`:'正在连接 TCGdex…'}</small></div>:
          pack.installed?<button type="button" className="card-art-extension-installed" disabled><Check size={15}/>已下载</button>:
          <button type="button" className="button primary" disabled={!install||!!current} onClick={()=>download(pack.id)}><Download size={15}/>{pack.updateAvailable?'更新':'下载'}</button>}
      </article>
    })}</div>}
    {error&&<p className="card-art-extensions-error" role="alert">{error}</p>}
  </section>
}
