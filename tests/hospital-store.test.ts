import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { tmpdir } from 'node:os'
import {
  existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync,
  rmSync, symlinkSync, unlinkSync, writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { hospitalStore } from '../server/hospital/store'

const save = '0/Saves/Slot1'
const sandbox = '123/Sandbox/海岸 医院'
const stopped = () => {}
function file(day: number, career = false) {
  const data = Buffer.alloc(28)
  data.write(career ? 'tphm' : 'tphl')
  data.writeInt32LE(career ? 2 : 3, 4)
  data.writeInt32LE(1, 8)
  data.writeInt32LE(1, 16)
  data[24] = day
  data[27] = day // extra bytes at EOF are preserved too
  return data
}

function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'gamegod-hospital-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const cloud = join(root, 'Cloud'), backups = join(root, 'Backups')
  function hospital(day: number, slot = save) {
    const dir = join(cloud, slot)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'career.csav'), file(day, true))
    writeFileSync(join(dir, '901.sav'), file(day))
    if (slot.includes('/Sandbox/')) writeFileSync(join(dir, 'sandbox.set'), 'options-' + day)
    return dir
  }
  const dir = join(cloud, save)
  return { ...hospitalStore(cloud, backups), cloud, backups, hospital, dir, root,
    main: join(dir, 'career.csav'), level: join(dir, '901.sav') }
}

test('hospital restores an entire slot and can undo a restore without changing sidecars or other slots', t => {
  const f = fixture(t)
  assert.deepEqual(f.history(), [])
  assert.equal(existsSync(f.backups), false)
  f.hospital(1)
  const second = f.hospital(9, '0/Saves/Slot2')
  const other = f.hospital(8, '123/Saves/Slot1')
  writeFileSync(f.main + '.2.bak', file(1, true))
  writeFileSync(join(f.dir, 'Save_自定义.sav'), file(1))
  f.backup(save, '培训前')
  const initial = f.history()[0]
  assert.equal(initial.save, save)
  f.hospital(2)
  unlinkSync(f.main + '.2.bak')
  unlinkSync(join(f.dir, 'Save_自定义.sav'))
  writeFileSync(f.level + '.3.bak', file(2))
  writeFileSync(join(f.dir, '902.sav'), file(2))
  writeFileSync(join(f.dir, 'mod.sav'), 'unchanged')
  assert.throws(() => f.restore(initial.id, initial.revision, stopped), /变化/)
  f.restore(initial.id, f.history()[0].revision, stopped)
  assert.deepEqual(readFileSync(f.level), file(1))
  assert.deepEqual(readFileSync(f.main), file(1, true))
  assert.deepEqual(readFileSync(f.main + '.2.bak'), file(1, true))
  assert.deepEqual(readFileSync(join(f.dir, 'Save_自定义.sav')), file(1))
  assert.equal(existsSync(join(f.dir, '902.sav')), false)
  assert.equal(existsSync(f.level + '.3.bak'), false)
  assert.equal(readFileSync(join(f.dir, 'mod.sav'), 'utf8'), 'unchanged')
  assert.deepEqual(readFileSync(join(second, '901.sav')), file(9))
  assert.deepEqual(readFileSync(join(other, '901.sav')), file(8))
  const undo = f.history().find(item => item.id !== initial.id)!
  assert.equal(undo.reason, '恢复前自动备份')
  f.restore(undo.id, undo.revision, stopped)
  assert.deepEqual(readFileSync(f.level), file(2))
  assert.deepEqual(readFileSync(f.main), file(2, true))
  assert.deepEqual(readFileSync(f.level + '.3.bak'), file(2))
  assert.deepEqual(readFileSync(join(f.dir, '902.sav')), file(2))
  assert.equal(existsSync(f.main + '.2.bak'), false)
})

test('sandbox settings follow their sandbox, while other slots leave its revision valid', t => {
  const f = fixture(t)
  const dir = f.hospital(1, sandbox)
  f.backup(sandbox, '沙盒')
  f.hospital(2, sandbox)
  const entry = f.history()[0]
  f.hospital(9)
  f.restore(entry.id, entry.revision, stopped)
  assert.equal(readFileSync(join(dir, 'sandbox.set'), 'utf8'), 'options-1')
  assert.deepEqual(readFileSync(join(dir, '901.sav')), file(1))
  assert.deepEqual(readFileSync(f.level), file(9))
})

test('unsafe paths, symlinks in slot ancestors, links in saves and foreign origins are rejected', t => {
  const f = fixture(t)
  f.hospital(1)
  f.backup(save, '备份')
  f.hospital(2)
  const entry = f.history()[0]
  const other = fixture(t)
  other.hospital(1)
  assert.deepEqual(hospitalStore(other.cloud, f.backups).history(), [])
  for (const path of ['../' + save, '/0/Saves/Slot1', '0/Saves/slot1', '0/Saves/Slot4', '0/Sandbox/..',
    '0/Sandbox/../Slot1', '0/Sandbox/a\\b', '0/Sandbox/.hidden', '0/Sandbox/a:b', '0/Sandbox/a\0b']) {
    assert.throws(() => f.backup(path, '无效'))
    assert.throws(() => f.restore(path, entry.revision, stopped))
  }
  const temp = join(f.root, 'external')
  for (const path of [f.cloud, join(f.cloud, '0'), join(f.cloud, '0/Saves'), f.dir, f.level]) {
    renameSync(path, temp)
    symlinkSync(temp, path)
    assert.throws(() => f.backup(save, '链接'))
    assert.throws(() => f.restore(entry.id, entry.revision, stopped))
    unlinkSync(path)
    renameSync(temp, path)
  }
  linkSync(f.main, temp)
  assert.throws(() => f.backup(save, '硬链接'))
  unlinkSync(temp)
  const archive = join(f.backups, entry.id)
  renameSync(archive, temp)
  symlinkSync(temp, archive)
  assert.throws(() => f.restore(entry.id, entry.revision, stopped))
  assert.deepEqual(f.history(), [])
  assert.deepEqual(readFileSync(f.level), file(2))
})

test('incomplete saves, invalid envelopes, damaged archives and cross-slot metadata do not write', t => {
  const f = fixture(t)
  f.hospital(1)
  unlinkSync(f.level)
  assert.throws(() => f.backup(save, '缺少关卡'))
  writeFileSync(f.level, file(1, true))
  assert.throws(() => f.backup(save, '错误文件头'))
  writeFileSync(f.level, file(1).subarray(0, 25))
  assert.throws(() => f.backup(save, '截断'))
  assert.equal(existsSync(f.backups), false)
  f.hospital(1)
  f.backup(save, '备份')
  f.hospital(2)
  const entry = f.history()[0]
  const archive = join(f.backups, entry.id)
  writeFileSync(join(archive, '901.sav'), file(8))
  assert.throws(() => f.restore(entry.id, entry.revision, stopped), /校验/)
  writeFileSync(join(archive, '901.sav'), file(1))
  const metadata = join(archive, 'backup.json')
  const second = f.hospital(3, '0/Saves/Slot2')
  writeFileSync(metadata, JSON.stringify({ ...JSON.parse(readFileSync(metadata, 'utf8')), save: '0/Saves/Slot2' }))
  assert.throws(() => f.restore(entry.id, f.history()[0].revision, stopped), /校验/)
  assert.deepEqual(readFileSync(f.level), file(2))
  assert.deepEqual(readFileSync(join(second, '901.sav')), file(3))
  assert.equal(readdirSync(f.backups).length, 1)
})

test('restore rechecks game state and cloud revision after staging', t => {
  const f = fixture(t)
  f.hospital(1)
  f.backup(save, '备份')
  f.hospital(2)
  const entry = f.history()[0]
  let calls = 0
  assert.throws(() => f.restore(entry.id, entry.revision, () => {
    if (++calls === 2) throw Error('游戏已启动')
  }), /游戏已启动/)
  assert.deepEqual(readFileSync(f.level), file(2))
  calls = 0
  assert.throws(() => f.restore(entry.id, entry.revision, () => {
    if (++calls === 2) f.hospital(3)
  }), /变化/)
  assert.deepEqual(readFileSync(f.level), file(3))
  assert.equal(readdirSync(f.dir).length, 2)
})

test('a late failure rolls back updated, removed and created level files and leaves a verified backup', t => {
  const f = fixture(t)
  f.hospital(1)
  writeFileSync(join(f.dir, '902.sav'), file(1))
  f.backup(save, '备份')
  f.hospital(2)
  unlinkSync(join(f.dir, '902.sav'))
  writeFileSync(join(f.dir, '903.sav'), file(2))
  const entry = f.history()[0]
  assert.throws(() => f.restore(entry.id, entry.revision, () => {
    const stage = readdirSync(f.dir).find(n => n.startsWith('.gamegod-'))
    if (stage) unlinkSync(join(f.dir, stage, 'career.csav'))
  }), /已回滚/)
  assert.deepEqual(readFileSync(f.main), file(2, true))
  assert.deepEqual(readFileSync(f.level), file(2))
  assert.deepEqual(readFileSync(join(f.dir, '903.sav')), file(2))
  assert.equal(existsSync(join(f.dir, '902.sav')), false)
  assert.equal(readdirSync(f.dir).length, 3)
  assert.equal(f.history().length, 2)
})
