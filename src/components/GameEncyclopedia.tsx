import { useEffect, useMemo, useRef, useState } from 'react'
import { visibleEncyclopediaArticles, ENCYCLOPEDIA_CATEGORIES } from '../data/encyclopedia'
import { featureUnlocked } from '../game/unlocks'
import { levelOf } from '../game/progression'
import { starterSupportRemaining } from '../game/pack-support'
import { money } from '../game/catalog'
import type { GameState } from '../game/types'
import type { EncyclopediaCategory } from '../data/encyclopedia'
import { ArrowRight, ArrowUpRight, Search, X } from './PixelIcons'
import { GamePage } from './GameNotebook'
import { SkillLedger } from './SkillLedger'
import Catalog from '../pages/Catalog'
import { CURATED_PACKS, curatedPack } from '../game/pack-catalog'
import { LoadingState } from './LoadingState'
import type { ViewProps } from '../ui-types'
import '../styles/components/game-encyclopedia.css'

const makeSearchIndex = (articles:ReturnType<typeof visibleEncyclopediaArticles>) => articles.map(article => ({
  article,
  text: [article.title, article.summary, article.keywords, ...article.sections.flatMap(section => [
    section.heading, ...(section.paragraphs ?? []), ...(section.steps ?? []), section.note ?? '',
    ...(section.table?.rows.flat() ?? []),
  ])].join(' ').toLocaleLowerCase('zh-CN'),
}))

export function GameEncyclopedia({ state, catalog, onClose, initialArticle }: { state: GameState; catalog: ViewProps; onClose: () => void; initialArticle?: string }) {
  const articles=useMemo(()=>visibleEncyclopediaArticles(state),[state.premises,state.legacyUnlockLevel,state.revenue])
  const categoryLabel=(id:EncyclopediaCategory)=>id==='grading'&&!featureUnlocked(state,'grading')?'品相检查':id==='staff'&&!featureUnlocked(state,'staff')?'店主本领':ENCYCLOPEDIA_CATEGORIES.find(c=>c.id===id)?.label
  const searchIndex=useMemo(()=>makeSearchIndex(articles),[articles])
  const [view, setView] = useState<'manual'|'catalog'|'skills'>(initialArticle === 'card-catalog' ? 'catalog' : 'manual')
  const initial = articles.find(article => article.id === initialArticle)
  const [category, setCategory] = useState<EncyclopediaCategory | 'all'>(initial?.category ?? 'all')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(initial?.id ?? articles[0].id)
  const search = useRef<HTMLInputElement>(null)
  const reader = useRef<HTMLElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const opener = useRef(document.activeElement instanceof HTMLElement ? document.activeElement : null)
  const terms = query.trim().toLocaleLowerCase('zh-CN').split(/\s+/).filter(Boolean)
  const matches = searchIndex.filter(entry => (category === 'all' || entry.article.category === category) && terms.every(term => entry.text.includes(term))).map(entry => entry.article)
  const article = matches.find(entry => entry.id === selected) ?? matches[0]

  useEffect(() => {
    reader.current?.scrollTo({ top: 0 })
  }, [article?.id])
  useEffect(() => {
    const previous = opener.current
    return () => { requestAnimationFrame(() => { if (previous?.isConnected) previous.focus({ preventScroll: true }) }) }
  }, [])

  const openRelated = (id: string) => {
    setCategory('all')
    setQuery('')
    setSelected(id)
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }))
  }

  return <GamePage title="游戏百科" scene="encyclopedia" state={state} back={onClose}>
    <div className="encyclopedia-topbar">
    <nav className="encyclopedia-modes" aria-label="百科内容"><button aria-pressed={view==='manual'} onClick={()=>setView('manual')}>店长手册</button><button aria-pressed={view==='skills'} onClick={()=>setView('skills')}>技能册</button><button aria-pressed={view==='catalog'} onClick={()=>setView('catalog')}>宝可梦卡牌图鉴</button></nav>
    {view === 'manual' && <div className="encyclopedia-search"><Search size={17}/><input ref={search} type="search" aria-label="搜索游戏百科" placeholder="搜索手册" value={query} onChange={event => { setQuery(event.target.value); setCategory('all') }}/>{query && <button aria-label="清空百科搜索" onClick={() => { setQuery(''); search.current?.focus() }}><X size={13}/></button>}</div>}
    {view === 'catalog' && <select className="dex-series" aria-label="图鉴系列" value={catalog.setId} onChange={e=>catalog.selectSet(e.target.value)}>
      {!curatedPack(catalog.setId)&&<option value={catalog.setId}>{catalog.setId}</option>}
      {CURATED_PACKS.map(pack=><option key={pack.id} value={pack.id}>{pack.id} · {pack.name}</option>)}
    </select>}
    </div>
    {view==='skills'?<SkillLedger state={state}/>:view==='catalog'?<div className="encyclopedia-catalog in-notebook">
      {catalog.data&&!catalog.loading?<Catalog key={catalog.setId} {...catalog}/>:<LoadingState {...catalog}/>}
    </div>:<>
    <div className="game-encyclopedia">
      <nav className="encyclopedia-categories" aria-label="百科分类">
        <button aria-pressed={category === 'all'} onClick={() => setCategory('all')}>全部词条</button>
        {ENCYCLOPEDIA_CATEGORIES.filter(c=>articles.some(a=>a.category===c.id)).map(entry => <button key={entry.id} aria-pressed={category === entry.id} onClick={() => setCategory(entry.id)}>{entry.id==='grading'&&!featureUnlocked(state,'grading')?'品相检查':entry.id==='staff'&&!featureUnlocked(state,'staff')?'店主本领':entry.label}</button>)}
      </nav>
      <div className="encyclopedia-book">
        <nav className="encyclopedia-index" aria-label="百科词条目录">
          <div className="encyclopedia-index-heading"><span>{query.trim() ? '搜索结果' : '手册目录'}</span><span role="status" aria-live="polite">{matches.length} 篇</span></div>
          <div className="encyclopedia-index-list">{matches.map((entry) => <button key={entry.id} aria-current={article?.id === entry.id ? 'page' : undefined} onClick={() => setSelected(entry.id)}><span>{entry.title}</span><ArrowRight size={12}/></button>)}</div>
        </nav>
        {article ? <article ref={reader} className="encyclopedia-reader" aria-labelledby="encyclopedia-article-title" data-article={article.id} key={article.id}>
          <header className="encyclopedia-article-heading"><span>{categoryLabel(article.category)}</span><h3 id="encyclopedia-article-title" ref={heading} tabIndex={-1}>{article.title}</h3><p>{article.summary}</p></header>
          {article.id === 'support' && <p className="encyclopedia-context">本存档剩余扶持开包次数：<strong>{starterSupportRemaining(state)}</strong> 次。仅太晶庆典 ex 可获补贴。</p>}
          {article.id === 'grading' && <p className="encyclopedia-context">当前店铺 Lv.{levelOf(state)} · 累计营业额 {money(state.revenue)}。各机构按下表门槛开放。</p>}
          {article.sections.map(section => <section className="encyclopedia-section" key={section.heading}>
            <h4>{section.heading}</h4>
            {section.paragraphs?.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
            {section.steps && <ol>{section.steps.map(step => <li key={step}>{step}</li>)}</ol>}
            {section.table && <table><caption className="sr-only">{section.heading}</caption><thead><tr>{section.table.headers.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody>{section.table.rows.map(row => <tr key={row[0]}>{row.map((value, index) => index === 0 ? <th key={index} scope="row">{value}</th> : <td key={index}>{value}</td>)}</tr>)}</tbody></table>}
            {section.note && <aside className="encyclopedia-note">{section.note}</aside>}
            {section.links && <div className="encyclopedia-links">{section.links.map(link => <a key={link.href} href={link.href} target="_blank" rel="noreferrer">{link.label}<ArrowUpRight size={12}/></a>)}</div>}
          </section>)}
          <footer className="encyclopedia-related"><span>相关词条</span>{article.related.map(id => { const related = articles.find(entry => entry.id === id); return related ? <button key={id} onClick={() => openRelated(id)}>{related.title}<ArrowRight size={12}/></button> : null })}</footer>
        </article> : <div className="encyclopedia-empty"><Search size={32}/><h3>未找到词条</h3><button onClick={() => { setQuery(''); setCategory('all'); search.current?.focus() }}>查看全部词条 <ArrowRight size={14}/></button></div>}
      </div>
    </div>
    </>}
  </GamePage>
}
