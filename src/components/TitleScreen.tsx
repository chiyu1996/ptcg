import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Download, Play, Plus, Trash2 } from './PixelIcons'
import '../styles/components/title-menu.css'
import { MAX_SAVE_SLOTS, readSaveLibrary, saveSlotSummary } from '../game/save-slots'
import { parseSave } from '../game/storage'
import type { SaveSlot } from '../game/save-slots'
import type { SaveLibrary } from '../game/save-slots'
import type { GameState } from '../game/types'
import { money } from '../game/catalog'
import { TitleResourceManager } from './TitleResourceManager'
import { SaveRepository, type SaveSyncSnapshot } from '../game/save-repository'

type SaveConfirmation =
  | { type:'delete'; name:string; id:string }
  | { type:'import'; name:string; raw:string; day:number; cash:number }

export interface ActiveGame {slotId:string;state:GameState;warning?:string;repository?:SaveRepository}

const TOY_SHOP_NAMES = ['街角旧铺', '橙叶卡店', '星落收藏屋', '常青交易站'] as const


export function TitleScreen({start,quit}:{start:(game:ActiveGame)=>void;quit:()=>void}) {
  const [repository]=useState(()=>new SaveRepository())
  const toy=repository.mode==='toy'
  const [library,setLibrary]=useState<SaveLibrary>({version:1,slots:[]})
  const [ready,setReady]=useState(repository.mode==='local')
  const [sync,setSync]=useState<SaveSyncSnapshot>(()=>repository.snapshot())
  const [mode,setMode]=useState<'home'|'new'|'load'>('home')
  const [feedbackOpen,setFeedbackOpen]=useState(false)
  const upload=useRef<HTMLInputElement>(null)
  const [confirmation,setConfirmation]=useState<SaveConfirmation>()
  const [name,setName]=useState(repository.mode==='toy'?TOY_SHOP_NAMES[0]:'我的小店'),[error,setError]=useState('')
  const menu=useRef<HTMLElement>(null)
  const trigger=useRef<HTMLButtonElement | null>(null)
  const [homeItem,setHomeItem]=useState<'new'|'load'>()
  const summaries=useMemo(()=>new Map(library.slots.map(slot=>[slot.id,saveSlotSummary(slot)])),[library])
  const latest=library.slots.find(s=>s.id===library.activeId&&summaries.get(s.id)?.valid)??[...library.slots].sort((a,b)=>b.updatedAt-a.updatedAt).find(s=>summaries.get(s.id)?.valid)
  useEffect(()=>{
    let live=true
    const unsubscribe=repository.subscribe(snapshot=>{if(live)setSync(snapshot)})
    const unbindLifecycle=repository.bindLifecycle()
    void repository.loadLibrary().then(loaded=>{
      if(!live)return
      setLibrary(loaded);setReady(true)
    }).catch(e=>{
      if(!live)return
      setError((e as Error).message);setReady(true)
    })
    return ()=>{live=false;unsubscribe();unbindLifecycle()}
  },[repository])
  const open=(id:string)=>{try{const loaded=repository.load(id);setLibrary(readSaveLibrary(repository.store));start({slotId:id,state:loaded.state,warning:loaded.warning,repository})}catch(e){setError((e as Error).message)}}
  const create=()=>{try{const slot=repository.create(name);open(slot.id)}catch(e){setError((e as Error).message)}}
  const goHome=()=>{setHomeItem(mode==='new'?'new':'load');setMode('home');setError('')}
  const cancel=()=>{
    setConfirmation(undefined)
    requestAnimationFrame(()=>trigger.current?.focus())
  }
  const confirm=()=>{
    if(!confirmation)return
    try{
      if(confirmation.type==='delete')repository.remove(confirmation.id)
      else repository.import(confirmation.raw,confirmation.name)
      setLibrary(readSaveLibrary(repository.store))
      setError('')
    }catch(e){setError((e as Error).message)}
    setConfirmation(undefined)
    requestAnimationFrame(()=>menu.current?.querySelector<HTMLButtonElement>('.save-slot-load:enabled,.title-import-save:enabled')?.focus())
  }
  const readImport=async(input:HTMLInputElement)=>{
    const file=input.files?.[0]
    input.value=''
    if(!file)return
    try{
      if(file.size>10*1024*1024)throw Error('存档不能超过 10 MB。')
      const raw=await file.text()
      if(!input.isConnected||input.disabled)return
      const {state}=parseSave(raw)
      setError('')
      setConfirmation({type:'import',raw,name:file.name.replace(/\.json$/i,'').slice(0,20),day:state.day,cash:state.cash})
    }catch(e){setError(`无法导入：${(e as Error).message}`)}
  }
  const exportSlot=(slot:SaveSlot)=>{
    if(toy)return
    const url=URL.createObjectURL(new Blob([slot.raw],{type:'application/json'})),a=document.createElement('a')
    a.href=url;a.download=`ptcg-${slot.id}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
  const resolveConflict=(id:string,choice:'local'|'cloud')=>{
    try{repository.resolveConflict(id,choice);setLibrary(readSaveLibrary(repository.store));setError('')}
    catch(e){setError((e as Error).message)}
  }
  return <main className="title-screen pixel-world cartoon-ui" aria-label="游戏标题页">
    <img className="title-world" src="/images/shop-rooms/cartoon/title-street.webp" alt="" fetchPriority="high"/>
    <header className="title-brand">
      <h1><img className="title-wordmark" src="/images/ptcg.svg" alt="PTCG" width="240" height="65"/><span>：可能是假的</span></h1>
      <p>宝可梦卡牌开包与卡店经营模拟器</p>
    </header>
    <div className="title-visitors" aria-hidden="true">
      <img className="title-visitor" src="/characters/title/collector.webp" width="273" height="720" alt=""/>
      <img className="title-visitor" src="/characters/title/binder.webp" width="301" height="720" alt=""/>
    </div>
    {!toy&&<div className="title-corner-tools">
      <aside className="title-feedback" aria-label="QQ群反馈入口">
        <button type="button" className="title-feedback-trigger" onClick={()=>setFeedbackOpen(true)} aria-label="查看QQ群反馈二维码">
          <img src="/images/feedback-qq.png" alt="游戏反馈群二维码，QQ群号 1074466976" />
          <span>扫码加群反馈问题</span>
        </button>
      </aside>
    </div>}
    {!toy&&feedbackOpen?<div className="title-feedback-modal" role="presentation" onClick={()=>setFeedbackOpen(false)}>
      <div className="title-feedback-dialog" role="dialog" aria-modal="true" aria-label="QQ群反馈二维码" onClick={event=>event.stopPropagation()}>
        <button type="button" className="title-feedback-close" aria-label="关闭二维码" onClick={()=>setFeedbackOpen(false)}>×</button>
        <img src="/images/feedback-qq.png" alt="游戏反馈群二维码，QQ群号 1074466976" />
        <p>扫码加群反馈问题</p>
      </div>
    </div>:null}
    <section ref={menu} onKeyDown={event=>{
      if(event.defaultPrevented||event.nativeEvent.isComposing)return
      if(event.key==='Escape'&&mode!=='home'){
        event.preventDefault()
        if(!event.repeat)confirmation?cancel():goHome()
      }
      if(mode==='home'&&['ArrowDown','ArrowUp'].includes(event.key)){
        event.preventDefault()
        const items=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('.title-menu-button:enabled'))
        const index=items.findIndex(item=>item===document.activeElement)
        items[(index+(event.key==='ArrowUp'?-1:1)+items.length)%items.length]?.focus()
      }
    }} className={`title-menu ${mode!=='home'?'title-save-menu':''}`} aria-label={mode==='home'?'主菜单':'存档管理'}>
      <span className="title-menu-hanger" aria-hidden="true"/>
      {mode==='home'?<><div className="title-menu-crest" aria-hidden="true"><i/><i/><i/></div>
        {toy&&<p className="title-sync-status" role="status" data-status={sync.status}>
          {!ready?'正在读取云端存档…':sync.status==='synced'?'云存档已同步':sync.status==='syncing'?'正在同步云存档…':sync.status==='conflict'?'云存档有版本冲突，请进入存档管理处理。':sync.message||'进度已保存在本机，等待同步。'}
        </p>}
        {latest?<button autoFocus={!homeItem} className="title-menu-button title-primary" onClick={()=>open(latest.id)}><img className="title-menu-icon-logo" src="/images/menu-continue.svg" alt=""/><span>{summaries.get(latest.id)?.bankrupt?'查看破产结局':'继续游戏'}<small>{latest.name} · 第 {summaries.get(latest.id)!.day} 天</small></span><ArrowRight size={17}/></button>:null}
        <button disabled={!ready} autoFocus={homeItem==='new'||(!latest&&!homeItem)} className={latest ? "title-menu-button" : "title-menu-button title-primary"} onClick={()=>{setMode('new');setError('')}}><img className="title-menu-icon-logo" src="/images/menu-new-game.svg" alt=""/><span>新建游戏</span><ArrowRight size={17}/></button>
        <button disabled={!ready} autoFocus={homeItem==='load'} className="title-menu-button" onClick={()=>{setMode('load');setError('')}}><img className="title-menu-icon-logo" src="/images/menu-load-save.svg" alt=""/><span>加载存档</span><ArrowRight size={17}/></button>
        {!toy&&typeof window.pokemartDesktop?.getCardArtExtensions === 'function' && <TitleResourceManager desktop={window.pokemartDesktop}/>}
        {!toy&&<button className="title-menu-button title-quit" onClick={quit}><img className="title-menu-icon-logo" src="/images/menu-exit.svg" alt=""/><span>退出游戏</span><ArrowLeft size={17}/></button>}
      </>:<>
        <header className="title-save-heading"><button aria-label={confirmation?'返回存档列表':'返回主菜单'} onClick={confirmation?cancel:goHome} autoFocus={mode==='load'}><ArrowLeft size={18}/></button><h2>{confirmation?(confirmation.type==='delete'?'删除这份存档？':'导入这份存档？'):mode==='new'?'新建游戏':'加载存档'}</h2><span>{library.slots.length} / {MAX_SAVE_SLOTS}</span></header>
        {toy&&sync.conflicts.length>0&&mode==='load'&&!confirmation&&<section className="save-confirmation" aria-label="云存档版本冲突">
          <h3>发现 {sync.conflicts.length} 份版本冲突</h3>
          <p>两份进度会保留到你作出选择。</p>
          {sync.conflicts.map(conflict=><div key={conflict.id}>
            <button className="title-menu-button" onClick={()=>resolveConflict(conflict.id,'local')}>使用本机：{conflict.local.name}</button>
            <button className="title-menu-button" onClick={()=>resolveConflict(conflict.id,'cloud')}>使用云端：{conflict.cloud.name}</button>
          </div>)}
        </section>}
        {confirmation&&<section className="save-confirmation" aria-label="存档操作确认">
          <h3>{confirmation.name}</h3>
          <p>{confirmation.type==='delete'?'删除后无法恢复。':`第 ${confirmation.day} 天 · ${money(confirmation.cash)}`}</p>
          <div>
            <button className="title-menu-button" autoFocus onClick={cancel}>{confirmation.type==='delete'?'保留存档':'取消'}</button>
            <button className="title-menu-button" data-action={confirmation.type} onClick={confirm}>{confirmation.type==='delete'?'确认删除':'确认导入'}</button>
          </div>
        </section>}
        {mode==='new'?<div className="title-new-game" onKeyDown={event=>{if(event.key==='Enter'&&event.target instanceof HTMLInputElement&&!event.nativeEvent.isComposing){event.preventDefault();create()}}}><label htmlFor="new-shop-name">存档名称</label>{toy?<select id="new-shop-name" value={name} onChange={e=>setName(e.target.value)} autoFocus>{TOY_SHOP_NAMES.map(option=><option key={option} value={option}>{option}</option>)}</select>:<input id="new-shop-name" value={name} maxLength={20} onChange={e=>setName(e.target.value)} autoFocus/>}{library.slots.length>=MAX_SAVE_SLOTS?<p role="status">存档位已满</p>:null}<button className="title-menu-button title-primary" disabled={library.slots.length>=MAX_SAVE_SLOTS} type="button" onClick={create}><Plus size={18}/><span>开始经营</span><ArrowRight size={18}/></button></div>:<div className="title-save-list" hidden={!!confirmation}>{Array.from({length:MAX_SAVE_SLOTS},(_,i)=>{
          const slot=library.slots[i],info=slot?summaries.get(slot.id):undefined
          if(!slot)return <div key={i} className="title-save-slot title-empty-slot"><span className="save-slot-number">0{i+1}</span><span>空存档位</span></div>
          return <article key={slot.id} className={`title-save-slot managed-save-slot${!info?.valid?' is-damaged':''}`}>
            <button className="save-slot-load" disabled={!info?.valid} onClick={()=>open(slot.id)} aria-label={`加载存档：${slot.name}`}>
              <span className="save-slot-number">0{i+1}</span>
              <span className="save-slot-info">
                <strong>{slot.name}</strong>
                <span>{info?.valid?`第 ${info.day} 天 · ${info.bankrupt?'已破产':'Lv.'+info.level} · ${money(info.cash)}`:'存档损坏'}</span>
                <small>{new Date(slot.updatedAt).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})}</small>
              </span>
              <Play size={17}/>
            </button>
            <div className="save-slot-actions">
              {!toy&&<button aria-label={`导出存档：${slot.name}`} onClick={()=>exportSlot(slot)}><Download size={12}/>导出</button>}
              <button aria-label={`删除存档：${slot.name}`} onClick={event=>{
                trigger.current=event.currentTarget
                setError('')
                setConfirmation({type:'delete',id:slot.id,name:slot.name})
              }}><Trash2 size={12}/>删除</button>
            </div>
          </article>
        })}</div>}
      </>}
      {!toy&&mode==='load'&&<>
        <input ref={upload} type="file" accept=".json,application/json" aria-label="选择导入存档文件" disabled={!!confirmation} hidden onChange={event=>readImport(event.currentTarget)}/>
        <button className="title-import-save" hidden={!!confirmation} disabled={library.slots.length>=MAX_SAVE_SLOTS} onClick={event=>{trigger.current=event.currentTarget;upload.current?.click()}}>
          <Plus size={14}/>导入存档
        </button>
      </>}
      {error?<p className="title-error" role="alert">{error}</p>:null}
    </section>
  </main>
}
