import { Check, ChevronUp, LoaderCircle, RotateCcw, X } from 'lucide-react'
import { useState, type KeyboardEvent } from 'react'
import type { Action, BatchResult, Change, Row } from '../shared/model'

export interface Editor {
  rows: Row[]
  pending: Change[]
  busy: boolean
  error: string
  stage: (changes: Change[]) => void
  submit: (changes: Change[]) => Promise<BatchResult | undefined>
}

// Enter in search or data fields must never submit a batch implicitly.
export function guardEnter(event: KeyboardEvent<HTMLFormElement>) {
  if (event.key === 'Enter' && event.target instanceof HTMLInputElement && !event.nativeEvent.isComposing)
    event.preventDefault()
}

export function defaults(action: Action) {
  return Object.fromEntries(action.fields.map((f) => [f.id, f.defaultValue]))
}

export function inlineEdit(editor: Editor, row: Row, action: Action) {
  const match = (edit: Change) => edit.row === row.id && edit.action === action.id
  const entry = editor.pending.find(match)
  const rest = editor.pending.filter((edit) => !match(edit))
  function set(values?: Change['values']) {
    editor.stage(values ? [...rest, { row: row.id, action: action.id, values }] : rest)
  }
  return { entry, set }
}

export function NumberBox({
  label,
  value,
  onChange,
  max,
  min = 0,
  decimal = false,
  placeholder,
}: {
  label: string
  value: string
  onChange: (next: string) => void
  max?: number | null
  min?: number
  decimal?: boolean
  placeholder?: string
}) {
  return (
    <input
      type="number"
      placeholder={placeholder}
      aria-label={label}
      value={value}
      min={min}
      max={max ?? undefined}
      required={!placeholder}
      step={decimal ? 'any' : 1}
      inputMode={decimal ? 'decimal' : 'numeric'}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => onChange(e.currentTarget.value)}
    />
  )
}

export function ReviewBar({
  editor,
  subject,
  blocked,
  hiddenCount = 0,
  showChanges,
}: {
  editor: Editor
  subject: string
  blocked?: string
  hiddenCount?: number
  showChanges?: () => void
}) {
  const [show, setShow] = useState(false)
  const { pending, rows, busy, stage, error } = editor
  const count = pending.length
  return (
    <div className="review">
      {hiddenCount > 0 && (
        <div className="hiddenDrafts">
          另有 {hiddenCount} 项修改未显示，也会一起应用
          <button type="button" disabled={busy} onClick={showChanges}>
            查看全部修改
          </button>
        </div>
      )}
      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}
      {show && !!count && (
        <div className="queue">
          {pending.map((change) => {
            const item = rows.find((r) => r.id === change.row)
            const action = item?.actions.find((a) => a.id === change.action)
            const values = action?.fields.flatMap((f) => {
              const next = change.values[f.id]
              if (next === undefined) return []
              const display = (value: string) => f.options.find((o) => o.value === value)?.label ?? value
              if (['hero.attributes', 'lord.attributes'].includes(change.action) && f.defaultValue === next)
                return []
              const delta = [
                'hero.exp',
                'hero.points',
                'lord.exp',
                'add',
                'item.add',
                'gear.create',
              ].includes(change.action)
              const before = delta ? '' : display(f.defaultValue) + ' → '
              return [f.label + ' ' + before + (display(next) || '未填写')]
            })
            return (
              <div key={change.row + ':' + change.action}>
                <span>
                  {item?.title ?? '项目已变动'} · {action?.label ?? change.action}
                </span>
                <strong>{values?.join(' / ')}</strong>
                <button
                  type="button"
                  title="撤销此项"
                  disabled={busy}
                  onClick={() => stage(pending.filter((e) => e !== change))}
                >
                  <X size={16} />
                </button>
              </div>
            )
          })}
        </div>
      )}
      <div className="reviewLine">
        <button
          type="button"
          className="summary"
          aria-expanded={show}
          disabled={!count}
          onClick={() => setShow(!show)}
        >
          <b>{subject}</b>
          <span>{blocked || (count ? count + ' 项待应用' : '暂无修改')}</span>
          {!!count && <ChevronUp size={15} />}
        </button>
        {!!count && (
          <button
            className="clear"
            type="button"
            disabled={busy}
            onClick={() => {
              stage([])
              setShow(false)
            }}
          >
            <RotateCcw size={15} />
            撤销全部
          </button>
        )}
        <button className="primary" type="submit" disabled={!count || busy || !!blocked}>
          {busy ? <LoaderCircle className="spin" size={16} /> : <Check size={17} />}
          {busy ? '应用中…' : '一键应用'}
        </button>
      </div>
    </div>
  )
}
