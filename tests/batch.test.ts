import assert from 'node:assert/strict'
import test from 'node:test'
import { applyBatch } from '../server/batch'
import { pathOfIdle } from '../server/pathOfIdle'
import { EditorRequestError } from '../server/jsonEditor'
import type { Change, Edit, Result } from '../shared/model'

const token = 'fixture/2/1'
const exp = { row: '1', action: 'hero.exp', values: { count: '1000' } }
const points = { row: '1', action: 'hero.points', values: { count: '5' } }
const skill = { row: '1/7', action: 'hero.talent', values: { level: '5' } }
const stats = { row: '1', action: 'hero.attributes', values: { STR: '10', DEX: '25' } }
const field = (id: string, defaultValue = '0') => ({ id, label: id, defaultValue, options: [] })
function snapshot(): Result {
  return {
    token,
    message: '',
    rows: [
      {
        id: '1',
        title: '佣兵',
        value: '',
        detail: '',
        actions: [
          { id: exp.action, label: '经验', fields: [field('count')] },
          { id: points.action, label: '天赋点', fields: [field('count')] },
          { id: stats.action, label: '属性', fields: [field('STR', '10'), field('DEX', '10')] },
        ],
      },
      {
        id: '1/7',
        title: '技能',
        value: '',
        detail: '',
        actions: [{ id: skill.action, label: '天赋', fields: [{ ...field('level'), max: 5 }] }],
      },
    ],
  }
}
function setup() {
  const calls: Edit[] = []
  const adapter = pathOfIdle('unused')
  const initial = snapshot()
  adapter.request = async (_, edit) => {
    calls.push(edit!)
    const result = snapshot()
    if (edit?.action === exp.action) result.rows![0].actions[2].fields[0].defaultValue = '17'
    if (edit?.action === points.action) throw new EditorRequestError('写入超时', true)
    if (edit?.action === skill.action) result.message = '天赋实际等级：3。'
    return result
  }
  const run = (edits: Change[]) => applyBatch({ edits, token }, adapter, 'heroes', initial)
  return { calls, run, initial }
}
test('preflight rejects invalid tails, duplicates, busy heroes and stale saves without writes', async () => {
  const { calls, run, initial } = setup()
  for (const bad of [exp, { ...skill, values: { level: '6' } }, { ...points, values: { count: '' } }]) {
    const result = await run([exp, bad])
    assert.equal(result.failedIndex, 1)
    assert.equal(result.completed, 0)
  }
  initial.rows![0].busy = true
  assert.match((await run([skill])).error, /冒险/)
  initial.token = 'other/2/1'
  assert.match((await run([exp])).error, /失效/)
  assert.equal(calls.length, 0)
})
test('preserve automatic stat growth during a batch', async () => {
  const { calls, run } = setup()
  assert.equal((await run([exp, stats])).completed, 2)
  assert.deepEqual(calls[1].values, { STR: '17', DEX: '25' })
})
test('a timeout stops the queue and never resends the increment', async () => {
  const { calls, run } = setup()
  const result = await run([exp, points, skill])
  assert.equal(result.completed, 1)
  assert.equal(result.uncertain, true)
  assert.deepEqual(
    calls.map((c) => c.action),
    [exp.action, points.action],
  )
})
test('a capped talent is not counted as fully applied', async () => {
  const { calls, run } = setup()
  const result = await run([skill, exp])
  assert.match(result.error, /未达到目标/)
  assert.equal(result.completed, 0)
  assert.equal(calls.length, 1)
})

test('selecting multiple builds checks the updated roster and never repeats a recruit', async () => {
  const adapter = pathOfIdle('unused')
  const edits = ['105', '301', '602'].map((row) => ({ row, action: 'perfect.add', values: {} }))
  const roster = (free: number): Result => ({
    token, message: '',
    rows: edits.map(({ row, action }) => ({
      id: row, title: '流派', detail: '', value: '',
      actions: free > 0 ? [{ id: action, label: '添加佣兵', fields: [] }] : [],
    })),
  })
  const calls: string[] = []
  adapter.request = async (_, edit) => {
    calls.push(edit!.row)
    return roster(2 - calls.length)
  }
  const run = (edits: Change[]) => applyBatch({ edits, token }, adapter, 'perfect', roster(2))
  assert.equal((await run([edits[0], edits[0]])).completed, 0)
  assert.deepEqual(calls, [])
  const result = await run(edits)
  assert.equal(result.completed, 2)
  assert.equal(result.failedIndex, 2)
  assert.deepEqual(calls, ['105', '301'])
})

test('a three-party plan needs a current roster and an explicitly offered action, and submits once', async () => {
  const { initial, calls } = setup()
  const adapter = pathOfIdle('unused')
  const fill = { row: 'squad/-1/5/current', action: 'perfect.fill', values: {} }
  initial.rows = [{
    id: fill.row, title: '三支队伍', detail: '缺 6 人', value: '',
    actions: [{ id: fill.action, label: '按方案补齐', fields: [] }],
  }]
  adapter.request = async (_, edit) => {
    calls.push(edit!)
    return { ...initial, rows: [] }
  }
  const submit = (...edits: Change[]) => applyBatch({ token, edits }, adapter, 'perfect', initial)
  for (const invalid of [[{ ...fill, row: 'squad/-1/5/previous' }], [{ ...fill, action: 'perfect.recruit' }], [fill, fill]]) {
    assert.equal((await submit(...invalid)).completed, 0)
  }
  assert.equal(calls.length, 0)
  assert.equal((await submit(fill)).completed, 1)
  assert.equal(calls.length, 1)
})

test('inspired talents respect the innate level and stale optimization IDs cannot be replayed', async () => {
  const { initial, calls, run } = setup()
  initial.rows![1].actions[0].fields[0].min=2
  assert.match((await run([{...skill,values:{level:'1'}}])).error,/基础等级/)
  const growth = {row:'growth/hero1/old',action:'perfect.optimize',values:{}}
  initial.rows!.push({id:'growth/hero1/new',title:'优化',detail:'',value:'',
    actions:[{id:growth.action,label:'一键优化',fields:[]}]})
  assert.match((await run([growth])).error,/失效/)
  assert.equal(calls.length,0)
  assert.equal((await run([{...skill,values:{level:'3'}}])).completed,1)
})
