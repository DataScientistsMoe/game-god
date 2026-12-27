import { searchable } from './i18n'
import type { Row, ItemFilter } from '../shared/model'

export type Facet = 'part' | 'quality' | 'grade' | 'subtype'
export type Filters = {
  group: string
  query: string
  set: string
  parts: Record<Facet, string[]>
}
export const emptyFilters: Filters = {
  group: '',
  query: '',
  set: '',
  parts: { part: [], quality: [], grade: [], subtype: [] },
}
export const facets: Facet[] = ['quality', 'grade', 'part', 'subtype']
export type Entry = {
  row: Row
  info: ItemFilter
  children: Row[]
  qualities: { value: string; label: string }[]
  search: string
}
export const setsOnly = '套装装备'
export const noSet = '非套装'
export const normalize = (s: string) => s.trim().toLowerCase()
export const searchTerms = (s: string) => normalize(s).split(/\s+/).filter(Boolean)
const rowText = (r: Row) => [r.title, r.detail, r.id, r.value].join(' ')

// A 2.2 session can still provide item categories and template qualities until the next launch.
function legacy(row: Row): ItemFilter {
  const group = ['符文', '奇物', '道具／宝箱', '资源'].find((label) => row.detail.includes(label))
  return { group: group || (row.actions.some((a) => a.id.startsWith('gear.')) ? '装备' : '其他') }
}

export function buildEntries(rows: Row[]) {
  const children = new Map<string, Row[]>()
  const entries: Entry[] = []
  for (const row of rows) {
    const keys = row.id.split('/')
    const parent =
      row.parent ?? (keys.length === 10 && keys[3] === '2' ? keys.slice(0, 7).join('/') : undefined)
    if (parent) {
      if (!children.has(parent)) children.set(parent, [])
      children.get(parent)!.push(row)
      continue
    }
    const info = row.filter ?? legacy(row)
    const options = row.actions[0]?.fields.find((f) => f.id === 'quality')?.options
    const qualities = options?.length
      ? options
      : info.quality
        ? [{ label: info.quality, value: String(info.qualityId ?? 0) }]
        : []
    const search = normalize(searchable(
      [
        rowText(row),
        info.group,
        info.part,
        info.grade,
        info.subtype,
        info.set,
        ...qualities.map((q) => q.label),
      ].filter(Boolean).map(String).join(' '),
    ))
    entries.push({ row, info, qualities, search, children: [] })
  }
  for (const e of entries) e.children = children.get(e.row.id) ?? []
  return entries
}

export function facetOptions(entries: Entry[], key: Facet) {
  const values = new Map<string, number>()
  for (const { qualities, info } of entries) {
    if (key === 'quality') {
      for (const q of qualities) values.set(q.label, Number(q.value))
    } else {
      const value = info[key]
      if (value) values.set(value, (key === 'part' ? info.partId : key === 'grade' ? info.gradeId : 0) ?? 0)
    }
  }
  return [...values.keys()].sort((a, b) => values.get(a)! - values.get(b)!)
}
export function chooseQuality(entry: Entry, selected: string[]) {
  const field = entry.row.actions[0]?.fields.find((f) => f.id === 'quality')
  if (!field || !selected.length) return
  const choices = entry.qualities.filter((q) => selected.includes(q.label))
  return (choices.find((q) => q.value === field.defaultValue) ?? choices[0])?.value
}
export function selectEntries(
  entries: Entry[],
  filters: Filters,
  pending: Set<string>,
  pendingOnly: boolean,
) {
  const terms = searchTerms(filters.query)
  return entries.filter(({ row, info, search, qualities, children }) => {
    if (filters.group && info.group !== filters.group) return false
    if (
      filters.set === setsOnly
        ? !info.set
        : filters.set === noSet
          ? !!info.set
          : filters.set && filters.set !== info.set
    )
      return false
    for (const key of facets) {
      const choices = filters.parts[key]
      if (!choices.length) continue
      if (
        key === 'quality'
          ? !qualities.some((q) => choices.includes(q.label))
          : !choices.includes(info[key] ?? '')
      )
        return false
    }
    if (pendingOnly && !pending.has(row.id) && !children.some((c) => pending.has(c.id))) return false
    return terms.every(
      (term) => search.includes(term) || children.some((c) => normalize(searchable(rowText(c))).includes(term)),
    )
  })
}
