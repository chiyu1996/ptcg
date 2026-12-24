import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { readZip } from './toy-package-format.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const packageJSON = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'))
const requested = process.argv.slice(2).find(argument => !argument.startsWith('-'))
const archivePath = path.resolve(requested ?? path.join(root, 'release', `PTCG-${packageJSON.version}-toy.zip`))
const MAX_ENTRY_BYTES = 1024 * 1024
const MAX_PACKAGE_BYTES = 50 * 1024 * 1024
const allowedExtensions = new Set([
  '.html', '.htm', '.js', '.mjs', '.css', '.json',
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.svg', '.ico',
  '.mp3', '.wav', '.ogg', '.m4a', '.aac',
  '.woff', '.woff2', '.ttf', '.otf',
])
const problems = []

const bytes = await readFile(archivePath)
const entries = readZip(bytes)
const byName = new Map(entries.map(entry => [entry.name, entry]))
const index = byName.get('index.html')
const toySdk = 'https://s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js'

if (!index) problems.push('ZIP 根目录缺少 index.html。')
if (bytes.length > MAX_PACKAGE_BYTES) problems.push(`ZIP 超过 50 MiB：${(bytes.length / 1024 / 1024).toFixed(1)} MiB。`)
if (index && index.size >= MAX_ENTRY_BYTES) problems.push(`index.html 超过 1 MiB：${(index.size / 1024).toFixed(1)} KiB。`)
if (index && !index.data.toString('utf8').includes(toySdk)) problems.push('index.html 未引用 Toy 官方 SDK。')
if (byName.size !== entries.length) problems.push('ZIP 存在重复文件名。')

for (const entry of entries) {
  const extension = path.extname(entry.name).toLowerCase()
  if (!allowedExtensions.has(extension)) problems.push(`不允许发布的文件类型：${entry.name}`)
  if (/^\/|(?:^|\/)\.\.(?:\/|$)|\\/.test(entry.name)) problems.push(`不安全的 ZIP 路径：${entry.name}`)
  if (/\.(?:br|gz|map)$/i.test(entry.name)) problems.push(`包含压缩副本或源码映射：${entry.name}`)
  if (/sourceMappingURL=/i.test(entry.data.toString('utf8', 0, Math.min(entry.size, 512 * 1024)))) {
    problems.push(`脚本仍引用源码映射：${entry.name}`)
  }
}

function verifyReference(owner, value) {
  if (/^(?:https?:|data:|blob:|#|mailto:|tel:)/i.test(value) || value.startsWith('//')) return
  const [pathname] = value.split(/[?#]/, 1)
  if (pathname.startsWith('/')) {
    problems.push(`${owner} 使用根路径引用 ${value}。`)
    return
  }
  const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(owner), pathname))
  if (!byName.has(resolved)) problems.push(`${owner} 引用了包外文件 ${value}。`)
}

for (const entry of entries) {
  const extension = path.extname(entry.name).toLowerCase()
  const text = entry.data.toString('utf8')
  if (extension === '.html' || extension === '.htm') {
    for (const match of text.matchAll(/\b(?:src|href|poster)=["']([^"']+)["']/gi)) {
      verifyReference(entry.name, match[1])
      if (/^https?:/i.test(match[1]) && match[1] !== toySdk) {
        problems.push(`${entry.name} 引用了非 Toy SDK 外部资源 ${match[1]}。`)
      }
    }
  } else if (extension === '.css') {
    for (const match of text.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi)) verifyReference(entry.name, match[1])
  } else if (extension === '.js' || extension === '.mjs') {
    for (const match of text.matchAll(/(["'`])\/((?:audio|data|images|characters|card-art-web)\/[^"'`]*)/g)) {
      problems.push(`${entry.name} 仍含根路径资源 /${match[2]}。`)
    }
  }
}

if (problems.length) {
  console.error(`Toy 包检查失败：\n- ${[...new Set(problems)].join('\n- ')}`)
  process.exitCode = 1
} else {
  console.log(`Toy 包检查通过：${path.relative(root, archivePath)}`)
  console.log(`  index.html ${(index.size / 1024).toFixed(1)} KiB；ZIP ${(bytes.length / 1024 / 1024).toFixed(1)} MiB；${entries.length} 个文件`)
}
