import { execFileSync, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import type { HospitalDraft, HospitalRequest, HospitalSnapshot, HospitalState } from '../../shared/hospital'
import { preview } from '../../shared/hospitalRules'
import type { Adapter } from '../adapter'
import { scan } from '../steam'
import { hospitalStore } from './store'

const id = '535930'
const supported = '20226401'
type Beat = { run: string; save: string; message: string }

function gameOpen() {
  // Match native executable names, including a vanilla game with no bridge.
  const list = execFileSync('/bin/ps', ['-axo', 'comm='], { encoding:'utf8', maxBuffer:4*1024*1024 })
  return list.split('\n').some(s => /(?:^|\/)(Two Point Hospital)$/i.test(s.trim()))
}

function assertDraft(value: HospitalDraft) {
  if (!value || typeof value !== 'object' || !Array.isArray(value.training) || value.training.length > 128 ||
      Object.keys(value).some(k => !['training','balance','progress','assists','kudosh'].includes(k)) ||
      (value.progress !== undefined && (!Array.isArray(value.progress) || value.progress.length > 128 ||
        value.progress.some(id => typeof id !== 'string' || !id || id.length > 160))) ||
      value.training.some(o => !o || typeof o.staff !== 'string' || typeof o.course !== 'string' ||
        Object.keys(o).some(k => !['staff','course'].includes(k))))
    throw Error('医院修改清单无效，请重新选择。')
}

export function twoPointHospital(builds: string): Adapter & { command: (body: HospitalRequest) => Promise<HospitalState> } {
  const root = join(builds, 'TwoPointHospital')
  const channel = join(root, 'GameGodControl')
  const launcher = join(root, '启动双点医院模组版.command')
  const saves = join(homedir(), 'Library/Application Support/com.twopointstudios.twopointhospital/Cloud')
  const store = hospitalStore(saves, join(builds, 'Backups/TwoPointHospital'))
  const offline: Beat = { run:'', save:'', message:'' }
  let starting = 0, failure = '', busy = false
  let last: { run:string; save:string; snapshot:HospitalSnapshot } | undefined

  function installation() {
    let flags = 0
    const game = scan((key, _, f) => { if (key === id) flags = f }).get(id)
    if (!game) return '未找到本机 Steam 版双点医院。'
    if (game.build !== supported || flags !== 4) return '游戏更新中或版本未验证，目前仅支持 Build ' + supported + '。'
    if (!existsSync(launcher) || !existsSync(join(root, 'BepInEx/plugins/GameGod.Hospital.dll')) ||
        !existsSync(join(root,'run_bepinex.sh')) || !existsSync(join(root,'TPH.app/Contents/Resources/Data/Managed/Assembly-CSharp.dll')))
      return '模组版不完整，请按文档运行 TwoPointHospital/build.sh。'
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
    if (starting && Date.now() - starting > 90000) {
      starting = 0
      failure = '连接超时，请检查模组版窗口和 BepInEx 日志。'
    }
    return offline
  }

  function requireStopped() {
    if (heartbeat().run || starting || gameOpen()) throw Error('请先正常退出双点医院，等待 Steam 同步后刷新。')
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

  async function request(beat: Beat, edit?: {draft:HospitalDraft;token:string}): Promise<HospitalSnapshot> {
    const key = randomUUID()
    const file = join(channel, 'request.json')
    const deadline = Date.now() + 8500
    writeFileSync(file+'.next', JSON.stringify({id:key, run:beat.run, deadline,
      apply:!!edit, token:edit?.token ?? "", training:edit?.draft.training ?? [],
      progress:edit?.draft.progress ?? [], assists:edit?.draft.assists,
      setKudosh:edit?.draft.kudosh !== undefined, kudosh:edit?.draft.kudosh ?? 0,
      setBalance:edit?.draft.balance !== undefined, balance:edit?.draft.balance ?? 0}), {mode:0o600})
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

  async function command(body: HospitalRequest): Promise<HospitalState> {
    if (busy) throw Error('正在处理上一条医院指令，请稍后刷新。')
    busy = true
    try {
      if (!body || !['read','apply','restore','launch'].includes(body.op)) throw Error('无效医院操作。')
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
      const result: HospitalState = {
        run, starting:!!starting, canLaunch, backups:[],
        message: problem || beat.message || failure || (starting ? '正在连接模组版…' :
          !run && !canLaunch ? '检测到游戏进程，请关闭普通版或等待模组加载。' : '')
      }
      if (body.op === 'restore') result.message = '已恢复并核对整个存档槽位，恢复前的进度也已备份。'
      const ready = !!run && !problem && !beat.message
      const prior = last
      last = undefined
      if (body.op === 'apply') {
        if (!ready || !save || !prior || prior.run !== run || prior.save !== save || prior.snapshot.token !== body.token)
          throw Error('已切档或进度过期，请刷新。')
        assertDraft(body.draft)
        const plan = preview(prior.snapshot,body.draft)
        if (plan.error || !plan.changed) throw Error(plan.error || '目标已满足，无需重复添加。')
        // Recheck before taking a disk backup. The mod checks the token once more
        // on the game thread immediately before mutating the hospital.
        const current = await request(beat)
        if (current.token !== body.token) throw Error('员工或医院状态变化，请刷新后重新选择。')
        store.backup(save, body.draft.kudosh!==undefined ? '发放 Kudosh 前' : plan.progress.length ? '调整医院进度前' : plan.assists.length ? '调整局内辅助前' : '培训或调整资金前')
        result.snapshot = await request(beat, {token:body.token, draft:body.draft})
        const wanted = body.draft.assists
        const actual = result.snapshot.assists
        if (wanted && (!actual || actual.length !== wanted.length || wanted.some(id=>!actual.includes(id))))
          throw Error('局内辅助未确认，请刷新核对，勿重复提交。')
        if (plan.progress.some(item => !result.snapshot?.progress?.some(row =>
          row.id === item.id && row.current === item.max && row.max === item.max)))
          throw Error('进度回读不一致，请刷新核对，勿重复提交。')
        if(body.draft.kudosh!==undefined && result.snapshot.kudosh!==body.draft.kudosh)
          throw Error('Kudosh 未确认，请刷新核对。')
        const changes = [body.draft.kudosh!==undefined && 'Kudosh 已补到 '+body.draft.kudosh, plan.assists.length && '局内辅助 ' + plan.assists.length + ' 项', plan.progress.length && '进度 ' + plan.progress.length + ' 项',
          plan.ready.length && '培训 ' + plan.ready.length + ' 人', plan.balance !== prior.snapshot.balance && '调整资金']
        result.message = '已应用并回读，' + changes.filter(Boolean).join('、') + (plan.assists.length ? '。恢复运行后生效，切换医院或读档后关闭。持久修改请手动保存。' : '。请回到游戏核对并保存当前医院。')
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
    id, title:'双点医院', name:'Two Point Hospital',
    trainer: { version:'1.3.0', categories:[] },
    status: () => ({run:heartbeat().run,launching:!!starting,error:failure}),
    launch, command,
    request: async () => { throw Error('请从医院页面编辑。') },
  }
}
