// Run after npm run build. Only request the local Express instance, even for production URLs.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { resolve } from 'node:path'
import { load } from 'cheerio'
import { createApp } from '../server/index.mjs'

const rootDir = resolve(process.argv[2] || '.')
const expected = process.argv[3] || process.env.SITE_URL
const server = createApp({rootDir}).listen(0, '127.0.0.1')
await once(server, 'listening')
const local = 'http://127.0.0.1:' + server.address().port
async function read(path) {
  const res = await fetch(local + path, {redirect:'manual'})
  assert.equal(res.status, 200, path)
  return res.text()
}

try {
  const robots = await read('/robots.txt')
  assert.match(robots, /^User-agent: \*$/m)
  assert.doesNotMatch(robots, /^Disallow:\s*\/\s*$/m)
  const sitemap = robots.match(/^Sitemap: (\S+)$/m)?.[1]
  const origin = sitemap ? new URL(sitemap).origin : ''
  if (expected) assert.equal(origin, new URL(expected).origin)
  const paths = new Set(['/'])
  const titles = new Set(), descriptions = new Set()
  let cards = 0
  for (const path of paths) {
    const html = await read(path)
    const $ = load(html)
    const title = $('head title').text()
    const description = $('head meta[name=description]').attr('content')
    assert.ok(title && !titles.has(title), path + ' 标题缺失或重复')
    assert.ok(description && !descriptions.has(description), path + ' 描述缺失或重复')
    titles.add(title)
    descriptions.add(description)
    assert.equal($('h1').length, 1, path)
    assert.equal($('img:not([alt])').length, 0, path)
    assert.doesNotMatch(html, /127\.0\.0\.1|localhost|noindex|<!--site-head-->/i)
    const data = JSON.parse($('script[type="application/ld+json"]').text())
    assert.equal(data['@type'], path === '/' ? 'VideoGame' : 'Article')
    const canonical = origin ? origin + path : undefined
    assert.equal($('link[rel=canonical]').attr('href'), canonical, path)
    assert.equal($('meta[property="og:url"]').attr('content'), canonical, path)
    assert.equal(data.url, canonical, path)
    if (path === '/') {
      const assets = $('script[src^="/assets/"], link[href^="/assets/"]').toArray()
      assert.ok(assets.length >= 2)
      for (const asset of assets) {
        const url = local + ($(asset).attr('src') || $(asset).attr('href'))
        const plain = await fetch(url, {headers:{'Accept-Encoding':'identity'}})
        const compressed = await fetch(url, {headers:{'Accept-Encoding':'br'}})
        assert.equal(plain.status, 200)
        assert.equal(compressed.status, 200)
        assert.equal(plain.headers.get('content-encoding'), null)
        assert.equal(compressed.headers.get('content-type'), plain.headers.get('content-type'))
        assert.match(compressed.headers.get('vary'), /Accept-Encoding/i)
        if (Number(plain.headers.get('content-length')) >= 4096) assert.equal(compressed.headers.get('content-encoding'), 'br')
        assert.ok(Buffer.from(await compressed.arrayBuffer()).equals(Buffer.from(await plain.arrayBuffer())), url)
      }
    }
    if (path !== '/') assert.equal($('script[src]').length, 0, path)
    if (path.startsWith('/guides/packs/') && path !== '/guides/packs/') {
      const count = $('table').last().find('tbody tr').length
      assert.ok(count > 0 && description.includes(count + ' 张'), path)
      cards += count
    }
    for (const a of $('a[href]').toArray()) {
      const href = new URL($(a).attr('href'), local + path)
      assert.equal(href.origin, local)
      paths.add(href.pathname)
      if (href.hash && href.pathname === path) assert.equal($(href.hash).length, 1, path + href.hash)
    }
  }
  assert.equal(paths.size, 13, '检查首页和 12 个攻略、图鉴页之间的链接')
  if (origin) {
    assert.match(origin, /^https:\/\//)
    assert.equal(sitemap, origin + '/sitemap.xml')
    const xml = load(await read('/sitemap.xml'), {xml:true})
    const urls = xml('urlset > url > loc').toArray().map(loc => xml(loc).text())
    assert.deepEqual(urls.sort(), [...paths].map(p => origin + p).sort())
  } else {
    assert.equal((await fetch(local + '/sitemap.xml')).status, 404)
  }
  for (const path of ['/missing/', '/guides/not-found/', '/api/missing']) {
    assert.equal((await fetch(local + path)).status, 404, path)
  }
  console.log('SEO 检查通过', {origin:origin || '本地', pages:paths.size, cards, sitemap:Boolean(sitemap)})
} finally {
  server.closeAllConnections()
  server.close()
}
