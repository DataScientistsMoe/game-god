import { execFileSync, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import type { FarmDraft, FarmRequest, FarmSnapshot, FarmState } from '../../shared/farm'
import { preview } from '../../shared/farmRules'
import type { Adapter } from '../adapter'
import { scan } from '../steam'
import { farmStore } from './store'

const id = '413150'
const supported = '16826371'
type Beat = { run: string; save: string; message: string }

function gameOpen() {
  // Match native executable names, including a vanilla game with no bridge.
  const list = execFileSync('/bin/ps', ['-axo', 'comm='], { encoding:'utf8', maxBuffer:4*1024*1024 })
  return list.split('\n').some(s => /(?:^|\/)(Stardew Valley|StardewValley|StardewModdingAPI)$/i.test(s.trim()))
}

function assertDraft(value: FarmDraft) {
  if (!value || typeof value !== 'object' || !Array.isArray(value.orders) || value.orders.length > 36 ||
      Object.keys(value).some(k => !['orders','money','heal','energy','progress','assists'].includes(k)) ||
      (value.progress !== undefined && (!Array.isArray(value.progress) || value.progress.length > 64 ||
        value.progress.some(p => !p || typeof p.id !== 'string' || !Number.isInteger(p.target) ||
          Object.keys(p).some(k => k !== 'id' && k !== 'target')))) ||
      value.orders.some(o => !o || typeof o.id !== 'string' || typeof o.count !== 'number' ||
        typeof o.quality !== 'number' || typeof o.mode !== 'string' ||
        Object.keys(o).some(k => !['id','count','quality','mode'].includes(k))))
    throw Error('补给清单无效，请重新选择。')
}

export function stardew(builds: string): Adapter & { command: (body: FarmRequest) => Promise<FarmState> } {
  const root = join(builds, 'StardewValley')
  const bin = join(root, 'Contents/MacOS')
  const channel = join(bin, 'GameGodControl')
  const launcher = join(root, '启动星露谷模组版.command')
  const saves = join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'StardewValley/Saves')
  const store = farmStore(saves, join(builds, 'Backups/StardewValley'))
  const offline: Beat = { run:'', save:'', message:'' }
  let starting = 0, failure = '', busy = false
  let last: { run:string; save:string; snapshot:FarmSnapshot } | undefined

  function installation() {
    let flags = 0
    const game = scan((key, _, f) => { if (key === id) flags = f }).get(id)
    if (!game) return '未找到本机 Steam 版星露谷物语。'
    if (game.build !== supported || flags !== 4) return '游戏更新中或版本未验证，目前仅支持 Build ' + supported + '。'
    if (!existsSync(launcher) || !existsSync(join(bin, 'Mods/GameGod/GameGod.Farm.dll')) ||
        !existsSync(join(bin,'StardewModdingAPI')) || !existsSync(join(root,'Contents/Resources/Content')))
      return '模组版不完整，请按文档运行 StardewValley/build.sh。'
    return ''
  }

  function heartbeat(): Beat {
    try {
      const file = join(channel,'status.json')
      if (Date.now() - statSync(file).mtimeMs < 6000) {
        const beat: Beat = JSON.parse(readFileSync(file,'utf8'))
        if (beat.run && typeof beat.save === 'string') {
          starting = 0
          failure = ''
          return beat
        }
      }
    } catch { /* no active bridge */ }
    if (starting && Date.now() - starting > 60000) {
      starting = 0
      failure = '连接超时，请检查模组版窗口和 SMAPI 日志。'
    }
    return offline
  }

  function requireStopped() {
    if (heartbeat().run || starting || gameOpen()) throw Error('请先正常退出星露谷物语，等待 Steam 同步后刷新。')
  }

  function launch() {
    const problem = installation()
    if (problem) throw Error(problem)
    requireStopped()
    starting = Date.now()
    failure = ''
    const child = spawn(launcher, [], { cwd:root, detached:true, stdio:'ignore' })
    const failed = () => {
      if (starting) {
        starting = 0
        failure = '启动失败，请检查 Steam 及模组目录中的启动日志。'
      }
    }
    child.once('error', failed)
    child.once('exit', failed)
    child.unref()
  }

  async function request(beat: Beat, edit?: {draft:FarmDraft;token:string}): Promise<FarmSnapshot> {
    const key = randomUUID()
    const file = join(channel, 'request.json')
    const deadline = Date.now() + 8500
    writeFileSync(file+'.next', JSON.stringify({id:key, run:beat.run, deadline, ...edit}), {mode:0o600})
    renameSync(file+'.next', file)
    while (Date.now() < deadline + 500) {
      await sleep(90)
      const reply = join(channel,'response.json')
      if (!existsSync(reply)) continue
      const data = JSON.parse(readFileSync(reply,'utf8'))
      if (data.id !== key) continue
      if (data.error) throw Error(data.error)
      if (data.run !== beat.run || data.save !== beat.save || !data.snapshot?.token) break
      return data.snapshot
    }
    throw Error(edit ? '未确认本次结果，请刷新核对，不要重复提交。' : '读取超时，请确认游戏能正常操作。')
  }

  async function command(body: FarmRequest): Promise<FarmState> {
    if (busy) throw Error('正在处理上一条农场指令，请稍后刷新。')
    busy = true
    try {
      if (!body || !['read','apply','restore','launch'].includes(body.op)) throw Error('无效农场操作。')
      const problem = installation()
      if (problem && body.op !== 'read') throw Error(problem)
      if (body.op === 'launch') launch()
      if (body.op === 'restore') {
        requireStopped()
        last = undefined
        store.restore(body.id, body.revision, requireStopped)
      }
      const beat = heartbeat()
      const {run,save} = beat
      const canLaunch = !run && !starting && !problem && !gameOpen()
      const result: FarmState = {
        run, starting:!!starting, canLaunch, backups:[],
        message: problem || beat.message || failure || (starting ? '正在连接模组版…' :
          !run && !canLaunch ? '检测到游戏进程，请关闭普通版或等待模组加载。' : '')
      }
      if (body.op === 'restore') result.message = '已恢复并核对整份农场，恢复前的进度也已备份。'
      const ready = !!run && !!save && !problem && !beat.message
      const prior = last
      last = undefined
      if (body.op === 'apply') {
        if (!ready || !prior || prior.run !== run || prior.save !== save || prior.snapshot.token !== body.token)
          throw Error('已切档或进度过期，请刷新。')
        assertDraft(body.draft)
        const plan = preview(prior.snapshot,body.draft)
        if (plan.error || !plan.changed) throw Error(plan.error || '目标已满足，无需重复添加。')
        // Recheck before taking a disk backup. The mod checks the token once more
        // on the game thread immediately before mutating the live inventory.
        const current = await request(beat)
        if (current.token !== body.token) throw Error('背包或玩家状态变化，请刷新后重新选择。')
        store.backup(save, plan.progress.length ? '进度解锁前' : plan.assists.length ? '调整局内辅助前' : '应用补给或玩家修改前')
        result.snapshot = await request(beat, {token:body.token, draft:body.draft})
        const wanted = body.draft.assists
        const actual = result.snapshot.assists
        if (wanted && (!actual || actual.length !== wanted.length || wanted.some(id=>!actual.includes(id))))
          throw Error('局内辅助未确认，请刷新核对，勿重复提交。')
        const warp = plan.progress.find(x=>x.item.group==='warp')
        const summary = [plan.assists.length && '局内辅助 ' + plan.assists.length + ' 项', plan.progress.length && '进度 ' + plan.progress.length + ' 项', plan.delta && '背包新增 ' + plan.delta + ' 件'].filter(Boolean)
        result.message = warp ? '已请求前往'+warp.item.name+'，请在游戏内确认到达。' : '已应用并回读' + (summary.length ? '，' + summary.join('、') : '') + (plan.assists.length ? '。局内开关回标题后关闭，其他修改请睡觉存档。' : '。请在游戏里睡觉结算并保存。')
      } else if (ready) {
        result.snapshot = await request(beat)
      }
      if (result.snapshot) last = {run,save,snapshot:result.snapshot}
      result.backups = store.history()
      return result
    } finally {
      busy = false
    }
  }

  return {
    id, title:'星露谷物语', name:'Stardew Valley',
    trainer: { version:'1.4.0', categories:[] },
    status: () => ({run:heartbeat().run,launching:!!starting,error:failure}),
    launch, command,
    request: async () => { throw Error('请从农场页面编辑。') },
  }
}
