import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { isIP } from 'node:net'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { brotliCompressSync, constants } from 'node:zlib'
import type { Plugin } from 'vite'
import { GAME_NAME, GUIDE_LINKS, GuideLinks, TitleBrand } from '../../src/components/TitleContent'
import { buildGuides, type Guide } from './guides'

const home = {
  path: '/',
  title: '宝可梦卡牌开包模拟器与卡店经营游戏',
  description: '在《PTCG：可能是假的》里经营一家卡牌店。在线模拟日版宝可梦卡牌开包，收集单卡、鉴定品相、与顾客议价，从街角旧铺一路搬到豪华大厦顶层。',
}
const street = '/images/shop-rooms/title-street.png'

export function publicOrigin(value?: string) {
  if (!value?.trim()) return ''
  const url = new URL(value.trim())
  if (url.protocol !== 'https:' || !url.hostname.includes('.') || isIP(url.hostname) ||
      /\.(localhost|local|internal)\.?$/i.test(url.hostname) || url.username || url.password ||
      url.href !== url.origin + '/') {
    throw new Error('SITE_URL 应为公网 HTTPS 根域名，不含路径、账号、查询参数或片段')
  }
  return url.origin
}

function head(page: typeof home, origin: string) {
  const title = page.title + '｜' + GAME_NAME
  const url = origin ? origin + page.path : undefined
  const isHome = page.path === '/'
  const schema = isHome ? {
    '@type': 'VideoGame', name: GAME_NAME, genre: '模拟经营', gamePlatform: 'Web browser',
  } : {
    '@type': 'Article', headline: page.title, about: { '@type': 'VideoGame', name: GAME_NAME },
  }
  const ld = { '@context':'https://schema.org', ...schema, url, inLanguage:'zh-Hans', description:page.description }
  return renderToStaticMarkup(<>
    <title>{title}</title>
    <meta name="description" content={page.description}/>
    <meta property="og:site_name" content={GAME_NAME}/>
    <meta property="og:locale" content="zh_CN"/>
    <meta property="og:type" content={isHome ? 'website' : 'article'}/>
    <meta property="og:title" content={title}/>
    <meta property="og:description" content={page.description}/>
    {url && <>
      <link rel="canonical" href={url}/>
      <meta property="og:url" content={url}/>
      <meta property="og:image" content={origin + street}/>
      <meta property="og:image:alt" content="像素街景中的卡牌小店"/>
    </>}
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replaceAll('<', '\\u003c') }}/>
  </>)
}

function intro() {
  const screen: React.ReactElement = <main className="title-screen pixel-world cartoon-ui">
    <img className="title-world" src={street} alt="" fetchPriority="high"/>
    <TitleBrand/>
    <section className="title-menu title-intro">
      <p>{home.description}</p>
      <noscript>游玩需要开启 JavaScript。下方攻略和图鉴可直接阅读。</noscript>
    </section>
    <GuideLinks/>
  </main>
  return renderToStaticMarkup(screen)
}

function guideHtml(page: Guide, origin: string) {
  const content = renderToStaticMarkup(<>
    <header><div className="bar">
      <a href="/" className="brand">{GAME_NAME}</a><a className="play" href="/">进入游戏 →</a>
    </div></header>
    <nav aria-label="游戏攻略">{GUIDE_LINKS.map(({ path, label }) =>
      <a key={path} href={path} aria-current={page.path === path ? 'page' : page.path.startsWith(path) ? 'location' : undefined}>{label}</a>
    )}</nav>
    <main>
      <article><h1>{page.title}</h1><p className="lead">{page.description}</p>{page.body}</article>
      <footer><a href="/">回到卡店</a><a href="#top">返回页首 ↑</a></footer>
      <p className="note">本文介绍非官方模拟游戏。卡值、概率与费用仅适用于游戏，不能用来推算实体卡行情或实际开包结果。建议在电脑浏览器中游玩。</p>
    </main>
  </>)
  return '<!doctype html><html lang="zh-Hans" id="top"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="/favicon.svg">' +
    '<link rel="stylesheet" href="/guides.css">' + head(page, origin) + '</head><body>' + content + '</body></html>'
}

export function siteFiles(origin: string) {
  const files = new Map<string, string>()
  const guides = buildGuides()
  for (const guide of guides) files.set(guide.path, guideHtml(guide, origin))
  const rules = ['User-agent: *', 'Disallow: /api/', 'Disallow: /data/']
  if (origin) {
    const urls = [home, ...guides].map(p => '<url><loc>' + origin + p.path + '</loc></url>')
    files.set('/sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls.join('\n') + '\n</urlset>\n')
    rules.push('Sitemap: ' + origin + '/sitemap.xml')
  }
  files.set('/robots.txt', rules.join('\n') + '\n')
  return files
}

export function sitePlugin(value?: string): Plugin {
  const origin = publicOrigin(value)
  return {
    name: 'ptcg-static-pages',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        return html.replace('<!--site-head-->', () => head(home, origin))
          .replace('<!--title-intro-->', () => intro())
      },
    },
    configureServer(server) {
      const files = siteFiles(origin)
      server.middlewares.use((req,res,next) => {
        if (!req.url || !['GET','HEAD'].includes(req.method ?? '')) return next()
        const [path] = req.url.split('?')
        const file = files.get(path)
        if (file === undefined) {
          if (!files.has(path + '/')) return next()
          res.writeHead(301, { Location: path + '/' })
          return res.end()
        }
        const mime = path.endsWith('.txt') ? 'text/plain' : path.endsWith('.xml') ? 'application/xml' : 'text/html'
        res.setHeader('Content-Type', mime + '; charset=utf-8')
        res.end(file)
      })
    },
    generateBundle() {
      for (const [path, source] of siteFiles(origin)) {
        const fileName = path.slice(1) + (path.endsWith('/') ? 'index.html' : '')
        this.emitFile({ type:'asset', fileName, source })
      }
    },
    async writeBundle({ dir }, bundle) {
      if (!dir) return
      // Compress once at build time. Keep the originals for Electron and clients without Brotli.
      for (const name of Object.keys(bundle)) {
        if (!/^assets\/[\w.-]+\.(js|css)$/.test(name)) continue
        const file = join(dir, name)
        const data = await readFile(file)
        if (data.length < 4096) continue
        await writeFile(file + '.br', brotliCompressSync(data, {
          params: { [constants.BROTLI_PARAM_QUALITY]: 6 },
        }))
      }
    },
  }
}
