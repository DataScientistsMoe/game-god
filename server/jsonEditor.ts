import { randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import type { Edit, Result, Status } from '../shared/model'

export class EditorRequestError extends Error {
  constructor(
    message: string,
    public readonly uncertain: boolean,
  ) {
    super(message)
  }
}

// Each running plugin owns one request/response slot. Never replay a timed-out write.
export class JsonEditor {
  private channel: string
  private busy = false
  private starting = false
  private error = ''
  private timer?: NodeJS.Timeout

  constructor(
    private root: string,
    private launcher: string,
  ) {
    this.channel = join(root, 'Control', 'Editor')
  }

  status(): Status {
    const heartbeat = join(this.channel, 'online.json')
    let run = ''
    try {
      if (Date.now() - statSync(heartbeat).mtimeMs < 4000)
        run = JSON.parse(readFileSync(heartbeat, 'utf8')).runId || ''
    } catch {
      /* Waiting for the plugin's first heartbeat. */
    }
    if (run) this.finishLaunch('')
    return { run, launching: this.starting, error: this.error }
  }

  private finishLaunch(message: string) {
    clearTimeout(this.timer)
    this.starting = false
    this.error = message
  }

  launch() {
    if (this.status().run || this.starting) return
    const path = join(this.root, this.launcher)
    if (!existsSync(path)) throw Error('缺少模组启动器，请检查运行目录。')
    this.starting = true
    this.error = ''
    const game = spawn(path, [], { cwd: this.root, detached: true, stdio: ['ignore', 'ignore', 'pipe'] })
    let message = ''
    game.stderr.on('data', (data) => {
      message = (message + data).slice(-1000)
    })
    game.once('error', () => this.finishLaunch('无法执行启动器，请检查文件权限。'))
    game.once('close', () => {
      if (this.starting) this.finishLaunch(message.trim() || '游戏已退出，请检查启动日志。')
    })
    this.timer = setTimeout(
      () => this.finishLaunch('等待连接超时。请检查游戏窗口，退出卡住的游戏后重试。'),
      45000,
    )
    game.unref()
  }

  async request(category: string, edit?: Edit): Promise<Result> {
    if (this.busy) throw Error('正在处理上一条指令，请稍后刷新。')
    const { run } = this.status()
    if (!run) throw Error('游戏未连接，请先启动模组版。')
    if (edit && edit.token.split('/')[0] !== run) throw Error('游戏已重启，请刷新。')
    this.busy = true
    const id = randomUUID()
    const file = join(this.channel, 'request.json')
    const reply = join(this.channel, 'response.json')
    const command = { ...edit, id, category, operation: edit ? 'apply' : 'list' }
    let published = false
    try {
      writeFileSync(file + '.next', JSON.stringify(command))
      renameSync(file + '.next', file)
      published = true
      const deadline = Date.now() + 12000
      while (Date.now() < deadline) {
        await pause(90)
        if (this.status().run !== run) throw Error('游戏连接中断，请重新读取数据。')
        if (!existsSync(reply)) continue
        const result = JSON.parse(readFileSync(reply, 'utf8'))
        if (result?.id !== id) continue
        if (result.ok === false && typeof result.message === 'string')
          throw new EditorRequestError(
            result.message,
            !!edit && result.message !== '游戏或存档已切换，请刷新后重试。',
          )
        if (
          result.ok !== true ||
          typeof result.token !== 'string' ||
          typeof result.message !== 'string' ||
          (result.rows !== null && !Array.isArray(result.rows))
        )
          throw Error('游戏返回的结果无效，请刷新核对。')
        return { rows: result.rows, token: result.token, message: result.message }
      }
      throw Error('未收到结果。请关闭其他面板并刷新核对，避免重复应用。')
    } catch (error) {
      if (error instanceof EditorRequestError) throw error
      throw new EditorRequestError(
        error instanceof Error ? error.message : '指令处理失败。',
        !!edit && published,
      )
    } finally {
      this.busy = false
    }
  }
}
