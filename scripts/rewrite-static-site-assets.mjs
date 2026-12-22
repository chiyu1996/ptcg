import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve('dist')
const extensions = new Set(['.html', '.js', '.css', '.map'])
const replacements = [
  [/(["'(=])\/(?:images|audio|data|favicon\.svg)/g, '$1./$&'],
]

function rewrite(file) {
  const ext = path.extname(file)
  if (!extensions.has(ext)) return
  const original = fs.readFileSync(file, 'utf8')
  let next = original
    .replace(/(["'(=])\/(images|audio|data)(?=\/)/g, '$1./$2')
    .replace(/(["'(=])\/favicon\.svg(?=["')])/g, '$1./favicon.svg')
  if (next !== original) fs.writeFileSync(file, next)
}

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(file)
    else rewrite(file)
  }
}

walk(root)
