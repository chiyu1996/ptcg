import { displaySetName } from '../lib/locale'
import { Search } from './PixelIcons'
import type { ViewProps } from '../ui-types'

export function SetPicker({ p, query, setQuery }: { p: ViewProps; query?: string; setQuery?: (q: string) => void }) {
  return <div className="catalog-controls"><span className="catalog-language">日文卡池</span><label className="select-field"><span className="sr-only">选择卡牌系列</span><select value={p.setId} onChange={e => p.selectSet(e.target.value)}>{!p.sets.some(s => s.id === p.setId) ? <option value={p.setId}>{displaySetName(p.data?.set.name ?? p.setId)}</option> : null}{p.sets.map(s => <option key={s.id} value={s.id}>{s.id} · {displaySetName(s.name)}</option>)}</select></label>{setQuery ? <label className="search-field"><Search size={17} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="搜寻名称、编号…" aria-label="搜寻卡牌名称或编号" /></label> : null}</div>
}
