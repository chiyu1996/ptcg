import { createReadStream } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const packageJSON = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'))
const directory = path.join(root, 'release', `PTCG-${packageJSON.version}-toy`)
const prefix = '/toy/preview/'
const mime = {
  '.css': 'text/css; charset=utf-8', '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.ogg': 'audio/ogg', '.wav': 'audio/wav',
}

try {
  await stat(path.join(directory, 'index.html'))
} catch {
  console.error('找不到 Toy 构建目录，请先运行 npm run build:toy。')
  process.exit(1)
}

const host = '127.0.0.1'
const port = Number(process.env.PORT ?? 5190)
const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', `http://${host}:${port}`)
  if (url.pathname === '/' || url.pathname === '/toy' || url.pathname === '/toy/') {
    response.writeHead(302, { location: prefix + 'index.html' }).end()
    return
  }
  if (!url.pathname.startsWith(prefix)) {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('404：Toy 构建只从作品子路径加载资源。')
    return
  }
  let relative
  try { relative = decodeURIComponent(url.pathname.slice(prefix.length)) } catch {
    response.writeHead(400).end()
    return
  }
  const file = path.resolve(directory, relative)
  if (!file.startsWith(path.resolve(directory) + path.sep)) {
    response.writeHead(403).end()
    return
  }
  try {
    const info = await stat(file)
    if (!info.isFile()) throw new Error('not a file')
    response.writeHead(200, {
      'content-type': mime[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
      'cache-control': 'no-store',
    })
    createReadStream(file).pipe(response)
  } catch {
    response.writeHead(404).end()
  }
})

server.listen(port, host, () => {
  console.log(`Toy 子路径预览：http://${host}:${port}${prefix}index.html`)
  console.log('根路径资源会返回 404，用来检查 Toy 子路径部署问题。')
})
