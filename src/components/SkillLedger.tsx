import { useState } from 'react'
import { badges, newAchievements } from '../game/achievements'
import '../styles/components/ledger-tabs.css'
import { ownerOf, SKILL_THRESHOLDS, skillLevel } from '../game/owner'
import type { GameState } from '../game/types'
import { BadgeCheck, ChevronRight, Heart } from './PixelIcons'

type Entry = { name:string; xp:number; text:string }

function SkillRow({entry}:{entry:Entry}) {
  const {name,xp,text}=entry
  const level=skillLevel(xp),next=SKILL_THRESHOLDS[level]
  return <details className="skill-row">
    <summary><b>{name}</b><strong>Lv.{level}</strong><meter min={0} max={next??Math.max(1,xp)} value={xp} aria-label={name+'经验'}/><span>{xp}{next!==undefined?' / '+next:''} XP</span></summary>
    <p>{text}</p>
  </details>
}

export function SkillLedger({state}:{state:GameState}) {
  const [tab,setTab]=useState('技能')
  const progress=state.achievements??newAchievements()
  const total=Object.keys(progress.unlocked).length
  const targets=['生意','评级'].map(category=>badges.filter(b=>b.category===category&&!progress.unlocked[b.id])
    .sort((a,b)=>progress[b.metric]/b.target-progress[a.metric]/a.target)[0]).filter(Boolean)
  const owner=ownerOf(state)
  const ownerSkills:Entry[]=[
    {name:'交易',xp:owner.conversationXp,text:'亲自议价 +6 XP，交谈 +4 XP。等级影响议价空间与客人愿意听取的报价次数。'},
    {name:'魅力',xp:owner.charmXp??0,text:'每位客人首次亲自成交 +2 XP。魅力达到 Lv.3、Lv.5 时，之后每日各多一位来客。'},
  ]
  return <div className="records-book">
    <nav>{['技能','生意','评级','暗线'].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>setTab(t)}>{t==='技能'?'店长技能':t+'成就'}</button>)}<b>★ {total} / {badges.length}</b></nav>
    {tab!=='技能'?<div className="badge-pages">{badges.filter(b=>b.category===tab).map(b=>{
      const earned=progress.unlocked[b.id],current=progress[b.metric]
      return <article key={b.id} data-earned={!!earned}>
        <span aria-hidden="true">{earned?'★':'☆'}</span>
        <div><h3>{b.name}</h3><p>{b.hint}</p><progress value={Math.min(current,b.target)} max={b.target}/></div>
        <small>{earned?'第 '+earned+' 天':b.metric==='bestSale'||b.metric==='turnover'?'¥'+current.toLocaleString('zh-CN'):current+' / '+b.target}</small>
      </article>
    })}</div>:<div className="skill-ledger">
    <section><header><h3>店长技能</h3><span><Heart size={15}/> 体力 {owner.stamina} / 100</span></header>
      {ownerSkills.map(entry=><SkillRow key={entry.name} entry={entry}/>)}
    </section>
    <section className="trophy-shelf">
      <header><h3><BadgeCheck size={19}/> 荣誉陈列架</h3><span>已获 {total} 枚</span></header>
      <div className="trophy-display">
        <img src="/images/shop-tools/trophy.svg" alt=""/>
        <div>{['生意','评级','暗线'].map(category=>{
          const group=badges.filter(b=>b.category===category)
          return <button key={category} onClick={()=>setTab(category)}>{category}
            <span>{group.map(b=><i key={b.id} title={b.name} data-earned={!!progress.unlocked[b.id]}>{progress.unlocked[b.id]?'★':'☆'}</i>)}</span>
            <b>{group.filter(b=>progress.unlocked[b.id]).length}/{group.length}</b>
          </button>
        })}</div>
      </div>
      <h3>{targets.length?'下一枚徽章':'经营与评级徽章已集齐'}</h3>
      {targets.map(b=><button key={b.id} className="badge-target" onClick={()=>setTab(b.category)}>
        <strong>{b.name}</strong><span>{b.hint}</span><ChevronRight size={14}/>
        <progress aria-label={b.name} value={progress[b.metric]} max={b.target}/>
      </button>)}
    </section>
  </div>}</div>
}
