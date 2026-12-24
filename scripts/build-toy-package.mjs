import { readFile, readdir, rm, mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import sharp from 'sharp'
import { createZip } from './toy-package-format.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const staging = path.join(root, '.cache', 'toy-build')
const packageJSON = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'))
const releaseRoot = path.join(root, 'release')
const previewDirectory = path.join(releaseRoot, `PTCG-${packageJSON.version}-toy`)
const archivePath = path.join(releaseRoot, `PTCG-${packageJSON.version}-toy.zip`)
const reportPath = path.join(releaseRoot, `PTCG-${packageJSON.version}-toy-report.json`)
const MAX_ENTRY_BYTES = 1024 * 1024
const MAX_PACKAGE_BYTES = 50 * 1024 * 1024

const allowedExtensions = new Set([
  '.html', '.htm', '.js', '.mjs', '.css', '.json',
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.svg', '.ico',
  '.mp3', '.wav', '.ogg', '.m4a', '.aac', '.ogg',
  '.woff', '.woff2', '.ttf', '.otf',
])
const generatedOrDocumentationExtensions = new Set(['.br', '.gz', '.map', '.md'])
const localAssetRoots = /["'`]\/(?:audio|data|images|characters|card-art-web)\//g

async function filesUnder(directory, base = directory) {
  const files = []
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name)
    if (entry.isDirectory()) files.push(...await filesUnder(file, base))
    else if (entry.isFile()) files.push({
      name: path.relative(base, file).replaceAll('\\', '/'),
      file,
    })
  }
  return files
}

function makeAssetPathsRelative(extension, source) {
  if (extension === '.html' || extension === '.htm') {
    return source
      .replace(/(\b(?:src|href|poster)=["'])\/(?=(?:audio|data|images|characters|card-art-web)\/|favicon\.)/gi, '$1./')
  }
  if (extension === '.css') {
    return source.replace(/url\(\s*(["']?)\/(?=(?:audio|data|images|characters|card-art-web)\/|favicon\.)/gi, 'url($1./')
  }
  if (extension === '.js' || extension === '.mjs') {
    // Vite rewrites imported assets, but runtime paths assembled in application
    // code remain root-relative. Toy serves each work below its own URL, so those
    // literals must resolve beside index.html.
    return source.replace(/(["'`])\/(?=(?:audio|data|images|characters|card-art-web)\/|favicon\.)/g, '$1./')
  }
  return source
}

async function optimizeRaster(name, data) {
  const extension = path.extname(name).toLowerCase()
  if (!['.webp', '.jpg', '.jpeg', '.png'].includes(extension) || name.startsWith('card-art-web/')) return data
  const input = sharp(data, { animated: false })
  const metadata = await input.metadata()
  if ((metadata.pages ?? 1) > 1) return data
  const character = name.startsWith('characters/')
  const room = name.startsWith('images/shop-rooms/')
  const maxWidth = character ? 600 : room ? 1600 : 1600
  const resized = sharp(data).resize({ width: maxWidth, withoutEnlargement: true })
  let output
  if (extension === '.webp') {
    output = await resized.webp({
      quality: room ? 78 : character ? 76 : 82,
      alphaQuality: 80,
      effort: 5,
      smartSubsample: true,
    }).toBuffer()
  } else if (extension === '.png') {
    output = await resized.png({ palette: true, quality: 78, compressionLevel: 9, effort: 8 }).toBuffer()
  } else {
    output = await resized.jpeg({ quality: 80, mozjpeg: true, chromaSubsampling: '4:2:0' }).toBuffer()
  }
  return output.length < data.length ? output : data
}

function assertPackagedReferences(entries) {
  const names = new Set(entries.map(entry => entry.name))
  const problems = []
  for (const entry of entries) {
    const extension = path.extname(entry.name).toLowerCase()
    if (!['.html', '.htm', '.css'].includes(extension)) continue
    const text = entry.data.toString('utf8')
    const values = extension === '.css'
      ? Array.from(text.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi), match => match[1])
      : Array.from(text.matchAll(/\b(?:src|href)=["']([^"']+)["']/gi), match => match[1])
    for (const value of values) {
      if (/^(?:https?:|data:|blob:|#|mailto:|tel:)/i.test(value) || value.startsWith('//')) continue
      const pathname = value.split(/[?#]/, 1)[0]
      if (!pathname) continue
      const relative = pathname.startsWith('/')
        ? pathname.slice(1)
        : path.posix.normalize(path.posix.join(path.posix.dirname(entry.name), pathname))
      if (!names.has(relative)) problems.push(`${entry.name} -> ${value}`)
    }
  }
  if (problems.length) throw new Error(`Toy 包缺少被引用文件：\n${problems.join('\n')}`)
  for (const entry of entries) {
    if (!/\.(?:js|mjs|css)$/.test(entry.name)) continue
    const text = entry.data.toString('utf8')
    const absolute = text.match(localAssetRoots)
    if (absolute) throw new Error(`${entry.name} 仍包含根路径资源 ${absolute[0].slice(1)}`)
  }
}

await rm(staging, { recursive: true, force: true })
process.env.VITE_STATIC_SITE = 'true'
process.env.VITE_TARGET = 'toy'

try {
  await build({
    root,
    configFile: path.join(root, 'vite.toy.config.ts'),
    mode: 'production',
    base: './',
    logLevel: 'warn',
    build: {
      outDir: staging,
      emptyOutDir: true,
      sourcemap: false,
    },
  })

  const entries = []
  let rasterBefore = 0
  let rasterAfter = 0
  for (const item of await filesUnder(staging)) {
    const extension = path.extname(item.name).toLowerCase()
    if (generatedOrDocumentationExtensions.has(extension)) continue
    if (!allowedExtensions.has(extension)) throw new Error(`Toy 不接收此文件类型：${item.name}`)
    const original = await readFile(item.file)
    let transformed = ['.html', '.htm', '.css', '.js', '.mjs'].includes(extension)
      ? makeAssetPathsRelative(extension, original.toString('utf8'))
      : original
    if (item.name === 'index.html' && typeof transformed === 'string') {
      // Toy builds use locally available fonts and bundled artwork. Remove
      // third-party stylesheet/preconnect tags so a page load makes no request
      // to font or card-image providers before the visitor even starts.
      transformed = transformed.replace(/\s*<link\b[^>]*href=["']https?:\/\/[^"']+["'][^>]*>\s*/gi, '\n')
      // Toy exposes its official bridge as window.toy. The browser fallback
      // remains functional when this script is unavailable or reports !available().
      transformed = transformed.replace('</head>', '  <script src="https://s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js"></script>\n  </head>')
    }
    let data = typeof transformed === 'string'
      ? Buffer.from(transformed, 'utf8')
      : original
    if (['.webp', '.jpg', '.jpeg', '.png'].includes(extension) && !item.name.startsWith('card-art-web/')) {
      rasterBefore += data.length
      data = await optimizeRaster(item.name, data)
      rasterAfter += data.length
    }
    entries.push({ name: item.name, data })
  }

  const index = entries.find(entry => entry.name === 'index.html')
  if (!index) throw new Error('构建产物根目录缺少 index.html。')
  if (index.data.length >= MAX_ENTRY_BYTES) {
    throw new Error(`index.html 为 ${(index.data.length / 1024).toFixed(1)} KiB，Toy 上限为 1024 KiB。`)
  }
  assertPackagedReferences(entries)

  const archive = createZip(entries)
  if (archive.length > MAX_PACKAGE_BYTES) {
    throw new Error(`Toy ZIP 为 ${(archive.length / 1024 / 1024).toFixed(1)} MiB，超过 50 MiB。`)
  }

  await mkdir(releaseRoot, { recursive: true })
  await rm(previewDirectory, { recursive: true, force: true })
  await mkdir(previewDirectory, { recursive: true })
  await Promise.all(entries.map(async entry => {
    const target = path.join(previewDirectory, ...entry.name.split('/'))
    await mkdir(path.dirname(target), { recursive: true })
    await writeFile(target, entry.data)
  }))
  await Promise.all([
    writeFile(archivePath, archive),
    writeFile(reportPath, JSON.stringify({
      version: packageJSON.version,
      entry: 'index.html',
      entryBytes: index.data.length,
      archiveBytes: archive.length,
      uncompressedBytes: entries.reduce((sum, entry) => sum + entry.data.length, 0),
      limits: { entryBytes: MAX_ENTRY_BYTES, archiveBytes: MAX_PACKAGE_BYTES },
      previewUrl: '/toy/preview/index.html',
      remoteCardArtEnabled: process.env.VITE_TOY_ALLOW_REMOTE_ART === 'true',
      visitorWatermarkRequired: true,
      files: entries
        .map(entry => ({ name: entry.name, bytes: entry.data.length }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    }, null, 2) + '\n'),
  ])

  console.log(`已生成 ${path.relative(root, archivePath)}（${(archive.length / 1024 / 1024).toFixed(1)} MiB，${entries.length} 个文件）`)
  console.log(`已保留 Toy 子路径构建目录 ${path.relative(root, previewDirectory)}`)
  console.log(`入口 index.html：${(index.data.length / 1024).toFixed(1)} KiB`)
  console.log(`Toy 图片优化：${(rasterBefore / 1024 / 1024).toFixed(1)} MiB → ${(rasterAfter / 1024 / 1024).toFixed(1)} MiB`)
} finally {
  await rm(staging, { recursive: true, force: true })
}
