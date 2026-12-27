import test from 'node:test'
import assert from 'node:assert/strict'
import { en, searchable } from '../web/i18n'
import { farmAssists, hospitalAssists } from '../shared/assists'
import { battleOptions } from '../shared/battle'
import { pathOfIdle } from '../server/pathOfIdle'

test('all assist controls and Path of Idle tabs have English labels',()=>{
  const trainer=pathOfIdle('/tmp').trainer
  const labels=[...battleOptions,...Object.values(farmAssists).flat(),...Object.values(hospitalAssists).flat(),
    ...trainer.categories.flatMap(c=>[c.title,c.description]),
    '农夫与工具','地图与社交','医院管理','进度解锁','公会资源','一键编队','仅显示已适配修改器的游戏']
  for(const label of labels) assert.doesNotMatch(en(label),/[\u3400-\u9fff]/,label)
})

test('format live counters, preserve identifiers and support either search language',()=>{
  assert.equal(en('赛季 2 · 槽位 1'),'Season 2 · Slot 1')
  assert.equal(en('  等级 42  '),'  Level 42  ')
  assert.equal(en('1,000 点 · 当前关系上限 8 心'),'1,000 points · Current cap 8 hearts')
  assert.equal(en('3 心'),'3 hearts')
  assert.equal(en(' (O)123 '),' (O)123 ')
  assert.equal(en('小星星'),'小星星')
  assert.match(searchable('双点医院'),/双点医院 Two Point Hospital/)
  assert.equal(en('确认应用'),'Confirm changes')
})
