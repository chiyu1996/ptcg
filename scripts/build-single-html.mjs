import { readFile, readdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { build } from 'vite'

const root = fileURLToPath(new URL('../', import.meta.url))
const temporary = path.join(root, '.cache', 'single-html-build')
const packageJSON = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'))
const output = path.join(root, 'release', `PTCG-${packageJSON.version}-single.html`)

const mime = {
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.ogg': 'audio/ogg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.webp': 'image/webp',
}

async function filesUnder(directory, base = directory) {
  const files = []
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name)
    if (entry.isDirectory()) files.push(...await filesUnder(file, base))
    else files.push('/' + path.relative(base, file).replaceAll('\\', '/'))
  }
  return files
}

async function embeddedFile(publicRoot, publicPath, optimizeRaster = false) {
  const extension = path.extname(publicPath).toLowerCase()
  let type = extension === '.json' ? 'application/json' : mime[extension]
  if (!type) return
  let bytes = await readFile(path.join(publicRoot, publicPath))
  // PNG portraits make up most of the single-file download. Embedding a
  // transparent WebP preserves the original URL map while avoiding a very
  // large Base64 expansion; source files in public/ remain unchanged.
  if (optimizeRaster && extension === '.png') {
    const webp = await sharp(bytes).webp({ quality: 82, effort: 6, alphaQuality: 85, smartSubsample: true }).toBuffer()
    if (webp.length < bytes.length) {
      bytes = webp
      type = 'image/webp'
    }
  }
  return `data:${type};base64,${bytes.toString('base64')}`
}

function normalizeAssetURL(value) {
  if (!value || /^(?:data|blob|https?):/i.test(value)) return ''
  let name = value.trim().split(/[?#]/, 1)[0]
  try {
    if (name.startsWith('file:')) name = new URL(name).pathname
  } catch {}
  name = name.replace(/\.\.\/images\//g, '/images/')
  if (!name.startsWith('/')) name = '/' + name.replace(/^\.\//, '')
  return name.replace(/\/{2,}/g, '/')
}

await rm(temporary, { recursive: true, force: true })
process.env.VITE_STATIC_SITE = 'true'

await build({
  root,
  configFile: path.join(root, 'vite.config.ts'),
  mode: 'production',
  base: './',
  logLevel: 'warn',
  build: {
    outDir: temporary,
    emptyOutDir: true,
  },
})

const builtAssets = await readdir(path.join(temporary, 'assets'))
const scriptName = builtAssets.find(name => /\.js$/.test(name))
const styleName = builtAssets.find(name => /\.css$/.test(name))
if (!scriptName || !styleName) throw new Error('构建结果缺少脚本或样式，无法生成单文件 HTML')

const [script, style, template] = await Promise.all([
  readFile(path.join(temporary, 'assets', scriptName), 'utf8'),
  readFile(path.join(temporary, 'assets', styleName), 'utf8'),
  readFile(path.join(temporary, 'index.html'), 'utf8'),
])

const publicRoot = path.join(root, 'public')
const publicFiles = await filesUnder(publicRoot)
const imageAssets = {}
const fetchAssets = {}
for (const publicPath of publicFiles) {
  if (!/^(?:\/(?:audio|data|favicon\.svg|images|characters|trainers)\/|\/favicon\.svg$)/.test(publicPath)) continue
  if (/\/(?:SOURCES|README)\.md$/.test(publicPath)) continue
  const embedded = await embeddedFile(publicRoot, publicPath, true)
  if (!embedded) continue
  if (/^\/(?:audio|data)\//.test(publicPath)) fetchAssets[publicPath] = embedded
  else {
    // Static builds request counter portraits with .webp, while the original
    // public assets remain PNG for desktop/dev builds.
    const embeddedPath = /^\/characters\/guests\/.+\.png$/.test(publicPath) ? publicPath.replace(/\.png$/, '.webp') : publicPath
    imageAssets[embeddedPath] = embedded
  }
}

// The static-site plugin converts the server-only M6 archive into WebP files
// during the build. Keep those generated files inside the single HTML too.
const generatedArtRoot = path.join(temporary, 'card-art-web')
if (await readdir(generatedArtRoot).then(() => true, () => false)) {
  for (const relativePath of await filesUnder(generatedArtRoot)) {
    const publicPath = '/card-art-web' + relativePath
    const embedded = await embeddedFile(temporary, publicPath)
    if (embedded) imageAssets[publicPath] = embedded
  }
}

// Runs before React so file:// pages never try to fetch embedded JSON/audio or
// resolve root-relative public image paths against the drive root.

function installFileRuntime(assets, fetches) {
  const key = value => {
    if (typeof value !== 'string' || /^(?:data|blob|https?):/i.test(value)) return ''
    let name = value.trim().split(/[?#]/, 1)[0]
    if (name.startsWith('file:')) {
      try { name = new URL(name).pathname } catch {}
    }
    name = name.startsWith('/') ? name : '/' + name.replace(/^\.\//, '')
    while (name.includes('//')) name = name.replace('//', '/')
    return name
  }
  const resolve = value => assets[key(value)] || ''
  const nativeFetch = globalThis.fetch
  globalThis.fetch = function (input, init) {
    const embedded = typeof input === 'string' ? fetches[key(input)] : ''
    return nativeFetch.call(this, embedded || input, init)
  }
  const nativeSetAttribute = Element.prototype.setAttribute
  Element.prototype.setAttribute = function (name, value) {
    if ((name === 'src' && /^(?:IMG|SOURCE|VIDEO|AUDIO|INPUT)$/.test(this.tagName)) ||
        (name === 'href' && this.tagName === 'IMAGE')) value = resolve(value) || value
    return nativeSetAttribute.call(this, name, value)
  }
  if (typeof HTMLImageElement !== 'undefined') {
    const property = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src')
    if (property?.set) Object.defineProperty(HTMLImageElement.prototype, 'src', {
      ...property,
      set(value) { property.set.call(this, resolve(value) || value) },
    })
  }
}

const runtimeBootstrap = '(' + installFileRuntime.toString() + ')(' +
  JSON.stringify(imageAssets) + ',' + JSON.stringify(fetchAssets) + ');'
const dataURLForStyle = publicPath => imageAssets[publicPath] || fetchAssets[publicPath]
let inlinedStyle = style.replace(/url\((['"]?)([^)'"\s]+)\1\)/g, (whole, _quote, value) => {
  const embedded = dataURLForStyle(normalizeAssetURL(value))
  return embedded ? `url("${embedded}")` : whole
})

inlinedStyle = inlinedStyle.replace(/<\/style/gi, '<\\/style')
const inlinedScript = (runtimeBootstrap + '\n' + script).replace(/<\/script/gi, '<\\/script')

let html = template.replace(/\b(src|href)=["']([^"']+)["']/gi, (whole, attribute, value) => {
  const embedded = dataURLForStyle(normalizeAssetURL(value))
  return embedded ? `${attribute}="${embedded}"` : whole
})

html = html
  .replace(/<script\b[^>]*src=["'][^"']+\.js[^"']*["'][^>]*><\/script>\s*/i, '')
  .replace(/<link\b[^>]*href=["'][^"']+\.css[^"']*["'][^>]*>\s*/i, '')
  .replace(/<\/head>/i, `<style>${inlinedStyle}</style>\n  </head>`)
  .replace(/<\/body>/i, `  <script>${inlinedScript}</script>\n  </body>`)

if (/<script\b[^>]*\bsrc=/i.test(html) || /<link\b[^>]*\bhref=["']\.?\/?assets\//i.test(html)) {
  throw new Error('单文件 HTML 仍引用外部脚本或样式资源')
}

await writeFile(output, html)
await rm(temporary, { recursive: true, force: true })
const megabytes = (Buffer.byteLength(html) / 1024 / 1024).toFixed(1)
console.log(`已生成 ${path.relative(root, output)}（${megabytes} MiB）`)
