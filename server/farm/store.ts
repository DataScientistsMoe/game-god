import { createHash, randomUUID } from 'node:crypto'
import {
  closeSync, constants, existsSync, fstatSync, lstatSync, mkdirSync, openSync, readFileSync,
  readdirSync, renameSync, rmSync, unlinkSync, writeFileSync,
} from 'node:fs'
import { join, resolve } from 'node:path'
import type { FarmBackup } from '../../shared/farm'

const archiveId = /^\d{13}-[a-f0-9-]{36}$/
const format = 'gamegod.stardew.1'
type Archive = Omit<FarmBackup, 'revision'> & { format: string; origin: string; digest: string }
type Snapshot = { files: Map<string, Buffer>; digest: string; player: string }

function checkName(save: string) {
  if (typeof save !== 'string' || save.startsWith('.') || !/^([^/\\:\p{Cc}]{1,160})_\d{1,20}$/u.test(save))
    throw Error('农场存档名称无效。')
}

function directory(path: string) {
  if (!lstatSync(path).isDirectory()) throw Error('农场或备份目录不可用，不能使用符号链接。')
}

function read(path: string, limit = 128 * 1024 * 1024) {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    const stat = fstatSync(fd)
    if (!stat.isFile() || stat.size === 0 || stat.size > limit || stat.nlink !== 1)
      throw Error('存档文件异常，已停止操作。')
    const data = readFileSync(fd)
    if (data.length !== stat.size) throw Error('文件读取中发生变化，请刷新。')
    return data
  } finally { closeSync(fd) }
}

function names(save: string) {
  return [save, 'SaveGameInfo', save + '_old', 'SaveGameInfo_old']
}

// Inspect the XML envelope and vanilla identifiers only. Do not reserialize game data.
function identity(main: Buffer, info: Buffer, save: string) {
  const a = main.toString('utf8'), b = info.toString('utf8')
  const player = a.match(/<UniqueMultiplayerID>(-?\d+)<\/UniqueMultiplayerID>/)?.[1]
  if (!/^\s*(?:<\?xml[^>]*>\s*)?<SaveGame[\s>]/.test(a) || !a.trimEnd().endsWith('</SaveGame>') ||
      !/^\s*(?:<\?xml[^>]*>\s*)?<Farmer[\s>]/.test(b) || !b.trimEnd().endsWith('</Farmer>') ||
      a.match(/<uniqueIDForThisGame>(\d+)<\/uniqueIDForThisGame>/)?.[1] !== save.slice(save.lastIndexOf('_') + 1) ||
      !player || !b.includes('<UniqueMultiplayerID>' + player + '</UniqueMultiplayerID>'))
    throw Error('农场和玩家存档不完整或不匹配，请在游戏正常存档后刷新。')
  return player
}

function snapshot(dir: string, save: string): Snapshot {
  directory(dir)
  const files = new Map<string, Buffer>()
  const hash = createHash('sha256')
  const listed = readdirSync(dir)
  for (const name of names(save)) {
    const path = join(dir, name)
    if (!listed.some(n => n.normalize() === name.normalize())) {
      if (name.endsWith('_old') && !existsSync(path)) continue
      throw Error('存档文件未就绪，请先在游戏内睡觉存档。')
    }
    const bytes = read(path)
    files.set(name, bytes)
    hash.update(JSON.stringify([name, bytes.length])).update(bytes)
  }
  const player = identity(files.get(save)!, files.get('SaveGameInfo')!, save)
  return { files, digest: hash.digest('hex'), player }
}

function write(path: string, data: string | Buffer) {
  writeFileSync(path, data, { flag: 'wx', mode: 0o600, flush: true })
}

// Leave unrelated files and mod data untouched. The main XML is committed last.
// The independent verified pre-restore archive survives even an interrupted rollback.
function replace(dir: string, save: string, current: Snapshot, target: Snapshot, requireStopped: () => void) {
  const stage = join(dir, '.gamegod-' + randomUUID())
  mkdirSync(stage, { mode: 0o700 })
  const changed: string[] = []
  try {
    for (const [name, bytes] of target.files) write(join(stage, name), bytes)
    if (snapshot(stage, save).digest !== target.digest) throw Error('恢复文件校验失败。')
    requireStopped()
    if (snapshot(dir, save).digest !== current.digest) throw Error('农场进度已变化，请刷新。')
    for (const name of names(save).reverse()) {
      const from = current.files.get(name), to = target.files.get(name)
      if (!from && !to || from && to && from.equals(to)) continue
      const path = join(dir, name)
      if (to) renameSync(join(stage, name), path)
      else unlinkSync(path)
      changed.push(name)
    }
    if (snapshot(dir, save).digest !== target.digest) throw Error('恢复结果与备份不一致。')
  } catch (error) {
    if (!changed.length) throw error
    try {
      for (const name of changed.reverse()) {
        const path = join(dir, name)
        const from = current.files.get(name), to = target.files.get(name)
        if (to ? !read(path).equals(to) : existsSync(path)) throw Error()
        if (from) {
          write(join(stage, name), from)
          renameSync(join(stage, name), path)
        } else unlinkSync(path)
      }
      if (snapshot(dir, save).digest !== current.digest) throw Error()
    } catch { throw Error('恢复结果待核对，请勿启动游戏或重复操作。已保留恢复前备份。') }
    throw Error('恢复未完成，已回滚并核对原存档。')
  } finally { rmSync(stage, { recursive: true, force: true }) }
}

export function farmStore(saves: string, backups: string) {
  const origin = createHash('sha256').update(resolve(saves)).digest('hex')
  function source(save: string) {
    checkName(save)
    directory(saves)
    if (!readdirSync(saves).some(n => n.normalize() === save.normalize()))
      throw Error('未找到对应农场，请先在游戏内睡觉存档。')
    return snapshot(join(saves, save), save)
  }

  function archive(id: string): Archive {
    if (typeof id !== 'string' || !archiveId.test(id)) throw Error('备份编号无效。')
    directory(backups)
    const dir = join(backups, id)
    directory(dir)
    const meta: Archive = JSON.parse(read(join(dir, 'backup.json'), 8192).toString('utf8'))
    checkName(meta.save)
    if (meta.format !== format || meta.origin !== origin || meta.id !== id ||
        meta.created !== new Date(Number(id.slice(0, 13))).toISOString() ||
        typeof meta.reason !== 'string' || !/^[0-9a-f]{64}$/.test(meta.digest))
      throw Error('备份信息无效或不属于本机的存档目录。')
    return meta
  }

  function revision(meta: Archive, current: string) {
    return createHash('sha256').update(JSON.stringify([meta.id, meta.save, meta.digest, current])).digest('hex')
  }

  function backup(save: string, reason: string) {
    const current = source(save)
    mkdirSync(backups, { recursive: true, mode: 0o700 })
    directory(backups)
    const now = Date.now()
    const id = now + '-' + randomUUID()
    const stage = join(backups, '.' + id)
    mkdirSync(stage, { mode: 0o700 })
    try {
      for (const [name, bytes] of current.files) write(join(stage, name), bytes)
      if (snapshot(stage, save).digest !== current.digest || source(save).digest !== current.digest)
        throw Error('备份时存档发生变化，请刷新后再试。')
      const meta: Archive = { format, id, save, origin, created: new Date(now).toISOString(), reason, digest: current.digest }
      write(join(stage, 'backup.json'), JSON.stringify(meta))
      renameSync(stage, join(backups, id))
    } catch (error) {
      rmSync(stage, { recursive:true, force:true })
      throw error
    }
  }

  function history(): FarmBackup[] {
    if (!existsSync(backups) || !existsSync(saves)) return []
    directory(backups)
    const live = new Map<string, string>()
    const items: FarmBackup[] = []
    for (const id of readdirSync(backups).filter(id => archiveId.test(id)).sort().reverse()) {
      try {
        const meta = archive(id)
        if (!live.has(meta.save)) live.set(meta.save, source(meta.save).digest)
        const { save, created, reason } = meta
        items.push({ id, save, created, reason, revision: revision(meta, live.get(save)!) })
      } catch { /* Skip foreign backups and farms which are no longer available. */ }
    }
    return items
  }

  function restore(id: string, expected: string, requireStopped: () => void) {
    requireStopped()
    const meta = archive(id)
    const current = source(meta.save)
    if (revision(meta, current.digest) !== expected) throw Error('农场或备份已变化，请刷新后重新选择。')
    const target = snapshot(join(backups, id), meta.save)
    if (target.digest !== meta.digest || current.player !== target.player)
      throw Error('备份校验失败或玩家不匹配。')
    if (target.digest === current.digest) throw Error('当前农场与备份一致，无需恢复。')
    backup(meta.save, '恢复前自动备份')
    replace(join(saves, meta.save), meta.save, current, target, requireStopped)
  }

  return { history, backup, restore }
}
