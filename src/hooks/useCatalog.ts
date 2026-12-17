import { useEffect, useState } from 'react'
import { CURATED_PACKS } from '../game/pack-catalog'
import type { Card, CatalogSet, Language, SetResponse } from '../game/types'
import { getCatalogJSON } from '../lib/catalog-client'
import { simplifiedChinese } from '../lib/locale'

const setCache = new Map<string, SetResponse>()
const indexCache = new Map<Language, CatalogSet[]>()

// Shop events must not depend on which booster was selected before a save.
// Use the same local sets, in the same order, for every business day.
let marketCards: Card[] | undefined
export function useMarketCatalog() {
  const [cards,setCards]=useState(marketCards)
  const [failed,setFailed]=useState(false)
  const [revision,retry]=useState(0)
  useEffect(()=>{
    if(marketCards){setCards(marketCards);return}
    const controller=new AbortController()
    const {signal}=controller
    setFailed(false)
    Promise.all(CURATED_PACKS.map(async ({id})=>{
      const set=await getCatalogJSON<SetResponse>(`/data/ja-${id}.json`,`/api/sets/${id}?lang=ja`,signal)
      const sources=set.cards.filter(c=>c.language==='ja'&&c.setId===id&&c.image&&c.source)
      if(!sources.length)throw new Error('经营卡池为空')
      return sources
    })).then(sets=>{
      if(signal.aborted)return
      marketCards=sets.flat()
      setCards(marketCards)
    }).catch(()=>{if(!signal.aborted)setFailed(true)})
    return ()=>controller.abort()
  },[revision])
  return {cards,failed,retry:()=>retry(v=>v+1)}
}

export function useCatalog(setId: string) {
  const language = 'ja' as const
  const [sets, setSets] = useState<CatalogSet[]>(indexCache.get(language) ?? [])
  const [data, setData] = useState<SetResponse | undefined>(setCache.get(`${language}:${setId}`))
  const [loading, setLoading] = useState(!data)
  const [error, setError] = useState('')
  const [indexError, setIndexError] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    const abort = new AbortController()
    const cached = indexCache.get(language)
    setSets(cached ?? [])
    setIndexError('')
    if (cached && revision === 0) return
    getCatalogJSON<{ sets: CatalogSet[] }>(`/api/sets?lang=${language}${revision > 0 ? '&refresh=1' : ''}`, `/data/sets-${language}.json`, abort.signal)
      .then(r => { if (!Array.isArray(r.sets)) throw new Error('系列资料格式异常'); const japanese = r.sets.filter(s => s.language === language); indexCache.set(language, japanese); setSets(japanese) })
      .catch(e => { if (!abort.signal.aborted) setIndexError(e.message) })
    return () => abort.abort()
  }, [language, revision])
  useEffect(() => {
    const abort = new AbortController()
    const key = `${language}:${setId}`
    const cached = setCache.get(key)
    setData(cached); setError(''); setLoading(!cached)
    if (cached && revision === 0) return
    getCatalogJSON<SetResponse>(`/api/sets/${encodeURIComponent(setId)}?lang=${language}${revision > 0 ? '&refresh=1' : ''}`, `/data/${language}-${encodeURIComponent(setId)}.json`, abort.signal)
      .then(r => {
        if (!r.set || r.set.language !== language || !Array.isArray(r.cards)) throw new Error('日文卡池资料格式异常')
        const response = { ...r, warning: r.warning ? simplifiedChinese(r.warning) : undefined, cards: r.cards.filter(c => c.image && c.language === language) }
        setCache.set(key, response); setData(response); setLoading(false)
      })
      .catch(e => { if (!abort.signal.aborted) { setError(e.message); setLoading(false) } })
    return () => abort.abort()
  }, [language, setId, revision])
  const currentData = data?.set.language === language && data.set.id.toUpperCase() === setId.toUpperCase() ? data : undefined
  return { sets, data: currentData, loading: loading || (!currentData && !error), error, indexError, retry: () => setRevision(n => n + 1) }
}
