import test from 'node:test'
import assert from 'node:assert/strict'
import type { Row } from '../shared/model'
import {
  buildEntries,
  chooseQuality,
  emptyFilters,
  facetOptions,
  noSet,
  selectEntries,
  setsOnly,
  type Filters,
} from '../web/catalog'

const base: Row = { id: '1', title: '长剑', value: '', detail: '', actions: [] }
const equipment = buildEntries([
  { ...base, filter: { group: '装备', quality: '神话', grade: '极品的', part: '武器', set: '示例套装' } },
  {
    ...base,
    id: '2',
    title: '长靴',
    filter: { group: '装备', quality: '传说', grade: '普通的', part: '靴子' },
  },
  {
    ...base,
    id: '3',
    title: '指环',
    filter: { group: '装备', quality: '传说', grade: '极品的', part: '戒指' },
  },
  { ...base, id: '1/11', title: '暴击加成', parent: '1' },
])
const filter = (options: Partial<Filters>) =>
  selectEntries(equipment, { ...emptyFilters, ...options }, new Set(), false).map((e) => e.row.id)
test('multi-selects use OR within one facet and AND across independent facets', () => {
  const parts = {
    ...emptyFilters.parts,
    quality: ['神话', '传说'],
    grade: ['极品的'],
    part: ['武器', '靴子'],
  }
  assert.deepEqual(filter({ parts }), ['1'])
  assert.deepEqual(filter({ set: setsOnly }), ['1'])
  assert.deepEqual(filter({ set: '示例套装' }), ['1'])
  assert.deepEqual(filter({ set: noSet }), ['2', '3'])
  assert.deepEqual(filter({ parts, set: noSet }), [])
})
test('affixes count once with their parent and can be found by search or pending edits', () => {
  assert.equal(equipment.length, 3)
  assert.deepEqual(filter({ query: ' 暴击  示例套装 ' }), ['1'])
  const pending = selectEntries(equipment, emptyFilters, new Set(['1/11']), true)
  assert.equal(pending[0].row.id, '1')
  assert.equal(pending[0].children[0].title, '暴击加成')
})
test('template qualities include every supported choice, owned items use their actual quality', () => {
  const rows = buildEntries([
    {
      ...base,
      filter: { group: '符文', subtype: '攻击', quality: '普通' },
      actions: [
        {
          id: 'item.add',
          label: '添加',
          fields: [
            {
              id: 'quality',
              label: '品质',
              defaultValue: '1',
              options: [
                { label: '传说', value: '4' },
                { label: '普通', value: '1' },
              ],
            },
          ],
        },
      ],
    },
    { ...base, id: '2', filter: { group: '符文', subtype: '防御', quality: '普通', qualityId: 1 } },
  ])
  const filters = { ...emptyFilters, group: '符文', parts: { ...emptyFilters.parts, quality: ['传说'] } }
  assert.deepEqual(facetOptions(rows, 'quality'), ['普通', '传说'])
  assert.deepEqual(
    selectEntries(rows, filters, new Set(), false).map((e) => e.row.id),
    ['1'],
  )
  assert.equal(chooseQuality(rows[0], ['传说']), '4')
  assert.equal(chooseQuality(rows[0], ['普通', '传说']), '1')
  assert.equal(chooseQuality(rows[1], ['传说']), undefined)
})
test('older item rows still support category filtering and retain child actions', () => {
  const entries = buildEntries([
    { ...base, id: '0/2/4/2/1/4/25' },
    { ...base, id: '0/2/4/2/1/4/25/1/22/4' },
    { ...base, id: '3/99', detail: '符文 · #99' },
  ])
  assert.equal(entries[0].children.length, 1)
  assert.equal(entries[1].info.group, '符文')
})
