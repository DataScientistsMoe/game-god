import { createHash, randomUUID } from 'node:crypto'
import {
  closeSync, constants, existsSync, fstatSync, lstatSync, mkdirSync, openSync, readFileSync,
  readdirSync, renameSync, rmSync, unlinkSync, writeFileSync,
} from 'node:fs'
import { join, resolve } from 'node:path'
import type { HospitalBackup } from '../../shared/hospital'

const format = 'gamegod.hospital.1'
const archiveId = /^\d{13}-[0-9a-f-]{36}$/
const slot = /^\d{1,20}\/(?:Saves\/Slot[1-3]|Sandbox\/(?!\.)[^/\\:\p{Cc}]{1,255})$/u
const nativeFile = /^(?:career\.csav|(?:\d+|Save_[^/\\:\p{Cc}]*)\.sav)(?:\.\d+\.bak)?$/u
type Archive = Omit<HospitalBackup, 'revision'> & { format: string; origin: string; digest: string }
type Snapshot = { files: Map<string, string>; digest: string }

function checkSave(save: string) {
  if (typeof save !== 'string' || !slot.test(save)) throw Error('医院存档槽位无效。')
}

function directory(path: string) {
  const stat = lstatSync(path)
  if (!stat.isDirectory()) throw Error('医院或备份目录不可用，不能使用符号链接。')
  return stat
}

function read(path: string, limit = 128 * 1024 * 1024) {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    const stat = fstatSync(fd)
    if (!stat.isFile() || stat.nlink !== 1 || !stat.size || stat.size > limit)
      throw Error('医院存档文件异常，已停止操作。')
    const bytes = readFileSync(fd)
    const after = fstatSync(fd)
    if (bytes.length !== stat.size || stat.mtimeMs !== after.mtimeMs || stat.ctimeMs !== after.ctimeMs)
      throw Error('读取中存档发生变化，请刷新。')
    return bytes
  } finally { closeSync(fd) }
}

function hash(data: string | Buffer) {
  return createHash('sha256').update(data).digest('hex')
}

// TH20 stores two length-prefixed sections after a 24-byte envelope. Preserve any
// trailing bytes, native backup rotations and sandbox settings without re-encoding.
function snapshot(dir: string, save: string): Snapshot {
  directory(dir)
  const files = new Map<string, string>()
  const sandbox = save.includes('/Sandbox/')
  for (const name of readdirSync(dir).sort()) {
    if (!nativeFile.test(name) && !(sandbox && name === 'sandbox.set')) continue
    const bytes = read(join(dir, name))
    if (name.endsWith('.sav') || name === 'career.csav') {
      const magic = name === 'career.csav' ? 'tphm' : 'tphl'
      if (bytes.length < 24 || bytes.toString('latin1', 0, 4) !== magic ||
          !bytes.readUInt32LE(8) || !bytes.readUInt32LE(16) ||
          24 + bytes.readUInt32LE(8) + bytes.readUInt32LE(16) > bytes.length)
        throw Error('医院存档校验失败，文件不完整或格式不符。')
    }
    files.set(name, hash(bytes))
  }
  if (!files.has('career.csav') || !Array.from(files.keys()).some(name => name.endsWith('.sav')))
    throw Error('医院存档尚未就绪，请先在游戏内保存。')
  return { files, digest: hash(JSON.stringify([save, [...files]])) }
}

function write(path: string, data: string | Buffer) {
  writeFileSync(path, data, { flag: 'wx', mode: 0o600, flush: true })
}

function copy(from: string, to: string, digest: string) {
  const data = read(from)
  if (hash(data) !== digest) throw Error('存档内容已变化，请刷新。')
  write(to, data)
}

export function hospitalStore(cloud: string, backups: string) {
  const origin = hash(resolve(cloud))
  function source(save: string) {
    checkSave(save)
    let path = cloud
    directory(path)
    for (const part of save.split('/')) {
      if (!readdirSync(path).some(n => n.normalize() === part.normalize()))
        throw Error('未找到对应医院槽位，请先在游戏内保存。')
      path = join(path, part)
      directory(path)
    }
    return path
  }

  function archive(id: string): Archive {
    if (typeof id !== 'string' || !archiveId.test(id)) throw Error('医院备份编号无效。')
    directory(backups)
    const dir = join(backups, id)
    directory(dir)
    const meta: Archive = JSON.parse(read(join(dir, 'backup.json'), 8192).toString('utf8'))
    checkSave(meta.save)
    if (meta.format !== format || meta.id !== id || meta.origin !== origin ||
        meta.created !== new Date(Number(id.slice(0, 13))).toISOString() ||
        typeof meta.reason !== 'string' || typeof meta.digest !== 'string' || !/^[0-9a-f]{64}$/.test(meta.digest))
      throw Error('医院备份无效或不属于本机的存档目录。')
    return meta
  }

  function revision(meta: Archive, current: string) {
    return hash(JSON.stringify([meta.id, meta.save, meta.digest, current]))
  }

  function capture(save: string, reason: string, current: Snapshot) {
    const dir = source(save)
    mkdirSync(backups, { recursive: true, mode: 0o700 })
    directory(backups)
    const now = Date.now(), id = now + '-' + randomUUID()
    const stage = join(backups, '.' + id)
    mkdirSync(stage, { mode: 0o700 })
    try {
      for (const [name, digest] of current.files) copy(join(dir, name), join(stage, name), digest)
      if (snapshot(stage, save).digest !== current.digest || snapshot(source(save), save).digest !== current.digest)
        throw Error('备份时医院进度已变化，请刷新。')
      const meta: Archive = { format, id, save, origin, created: new Date(now).toISOString(), reason, digest: current.digest }
      const json = JSON.stringify(meta)
      if (Buffer.byteLength(json) > 8192) throw Error('医院备份信息过长。')
      write(join(stage, 'backup.json'), json)
      renameSync(stage, join(backups, id))
      return id
    } catch (error) {
      rmSync(stage, { recursive: true, force: true })
      throw error
    }
  }

  function backup(save: string, reason: string) {
    capture(save, reason, snapshot(source(save), save))
  }

  function history(): HospitalBackup[] {
    if (!existsSync(backups) || !existsSync(cloud)) return []
    directory(backups)
    const live = new Map<string, string>()
    const items: HospitalBackup[] = []
    for (const id of readdirSync(backups).filter(id => archiveId.test(id)).sort().reverse()) {
      try {
        const meta = archive(id)
        const { save, created, reason } = meta
        if (!live.has(save)) live.set(save, snapshot(source(save), save).digest)
        items.push({ id, save, created, reason, revision: revision(meta, live.get(save)!) })
      } catch { /* Ignore foreign, unavailable or incomplete slots. */ }
    }
    return items
  }

  function restore(id: string, expected: string, requireStopped: () => void) {
    requireStopped()
    const meta = archive(id)
    const { save } = meta
    const dir = source(save)
    const current = snapshot(dir, save)
    if (revision(meta, current.digest) !== expected) throw Error('医院或备份已变化，请刷新后重新选择。')
    const from = join(backups, id)
    const target = snapshot(from, save)
    if (target.digest !== meta.digest) throw Error('医院备份校验失败。')
    if (target.digest === current.digest) throw Error('当前医院与备份一致，无需恢复。')
    const undo = capture(save, '恢复前自动备份', current)
    const stage = join(dir, '.gamegod-' + randomUUID())
    mkdirSync(stage, { mode: 0o700 })
    const original = directory(stage)
    function checkStage() {
      source(save)
      const actual = directory(stage)
      if (actual.dev !== original.dev || actual.ino !== original.ino) throw Error('临时目录已变化。')
    }
    const changed: string[] = []
    try {
      for (const [name, digest] of target.files) copy(join(from, name), join(stage, name), digest)
      if (snapshot(stage, save).digest !== target.digest) throw Error('恢复文件校验失败。')
      requireStopped()
      checkStage()
      if (snapshot(dir, save).digest !== current.digest) throw Error('医院进度已变化，请刷新。')
      // Atomic file replacements on the same filesystem. Commit career.csav last.
      const names = new Set([...current.files.keys(), ...target.files.keys()])
      names.delete('career.csav')
      names.add('career.csav')
      for (const name of names) {
        const before = current.files.get(name), after = target.files.get(name)
        if (before === after) continue
        const path = join(dir, name)
        if (before ? hash(read(path)) !== before : lstatSync(path, { throwIfNoEntry: false }))
          throw Error('医院文件已变化，请刷新。')
        if (after) {
          if (hash(read(join(stage, name))) !== after) throw Error('恢复文件校验失败。')
          renameSync(join(stage, name), path)
        } else unlinkSync(path)
        changed.push(name)
      }
      if (snapshot(source(save), save).digest !== target.digest) throw Error('恢复结果与备份不一致。')
    } catch (error) {
      if (!changed.length) throw error
      try {
        checkStage()
        archive(undo)
        for (const name of changed.reverse()) {
          const path = join(dir, name)
          const before = current.files.get(name), after = target.files.get(name)
          if (after ? hash(read(path)) !== after : lstatSync(path, { throwIfNoEntry: false })) throw Error()
          if (before) {
            copy(join(backups, undo, name), join(stage, name), before)
            renameSync(join(stage, name), path)
          } else unlinkSync(path)
        }
        if (snapshot(source(save), save).digest !== current.digest) throw Error()
      } catch { throw Error('恢复结果待核对，请勿启动游戏或重复操作。已保留恢复前备份。') }
      throw Error('恢复未完成，已回滚并核对原存档。')
    } finally {
      checkStage()
      rmSync(stage, { recursive: true, force: true })
    }
  }

  return { history, backup, restore }
}
