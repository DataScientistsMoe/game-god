import { createServer, type IncomingMessage } from 'node:http'
import { execFile } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { join, dirname, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { artwork, scan } from './steam'
import { pathOfIdle } from './pathOfIdle'
import type { Edit, Result } from '../shared/model'

const root = dirname(fileURLToPath(import.meta.url))
const web = join(root, 'web')
const builds = dirname(root)
const adapters = [pathOfIdle(builds)]
const files = new Map<string, string>([['/', join(web, 'index.html')]])
for (const asset of readdirSync(join(web, 'assets')))
  files.set('/assets/' + asset, join(web, 'assets', asset))
const images = new Map<string, string>()
const snapshots = new Map<string, Result>()

function library() {
  const games = scan()
  for (const { id, name, title, trainer } of adapters) {
    const game = games.get(id) ?? { id, name, installed: false, build: '', art: {} }
    games.set(id, { ...game, title, trainer })
  }
  images.clear()
  for (const game of games.values()) artwork(game, images)
  return [...games.values()].sort(
    (a, b) => Number(!!b.trainer) - Number(!!a.trainer) || a.name.localeCompare(b.name),
  )
}

async function parseEdit(req: IncomingMessage, snapshot?: Result): Promise<Edit> {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 16384) throw Error('输入过长。')
    chunks.push(chunk)
  }
  const { token, row, action, values } = JSON.parse(Buffer.concat(chunks).toString())
  const selected = snapshot?.rows?.find((item) => item.id === row)
  const operation = selected?.actions.find((item) => item.id === action)
  if (!snapshot || !token || snapshot.token !== token || !operation) throw Error('选择已失效，请刷新。')
  const fields: Record<string, string> = {}
  for (const field of operation.fields) {
    const value = values?.[field.id]
    if (typeof value !== 'string' || (field.options.length && !field.options.some((o) => o.value === value)))
      throw Error('请检查输入：' + field.label)
    fields[field.id] = value
  }
  return { token, row, action, values: fields }
}

const host = '127.0.0.1:42731'
const origin = 'http://' + host
const types: Record<string, string> = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
}
const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
  )
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== origin)) {
    res.writeHead(403).end()
    return
  }
  const url = req.url || ''
  const get = req.method === 'GET'
  const post = req.method === 'POST' && req.headers.origin === origin && req.headers['x-gamegod'] === '1'
  function json(data: unknown, code = 200) {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(data))
  }
  try {
    const file = files.get(url) || images.get(url)
    if (get && file) {
      const content = readFileSync(file)
      res.writeHead(200, { 'Content-Type': types[extname(file)] }).end(content)
      return
    }
    if (get && url === '/api/library') return json(library())
    const [, prefix, id, op, category] = url.split('/')
    const adapter = adapters.find((item) => item.id === id)
    if (prefix === 'api' && adapter) {
      if (get && op === 'status') return json(adapter.status())
      if (post && op === 'launch') {
        adapter.launch()
        return json(adapter.status())
      }
      if (
        post &&
        (op === 'list' || op === 'apply') &&
        adapter.trainer.categories.some((item) => item.id === category)
      ) {
        const key = id + '/' + category
        const edit = op === 'apply' ? await parseEdit(req, snapshots.get(key)) : undefined
        const result = await adapter.request(category, edit)
        snapshots.set(key, result)
        return json(result)
      }
    }
    json({ error: '操作不可用。' }, 404)
  } catch (error) {
    json({ error: error instanceof Error ? error.message : '请求失败。' }, 400)
  }
})

const open = process.argv.includes('--open')
server.on('error', async (err: NodeJS.ErrnoException) => {
  if (open && err.code === 'EADDRINUSE') {
    const response = await fetch(origin + '/api/library').catch(() => null)
    if (response?.ok && Array.isArray(await response.json())) {
      execFile('open', [origin])
      return
    }
  }
  throw err
})
server.listen(42731, '127.0.0.1', () => {
  console.log('GameGod  ' + origin + '   ·   Ctrl+C 停止服务')
  if (open) execFile('open', [origin])
})
