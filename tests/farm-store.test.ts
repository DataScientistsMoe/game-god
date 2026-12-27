import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { tmpdir } from 'node:os'
import {
  existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync,
  unlinkSync, writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { farmStore } from '../server/farm/store'

const save = '星河_4123'
const player = '-9021567283331008'
const stopped = () => {}
function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'gamegod-farm-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const saves = join(root, 'Saves'), backups = join(root, 'Backups')
  function farm(day: number, name = save, owner = player) {
    const dir = join(saves, name)
    mkdirSync(dir, { recursive: true })
    const id = name.slice(name.lastIndexOf('_') + 1)
    const farmer = '<UniqueMultiplayerID>' + owner + '</UniqueMultiplayerID>'
    const preamble = '\ufeff<?xml version="1.0" encoding="utf-8"?>'
    writeFileSync(join(dir, name), preamble + '<SaveGame><player>' + farmer + '</player><dayOfMonth>' + day +
      '</dayOfMonth><uniqueIDForThisGame>' + id + '</uniqueIDForThisGame></SaveGame>')
    writeFileSync(join(dir, 'SaveGameInfo'), preamble + '<Farmer>' + farmer + '<money>' + day + '</money></Farmer>')
  }
  const dir = join(saves, save)
  const main = join(dir, save), summary = join(dir, 'SaveGameInfo')
  return { ...farmStore(saves, backups), saves, backups, farm, dir, main, summary }
}

test('farm backup restores XML pairs and old files without touching other farms or sidecars', t => {
  const f = fixture(t)
  assert.deepEqual(f.history(), [])
  assert.equal(existsSync(f.backups), false)
  f.farm(2)
  f.farm(2, '星河_8331')
  writeFileSync(join(f.dir, 'mod.json'), '{}')
  const initial = readFileSync(f.main)
  f.backup(save, '调整背包前')
  const before = f.history()[0]
  assert.equal(before.save, save)
  f.farm(3)
  writeFileSync(f.main + '_old', initial)
  writeFileSync(f.summary + '_old', readFileSync(f.summary))
  const after = readFileSync(f.main), afterSummary = readFileSync(f.summary)
  assert.throws(() => f.restore(before.id, before.revision, stopped), /变化/)
  const current = f.history()[0]
  f.restore(current.id, current.revision, stopped)
  assert.deepEqual(readFileSync(f.main), initial)
  assert.equal(existsSync(f.main + '_old'), false)
  assert.equal(existsSync(f.summary + '_old'), false)
  assert.equal(readFileSync(join(f.dir, 'mod.json'), 'utf8'), '{}')
  assert.match(readFileSync(join(f.saves,'星河_8331','星河_8331'),'utf8'), /<dayOfMonth>2</)
  assert.equal(f.history().length, 2)
  const undo = f.history().find(h => h.id !== before.id)!
  f.restore(undo.id, undo.revision, stopped)
  assert.deepEqual(readFileSync(f.main), after)
  assert.deepEqual(readFileSync(f.summary), afterSummary)
  assert.deepEqual(readFileSync(f.main + '_old'), initial)
  assert.deepEqual(readFileSync(f.summary + '_old'), afterSummary)
})

test('foreign origins, path aliases, symlinks and hard-linked files never become restore targets', t => {
  const f = fixture(t)
  f.farm(1)
  f.backup(save, '备份')
  const entry = f.history()[0]
  const alt = fixture(t)
  alt.farm(1)
  assert.deepEqual(farmStore(alt.saves, f.backups).history(), [])
  for (const bad of ['../' + save, 'foo/' + save, '.shadow_123', 'foo:bar_123']) {
    assert.throws(() => f.backup(bad, '非法路径'))
    assert.throws(() => f.restore(bad, entry.revision, stopped))
  }
  const external = join(f.saves,'external')
  renameSync(f.main, external)
  symlinkSync(external, f.main)
  assert.throws(() => f.backup(save, '链接'))
  assert.deepEqual(f.history(), [])
  unlinkSync(f.main)
  linkSync(external, f.main)
  assert.throws(() => f.backup(save, '别名'))
  unlinkSync(f.main)
  renameSync(external, f.main)
  renameSync(f.dir, external)
  symlinkSync(external, f.dir)
  assert.throws(() => f.backup(save, '目录链接'))
  assert.throws(() => f.restore(entry.id, entry.revision, stopped))
  assert.equal(readdirSync(f.backups).length, 1)
})

test('incomplete writes, mismatched players and corrupted archives do not overwrite a farm', t => {
  const f = fixture(t)
  f.farm(1)
  const valid = readFileSync(f.summary)
  writeFileSync(f.summary, '<Farmer>')
  assert.throws(() => f.backup(save, '未完成'))
  f.farm(2, save, '552')
  writeFileSync(f.summary, valid)
  assert.throws(() => f.backup(save, '错误玩家'))
  f.farm(3)
  f.backup(save, '备份')
  f.farm(4)
  const entry = f.history()[0]
  const current = readFileSync(f.main)
  writeFileSync(join(f.backups, entry.id, save), current)
  assert.throws(() => f.restore(entry.id, entry.revision, stopped), /校验/)
  assert.deepEqual(readFileSync(f.main), current)
  assert.equal(readdirSync(f.backups).length, 1)
})

test('restore rechecks the game and live revision after staging and removes interrupted staging files', t => {
  const f = fixture(t)
  f.farm(1)
  f.backup(save, '备份')
  f.farm(2)
  const entry = f.history()[0]
  const before = readFileSync(f.main)
  let checks = 0
  assert.throws(() => f.restore(entry.id, entry.revision, () => {
    if (++checks === 2) throw Error('游戏已启动')
  }), /游戏已启动/)
  assert.deepEqual(readFileSync(f.main), before)
  checks = 0
  assert.throws(() => f.restore(entry.id, entry.revision, () => {
    if (++checks === 2) f.farm(3)
  }), /变化/)
  assert.match(readFileSync(f.main, 'utf8'), /<dayOfMonth>3</)
  assert.equal(readdirSync(f.dir).length, 2)
})

test('partial restore rolls back the summary if main-file replacement fails', t => {
  const f = fixture(t)
  f.farm(1)
  f.backup(save, '备份')
  f.farm(2)
  const entry = f.history()[0]
  const main = readFileSync(f.main), summary = readFileSync(f.summary)
  assert.throws(() => f.restore(entry.id, entry.revision, () => {
    const stage = readdirSync(f.dir).find(n => n.startsWith('.gamegod-'))
    if (stage) unlinkSync(join(f.dir, stage, save))
  }), /已回滚/)
  assert.deepEqual(readFileSync(f.main), main)
  assert.deepEqual(readFileSync(f.summary), summary)
  assert.equal(f.history().length, 2)
  assert.equal(readdirSync(f.dir).length, 2)
})
