import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve('dist')
const extensions = new Set(['.html', '.js', '.css', '.map'])
const publicPaths = '(audio|card-art|characters|data|images|trainers|favicon\\.svg)'
const absolute = new RegExp(`(["'(=\\x60])/${publicPaths}(?=["'/?\\x60])`, 'g')
const remaining = new RegExp(`["'(=\\x60]/${publicPaths}(?=["'/?\\x60])`, 'g')
const leftovers = []

function rewrite(file) {
  const ext = path.extname(file)
  if (!extensions.has(ext)) return
  const original = fs.readFileSync(file, 'utf8')
  const next = original.replace(absolute, '$1./$2')
  if (next !== original) fs.writeFileSync(file, next)
  for (const match of next.matchAll(remaining)) leftovers.push(`${path.relative(root, file)}: ${match[0]}`)
}

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(file)
    else rewrite(file)
  }
}

walk(root)
if (leftovers.length) {
  console.error('Static-site public asset paths were not rewritten:')
  console.error(leftovers.join('\n'))
  process.exitCode = 1
}
