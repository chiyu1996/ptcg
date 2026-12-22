import { simplifiedChinese } from './locale'

export type CatalogSources = { primary: string; backup?: string }

export function catalogSources(apiUrl: string, dataUrl: string, preferLocal = false, staticSite = import.meta.env.VITE_STATIC_SITE === 'true'): CatalogSources {
  if (staticSite) return { primary: dataUrl }
  return preferLocal ? { primary: dataUrl, backup: apiUrl } : { primary: apiUrl, backup: dataUrl }
}

export async function getJSON<T>(url: string, signal: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal, headers: { Accept: 'application/json' } })
  const isJSON = /^application\/(?:[\w.-]+\+)?json(?:\s*;|$)/i.test(res.headers.get('content-type') ?? '')
  if (!res.ok) {
    const error = isJSON ? await res.json().catch(() => ({})) : {}
    throw new Error(typeof error?.error === 'string' ? simplifiedChinese(error.error) : `资料来源暂时无法使用（${res.status}）`)
  }
  if (!isJSON) throw new Error('资料服务未回传 JSON，请稍后重新载入。')
  try { return await res.json() }
  catch (error) {
    if (signal.aborted) throw error
    throw new Error('资料服务回传的 JSON 格式异常，请稍后重新载入。')
  }
}

export async function getCatalogJSON<T>(url: string, backup: string | undefined, signal: AbortSignal): Promise<T> {
  try { return await getJSON<T>(url, signal) }
  catch (primaryError) {
    if (signal.aborted) throw primaryError
    if (!backup) throw primaryError
    try { return await getJSON<T>(backup, signal) }
    catch (backupError) {
      if (signal.aborted) throw backupError
      if (primaryError instanceof TypeError) throw new Error('卡牌服务暂时无法连线，且此系列没有可用的本地备份。请稍后重试或选择其他系列。')
      throw primaryError
    }
  }
}
