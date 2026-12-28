import { createServer, type IncomingMessage } from 'node:http'
import { execFile } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { join, dirname, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { workshops } from '../shared/workshop'
import { workshop } from './workshop'
import { gameLanguages } from './gameLanguage'
import { artwork, scan } from './steam'
import { pathOfIdle } from './pathOfIdle'
import { twoPointHospital } from './hospital'
import { stardew } from './farm'
import { battleChannel } from './ggm/battle'
import { gladiator } from './ggm'
import { applyBatch, parseChange } from './batch'
import type { BatchResult, Edit, Result } from '../shared/model'

const root = dirname(fileURLToPath(import.meta.url))
const web = join(root, 'web')
const builds = dirname(root)
const languages = gameLanguages(builds)
const guild = gladiator(builds)
const battle = battleChannel(builds)
const farm = stardew(builds)
const hospital = twoPointHospital(builds)
const players = new Map(Object.values(workshops).map(game=>[game.id,workshop(builds,game)]))
const adapters = [pathOfIdle(builds), guild, farm, hospital]
const files = new Map<string, string>([['/', join(web, 'index.html')]])
for (const asset of readdirSync(join(web, 'assets')))
  files.set('/assets/' + asset, join(web, 'assets', asset))
const images = new Map<string, string>()
const snapshots = new Map<string, Result>()
const editing = new Set<string>()

function library() {
  const games = scan()
  for (const { id, name, title, trainer } of [...adapters,...Object.values(workshops).map(g=>({id:g.id,name:g.name[1],title:g.name[0],trainer:{version:'1.0.0',categories:[]}}))]) {
    const game = games.get(id) ?? { id, name, installed: false, build: '', art: {} }
    games.set(id, { ...game, title, trainer })
  }
  images.clear()
  for (const game of games.values()) artwork(game, images)
  return [...games.values()].sort(
    (a, b) => Number(!!b.trainer) - Number(!!a.trainer) || a.name.localeCompare(b.name),
  )
}

async function readInput(req: IncomingMessage, limit: number) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) throw Error('输入过长。')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString())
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
    if (prefix === 'api' && op === 'language' && !category && /^\d+$/.test(id)) {
      if (get) return json(languages(id))
      if (post) {
        const change = await readInput(req, 256)
        if (!change || !['zh', 'en'].includes(change.language) || typeof change.revision !== 'string' || !/^[a-f0-9]{64}$/.test(change.revision))
          return json({ issue: 'invalid' }, 400)
        if (editing.has(id)) return json({ issue: 'busy' })
        return json(languages(id, change))
      }
    }
    const player=players.get(id)
    if (prefix==='api' && player && !category) {
      if(get && op==='status')return json(player.status())
      if(post && op==='workshop'){
        if(editing.has(id))throw Error('busy')
        editing.add(id)
        try{return json(await player.command(await readInput(req,4096)))}
        finally{editing.delete(id)}
      }
    }
    const adapter = adapters.find((item) => item.id === id)
    if (prefix === 'api' && adapter) {
      if (get && op === 'status') return json(adapter.status())
      if (post && op === 'launch') {
        adapter.launch()
        return json(adapter.status())
      }
      if (adapter === hospital && post && op === 'hospital' && !category) {
        return json(await hospital.command(await readInput(req, 65536)))
      }
      if (adapter === farm && post && op === 'farm' && !category) {
        return json(await farm.command(await readInput(req, 32768)))
      }
      if (adapter === guild && post && op === 'battle' && !category)
        return json(await battle(await readInput(req,1024)))
      if (adapter === guild && post && op === 'guild' && !category) {
        const input = await readInput(req, 131072)
        return json(guild.command(input))
      }
      if (
        adapter !== guild &&
        post &&
        (op === 'list' || op === 'apply' || op === 'batch') &&
        adapter.trainer.categories.some((item) => item.id === category)
      ) {
        const key = id + '/' + category
        if (editing.has(id)) {
          const error = '正在处理上一组指令，请稍后刷新。'
          if (op === 'batch')
            return json({ completed: 0, result: null, error, uncertain: false } satisfies BatchResult)
          throw Error(error)
        }
        editing.add(id)
        try {
          if (op === 'batch') {
            const input = await readInput(req, 131072)
            const outcome = await applyBatch(input, adapter, category, snapshots.get(key))
            if (outcome.error) snapshots.delete(key)
            else if (outcome.result) snapshots.set(key, outcome.result)
            return json(outcome)
          }
          let edit: Edit | undefined
          if (op === 'apply') {
            const input = await readInput(req, 16384)
            edit = parseChange(input, input?.token, snapshots.get(key))
          }
          const result = await adapter.request(category, edit)
          snapshots.set(key, result)
          return json(result)
        } finally {
          editing.delete(id)
        }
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
