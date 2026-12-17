import { afterEach, expect, it, vi } from 'vitest'
import { getCatalogJSON, getJSON } from './catalog-client'

const signal = () => new AbortController().signal
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

afterEach(() => vi.unstubAllGlobals())

it('keeps the upstream error when a missing backup returns the SPA HTML page', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(json({ error: '官方来源维护中' }, 502)).mockResolvedValueOnce(new Response('<!doctype html><html></html>', { headers: { 'Content-Type': 'text/html' } })))
  await expect(getCatalogJSON('/api/sets/PMCG1?lang=ja', '/data/ja-PMCG1.json', signal())).rejects.toThrow('官方来源维护中')
})

it('returns a meaningful response error for successful HTML instead of a JSON syntax error', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<!doctype html>', { headers: { 'Content-Type': 'text/html' } })))
  await expect(getJSON('/api/sets', signal())).rejects.toThrow('资料服务未回传 JSON')
})

it('requests JSON so a missing development backup does not trigger HTML navigation fallback', async () => {
  const fetchMock = vi.fn().mockResolvedValue(json({ sets: [] }))
  vi.stubGlobal('fetch', fetchMock)
  await getJSON('/data/sets-ja.json', signal())
  expect(fetchMock.mock.calls[0][1].headers).toEqual({ Accept: 'application/json' })
})

it('can load a valid local backup when the API is unavailable', async () => {
  const data = { set: { id: 'SV8a' }, cards: [{ id: 'SV8a-001' }] }
  vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValueOnce(json(data)))
  await expect(getCatalogJSON('/api/sets/SV8a?lang=ja', '/data/ja-SV8a.json', signal())).resolves.toEqual(data)
})

it('does not fetch a backup after the selection request has been aborted', async () => {
  const abort = new AbortController()
  abort.abort()
  const fetchMock = vi.fn().mockRejectedValue(abort.signal.reason)
  vi.stubGlobal('fetch', fetchMock)
  await expect(getCatalogJSON('/api/sets/SV8a?lang=ja', '/data/ja-SV8a.json', abort.signal)).rejects.toMatchObject({ name: 'AbortError' })
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

it('handles malformed JSON without exposing raw parser errors', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{broken', { headers: { 'Content-Type': 'application/json' } })))
  await expect(getJSON('/api/sets', signal())).rejects.toThrow('资料服务回传的 JSON 格式异常')
})
