import { useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, Download, Play, Plus, Trash2 } from './PixelIcons'
import { Modal } from './Modal'
import { createSaveSlot, deleteSaveSlot, importSaveSlot, loadSaveSlot, MAX_SAVE_SLOTS, readSaveLibrary, saveSlotSummary } from '../game/save-slots'
import { parseSave } from '../game/storage'
import type { SaveSlot } from '../game/save-slots'
import type { SaveLibrary } from '../game/save-slots'
import type { GameState } from '../game/types'
import { money } from '../game/catalog'
import { levelOf } from '../game/progression'
import { GuideLinks, TitleBrand } from './TitleContent'

export interface ActiveGame {slotId:string;state:GameState;warning?:string}


export function TitleScreen({start,quit}:{start:(game:ActiveGame)=>void;quit:()=>void}) {
  const [initial]=useState(()=>{try{return{library:readSaveLibrary(),error:''}}catch(e){return{library:{version:1 as const,slots:[]},error:(e as Error).message}}})
  const [library,setLibrary]=useState<SaveLibrary>(initial.library)
  const [mode,setMode]=useState<'home'|'new'|'load'>('home')
  const upload=useRef<HTMLInputElement>(null)
  const [importing,setImporting]=useState<{raw:string;name:string;day:number;cash:number}|null>(null)
  const [name,setName]=useState('我的小店'),[error,setError]=useState(initial.error),[deleting,setDeleting]=useState<string>()
  const summaries=useMemo(()=>new Map(library.slots.map(slot=>[slot.id,saveSlotSummary(slot)])),[library])
  const latest=library.slots.find(s=>s.id===library.activeId&&summaries.get(s.id)?.valid)??[...library.slots].sort((a,b)=>b.updatedAt-a.updatedAt).find(s=>summaries.get(s.id)?.valid)
  const open=(id:string)=>{try{const loaded=loadSaveSlot(id);start({slotId:id,state:loaded.state,warning:loaded.warning})}catch(e){setError((e as Error).message)}}
  const create=()=>{try{const slot=createSaveSlot(name);open(slot.id)}catch(e){setError((e as Error).message)}}
  const target=library.slots.find(s=>s.id===deleting)
  const exportSlot=(slot:SaveSlot)=>{
    const url=URL.createObjectURL(new Blob([slot.raw],{type:'application/json'})),a=document.createElement('a')
    a.href=url;a.download=`ptcg-${slot.id}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
  return <main className="title-screen pixel-world cartoon-ui" aria-label="游戏标题页">
    <img className="title-world" src="/images/shop-rooms/title-street.png" alt="" fetchPriority="high"/>
    <TitleBrand />
    <img className="title-visitor title-visitor-one" src="/trainers/standing/red.png" alt=""/><img className="title-visitor title-visitor-two" src="/trainers/standing/cynthia.png" alt=""/>
    <section className={`title-menu ${mode!=='home'?'title-save-menu':''}`} aria-label={mode==='home'?'主菜单':'存档管理'}>
      <span className="title-menu-hanger" aria-hidden="true"/>
      {mode==='home'?<><div className="title-menu-crest" aria-hidden="true"><i/><i/><i/></div>
        {latest?<button className="title-menu-button title-primary" onClick={()=>open(latest.id)}><Play size={19}/><span>继续游戏<small>{latest.name} · 第 {summaries.get(latest.id)!.day} 天</small></span><ArrowRight size={17}/></button>:null}
        <button className={latest ? "title-menu-button" : "title-menu-button title-primary"} onClick={()=>{setMode('new');setError('')}}><Plus size={19}/><span>新建游戏</span><ArrowRight size={17}/></button>
        <button className="title-menu-button" onClick={()=>{setMode('load');setError('')}}><BookOpen size={19}/><span>加载存档</span><ArrowRight size={17}/></button>
        <button className="title-menu-button title-quit" onClick={quit}><ArrowLeft size={18}/><span>退出游戏</span></button>
      </>:<><header className="title-save-heading"><button aria-label="返回主菜单" onClick={()=>{setMode('home');setError('')}}><ArrowLeft size={18}/></button><h2>{mode==='new'?'新建游戏':'加载存档'}</h2><span>{library.slots.length} / {MAX_SAVE_SLOTS}</span></header>
        {mode==='new'?<form className="title-new-game" onSubmit={e=>{e.preventDefault();create()}}><label htmlFor="new-shop-name">存档名称</label><input id="new-shop-name" value={name} maxLength={20} onChange={e=>setName(e.target.value)} autoFocus/>{library.slots.length>=MAX_SAVE_SLOTS?<p role="status">存档位已满</p>:null}<button className="title-menu-button title-primary" disabled={library.slots.length>=MAX_SAVE_SLOTS} type="submit"><Plus size={18}/><span>开始经营</span><ArrowRight size={18}/></button></form>:<div className="title-save-list">{Array.from({length:MAX_SAVE_SLOTS},(_,i)=>{
          const slot=library.slots[i],info=slot?summaries.get(slot.id):undefined
          return slot?<article key={slot.id} className={`title-save-slot managed-save-slot${!info?.valid?' is-damaged':''}`}><button className="save-slot-load" disabled={!info?.valid} onClick={()=>open(slot.id)} aria-label={`加载存档：${slot.name}`}><span className="save-slot-number">0{i+1}</span><span className="save-slot-info"><strong>{slot.name}</strong><span>{info?.valid?`第 ${info.day} 天 · Lv.${levelOf(info.xp)} · ${money(info.cash)}`:'存档损坏'}</span><small>{new Date(slot.updatedAt).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})}</small></span><Play size={17}/></button><div className="save-slot-actions"><button aria-label={`导出存档：${slot.name}`} onClick={()=>exportSlot(slot)}><Download size={12}/>导出</button><button aria-label={`删除存档：${slot.name}`} onClick={()=>setDeleting(slot.id)}><Trash2 size={12}/>删除</button></div></article>:<div key={i} className="title-save-slot title-empty-slot"><span className="save-slot-number">0{i+1}</span><span>空存档位</span></div>
        })}</div>}
      </>}
      {mode==='load'?<><input ref={upload} type="file" accept=".json,application/json" aria-label="选择导入存档文件" hidden onChange={async event=>{const file=event.currentTarget.files?.[0];event.currentTarget.value='';if(!file)return;try{if(file.size>10*1024*1024)throw Error('存档不能超过 10 MB。');const raw=await file.text(),result=parseSave(raw);setImporting({raw,name:file.name.replace(/\.json$/i,'').slice(0,20),day:result.state.day,cash:result.state.cash})}catch(e){setError(`无法导入：${(e as Error).message}`)}}}/><button className="title-import-save" disabled={library.slots.length>=MAX_SAVE_SLOTS} onClick={()=>upload.current?.click()}><Plus size={14}/>导入存档</button></>:null}
      {error?<p className="title-error" role="alert">{error}</p>:null}
    </section>
    {mode==='home'&&!window.pokemartDesktop?<GuideLinks />:null}
    {importing?<Modal title="导入这份存档？" onClose={()=>setImporting(null)}><div className="scene-rule-copy"><p>第 {importing.day} 天 · {money(importing.cash)}</p><div className="scene-modal-actions"><button className="button secondary" onClick={()=>setImporting(null)}>取消</button><button className="button primary" onClick={()=>{try{importSaveSlot(importing.raw,importing.name);setLibrary(readSaveLibrary());setImporting(null);setError('')}catch(e){setImporting(null);setError((e as Error).message)}}}>确认导入</button></div></div></Modal>:null}
    {target?<Modal title="删除这份存档？" onClose={()=>setDeleting(undefined)}><div className="title-delete-confirm"><h3>{target.name}</h3><p>删除后无法恢复。</p><div className="scene-modal-actions"><button className="button secondary" autoFocus onClick={()=>setDeleting(undefined)}>保留存档</button><button className="button danger" onClick={()=>{try{deleteSaveSlot(target.id);setLibrary(readSaveLibrary());setDeleting(undefined)}catch(e){setDeleting(undefined);setError((e as Error).message)}}}>确认删除</button></div></div></Modal>:null}
  </main>
}
