import type { Adapter } from './adapter'
import { EditorRequestError } from './jsonEditor'
import type { BatchResult, Change, Edit, Result } from '../shared/model'

export function parseChange(input: unknown, token: unknown, snapshot?: Result, adapter?: Adapter): Edit {
  if (!input || typeof input !== 'object') throw Error('编辑指令无效。')
  const { row, action, values } = input as Change
  const selected = snapshot?.rows?.find((item) => item.id === row)
  const operation = selected?.actions.find((item) => item.id === action)
  if (!snapshot || typeof token !== 'string' || !token || snapshot.token !== token || !operation || !selected)
    throw Error('选择已失效，请刷新。')
  if (
    adapter &&
    (!values ||
      typeof values !== 'object' ||
      Array.isArray(values) ||
      Object.keys(values).length !== operation.fields.length)
  )
    throw Error('编辑字段无效。')
  const fields: Record<string, string> = {}
  for (const field of operation.fields) {
    const value = values && Object.hasOwn(values, field.id) ? values[field.id] : undefined
    if (typeof value !== 'string' || (field.options.length && !field.options.some((o) => o.value === value)))
      throw Error('请检查输入：' + field.label)
    if (adapter) {
      if (typeof field.max === 'number' && Number(value) > field.max)
        throw Error(`${field.label}不能超过 ${field.max}。`)
    }
    fields[field.id] = value
  }
  const edit = { token, row, action, values: fields }
  adapter?.validate?.(edit, selected, snapshot)
  return edit
}

export async function applyBatch(
  input: { token: string; edits: unknown[] },
  adapter: Adapter,
  category: string,
  snapshot?: Result,
): Promise<BatchResult> {
  let completed = 0
  let result: Result | null = null
  let item = 0
  try {
    const { token, edits } = input ?? {}
    if (!Array.isArray(edits) || !edits.length) throw Error('请提供至少一条编辑指令。')
    const seen = new Set<string>()
    const changes = edits.map((input, index) => {
      item = index + 1
      const change = parseChange(input, token, snapshot, adapter)
      const identity = JSON.stringify([change.row, change.action])
      if (seen.has(identity)) throw Error('同一条目和操作在批次中只能提交一次。')
      seen.add(identity)
      return change
    })
    for (let change of changes) {
      item = completed + 1
      if (result) {
        if (snapshot && adapter.rebase) change = adapter.rebase(change, snapshot, result)
        change = parseChange(change, token, result, adapter)
      }
      const next = await adapter.request(category, change)
      if (next.token !== token) throw new EditorRequestError('游戏或存档已切换，请刷新核对。', true)
      adapter.checkResult?.(change, next)
      result = next
      completed++
    }
    return { completed, result, error: '', uncertain: false }
  } catch (error) {
    const message = error instanceof Error ? error.message : '批量编辑失败。'
    return {
      completed,
      result,
      failedIndex: item ? item - 1 : undefined,
      error: item ? `第 ${item} 条：${message}` : message,
      uncertain: error instanceof EditorRequestError && error.uncertain,
    }
  }
}
