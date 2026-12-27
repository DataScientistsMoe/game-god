import { useMemo, useState } from 'react'
import { ChevronDown, Plus, Search, X } from 'lucide-react'
import type { Action, Row, Category } from '../shared/model'
import { defaults, guardEnter, ReviewBar, type Editor } from './editing'

import { JobLevels } from './jobLevels'
import { CatalogFilters } from './catalogFilters'
import {
  buildEntries,
  chooseQuality,
  emptyFilters,
  searchTerms,
  selectEntries,
  type Entry,
  type Filters,
} from './catalog'

function RecordLine({ row, editor, quality }: { row: Row; editor: Editor; quality?: string }) {
  const staged = editor.pending.find((e) => e.row === row.id)
  const [choice, choose] = useState('')
  const action = row.actions.find((a) => a.id === (staged?.action ?? choice)) ?? row.actions[0]
  const rest = editor.pending.filter((e) => e !== staged)
  function stage(next: Action, values: Record<string, string>) {
    editor.stage([...rest, { row: row.id, action: next.id, values }])
  }
  const initial = action ? defaults(action) : {}
  if (quality) initial.quality = quality
  const values = staged?.values ?? initial
  const info = row.filter
  const absolute = ['stack', 'set', 'gear.level', 'gear.affix', 'lord.attributes'].includes(action?.id)
  const changed = action?.fields.some((f) => values[f.id] !== f.defaultValue)
  return (
    <div className={'line' + (staged ? ' dirty' : '')}>
      <div className="description">
        <b>
          {row.title} <span>{row.value}</span>
        </b>
        <small>{row.detail}</small>
        {info && (
          <div className="tags">
            {info.quality && !action?.fields.some((f) => f.id === 'quality') && (
              <span data-quality={info.quality}>{info.quality}</span>
            )}
            {info.grade && <span>{info.grade}</span>}
            {info.part && <span>{info.part}</span>}
            {info.subtype && <span>{info.subtype}</span>}
            {info.set && <span className="setName">{info.set}</span>}
          </div>
        )}
      </div>
      {action && (
        <div className="lineControls">
          {row.actions.length > 1 && (
            <select
              aria-label={row.title + '操作'}
              value={action.id}
              onChange={(e) => {
                choose(e.target.value)
                if (staged) editor.stage(rest)
              }}
            >
              {row.actions.map((a) => (
                <option value={a.id} key={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          )}
          {action.fields.map((f) => {
            function update(value: string) {
              const next = { ...values, [f.id]: value }
              if (absolute && action.fields.every((field) => next[field.id] === field.defaultValue))
                editor.stage(rest)
              else stage(action, next)
            }
            return (
              <label key={f.id}>
                {f.label}
                {f.options.length ? (
                  <select value={values[f.id]} onChange={(e) => update(e.target.value)}>
                    {f.options.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="number"
                    value={values[f.id]}
                    onFocus={(e) => e.target.select()}
                    required
                    onChange={(e) => update(e.target.value)}
                  />
                )}
              </label>
            )
          })}
          <button
            type="button"
            className="include"
            disabled={!staged && absolute && !changed}
            onClick={() => {
              if (staged) {
                editor.stage(rest)
              } else stage(action, values)
            }}
            aria-pressed={!!staged}
          >
            {staged ? <X size={14} /> : <Plus size={14} />}
            {staged ? '撤销' : '加入'}
          </button>
        </div>
      )}
    </div>
  )
}

function RecordGroup({
  entry,
  editor,
  filters,
  pendingOnly,
}: {
  entry: Entry
  editor: Editor
  filters: Filters
  pendingOnly: boolean
}) {
  const { row, children, search } = entry
  const [expanded, setExpanded] = useState<boolean>()
  const draft = children.some((c) => editor.pending.some((e) => e.row === c.id))
  const open =
    expanded ?? (draft || pendingOnly || searchTerms(filters.query).some((term) => !search.includes(term)))
  return (
    <div className={children.length ? 'withAffixes' : undefined}>
      <RecordLine row={row} editor={editor} quality={chooseQuality(entry, filters.parts.quality)} />
      {!!children.length && (
        <>
          <button className="showAffix" aria-expanded={open} type="button" onClick={() => setExpanded(!open)}>
            <ChevronDown size={15} />
            {children.length} 条稀有词条{draft ? ' · 有修改' : ''}
          </button>
          {open && (
            <div className="affixes">
              {children.map((child) => (
                <RecordLine key={child.id} row={child} editor={editor} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

interface Props {
  editor: Editor
  category: Category
  filters: Filters
  onFilter: (filters: Filters) => void
  openGear: () => void
}
export function Records({ editor, category, filters, onFilter, openGear }: Props) {
  const [limit, setLimit] = useState(40)
  const [onlyChanges, filter] = useState(false)
  const pendingOnly = onlyChanges && editor.pending.length > 0
  const catalog = category.layout === 'items' || category.layout === 'equipment'
  const jobs = category.id==='lord' ? editor.rows.find(r=>r.id.startsWith('jobs/')) : undefined
  const entries = useMemo(() => buildEntries(jobs ? editor.rows.filter(r=>r!==jobs && r.actions.length) : editor.rows), [editor.rows,jobs])
  const pending = new Set(editor.pending.map((e) => e.row))
  const matches = selectEntries(entries, filters, pending, pendingOnly)
  const shown = matches.slice(0, limit)
  const visible = new Set(shown.flatMap((e) => [e.row.id, ...e.children.map((c) => c.id)]))
  const hidden = editor.pending.filter((e) => !visible.has(e.row)).length
  function update(next: Filters) {
    setLimit(40)
    onFilter(next)
  }
  function showChanges() {
    update(emptyFilters)
    setLimit(Math.max(40, editor.pending.length))
    filter(true)
  }
  return (<>
    {jobs && <JobLevels key={jobs.id} row={jobs} editor={editor}/>}
    <form
      onKeyDown={guardEnter}
      onSubmit={(e) => {
        e.preventDefault()
        filter(false)
        // Equipment row IDs include the level. Edit affixes while their original IDs are still valid.
        editor.submit(
          category.layout === 'equipment'
            ? [...editor.pending].sort(
                (a, b) => Number(a.action === 'gear.level') - Number(b.action === 'gear.level'),
              )
            : editor.pending,
        )
      }}
    >
      <fieldset disabled={editor.busy}>
        {catalog && (
          <CatalogFilters
            entries={entries}
            category={category}
            filters={filters}
            update={update}
            openGear={openGear}
          />
        )}
        <div className="recordsBar">
          <label className="search">
            <Search size={16} />
            <input
              type="search"
              value={filters.query}
              placeholder={
                category.layout === 'equipment' ? '搜索名称、套装、词条或 ID' : '搜索名称、分类或 ID'
              }
              onChange={(e) => update({ ...filters, query: e.target.value })}
            />
          </label>
          <span role="status">
            {matches.length} / {entries.length} {category.layout === 'equipment' ? '件' : '项'}
          </span>
          <label className="check">
            <input
              type="checkbox"
              checked={pendingOnly}
              disabled={!editor.pending.length}
              onChange={(e) => {
                filter(e.target.checked)
                setLimit(40)
              }}
            />
            只看已改
          </label>
        </div>
        {shown.map((entry) => (
          <RecordGroup
            key={entry.row.id + ':' + filters.query}
            editor={editor}
            entry={entry}
            filters={filters}
            pendingOnly={pendingOnly}
          />
        ))}
        {matches.length > limit && (
          <button type="button" className="secondary more" onClick={() => setLimit(limit + 40)}>
            显示更多
          </button>
        )}
        {!matches.length && (
          <div className="empty">
            暂无匹配的项目
            <button
              type="button"
              className="secondary"
              onClick={() => {
                update(emptyFilters)
                filter(false)
              }}
            >
              清除所有筛选
            </button>
          </div>
        )}
      </fieldset>
      <ReviewBar editor={editor} subject={category.title} hiddenCount={hidden} showChanges={showChanges} />
    </form>
  </>)
}
