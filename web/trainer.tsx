import { GameLanguageSwitch } from './gameLanguage'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  Gamepad2,
  Gauge,
  Gift,
  Heart,
  LoaderCircle,
  Minus,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Swords,
} from 'lucide-react'
import type { BatchResult, Change, Game, Result, Row, Scale, Status } from '../shared/model'
import { useContext } from 'react'
import { LanguageContext } from './i18n/render'
import { api } from './api'

import { ProgressPanel } from './progress'
import { Heroes } from './heroes'
import { PerfectMercenaries } from './perfect'
import { Records } from './records'
import { emptyFilters, type Filters } from './catalog'
import { defaults, ReviewBar, type Editor } from './editing'

const disconnected: Status = { run: '', launching: false, error: '' }

interface Props {
  game: Game
  applying: (busy: boolean) => void
  loved: boolean
  favorite: () => void
  offline: (value: boolean) => void
}

export function Trainer({ game, loved, favorite, offline, applying }: Props) {
  const language=useContext(LanguageContext)
  const [status, setStatus] = useState(disconnected)
  const [categoryId, setCategoryId] = useState(game.trainer?.categories[0].id)
  const category = game.trainer?.categories.find((c) => c.id === categoryId)
  const [result, setResult] = useState<Result>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [save, setSave] = useState('')
  const [revision, setRevision] = useState(0)
  const [filters, setFilters] = useState<Record<string, Filters>>({})
  const [drafts, setDrafts] = useState<Record<string, Change[]>>({})
  const [feedback, setFeedback] = useState('')
  const token = useRef('')
  const submitting = useRef(false)
  function stage(changes: Change[]) {
    if (!category) return
    setNotice('')
    setDrafts((previous) => ({ ...previous, [category.id]: changes }))
    setFeedback('')
  }
  const pending = category ? (drafts[category.id] ?? []) : []
  const generation = useRef(0)
  const connected = !!status.run
  const endpoint = game.id + '/'

  useEffect(() => {
    let active = true
    async function poll() {
      try {
        const next = await api<Status>(endpoint + 'status')
        if (!active) return
        offline(false)
        setStatus(next)
      } catch {
        if (!active) return
        offline(true)
        setStatus(disconnected)
      }
    }
    if (!game.trainer) return
    poll()
    const timer = setInterval(poll, 1800)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [game.id])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), 3500)
    return () => clearTimeout(timer)
  }, [notice])

  // Retire the previous snapshot before a new category or game session is interactive.
  useLayoutEffect(() => {
    const serial = ++generation.current
    setError('')
    setFeedback('')
    setResult(undefined)
    if (!status.run && token.current) {
      token.current = ''
      setDrafts({})
      setFilters({})
      setNotice('连接已断开，请重新核对游戏数据。')
    }
    setSave('')
    setBusy(false)
    if (!category || !status.run) return
    setBusy(true)
    api<Result>(endpoint + 'list/' + category.id, {})
      .then((data) => {
        if (serial !== generation.current) return
        if (token.current && token.current !== data.token) {
          setDrafts({})
          setFilters({})
          setNotice('已切换存档，旧存档的编辑已清除。')
        }
        token.current = data.token
        setResult(data)
        setSave(data.message)
      })
      .catch((e) => {
        if (serial !== generation.current) return
        const needsRestart = ['perfect','progress'].includes(category.layout ?? '') && /^未知的编辑分类[。.]?$/.test(e.message)
        setError(needsRestart ? '当前运行的游戏模组版本过旧。请退出游戏，再通过 GameGod 重新启动。' : e.message)
      })
      .finally(() => {
        if (serial === generation.current) setBusy(false)
      })
    return () => {
      generation.current++
    }
  }, [status.run, categoryId, revision])

  function selectCategory(id: string) {
    if (id !== categoryId) {
      setResult(undefined)
      setCategoryId(id)
    }
    setNotice('')
    document.querySelector('main')?.scrollTo(0, 0)
  }

  async function launch() {
    setError('')
    setStatus({ ...disconnected, launching: true })
    try {
      setStatus(await api<Status>(endpoint + 'launch', {}))
    } catch (e) {
      setStatus(disconnected)
      setError((e as Error).message)
    }
  }

  async function submit(edits: Change[]) {
    if (!category || !result || !edits.length || busy || submitting.current || !connected) return
    const serial = generation.current
    const immediate = category.layout === 'perfect'
    submitting.current = true
    applying(true)
    setBusy(true)
    setFeedback('')
    if (immediate) setNotice('')
    try {
      const response = await api<BatchResult>(endpoint + 'batch/' + category.id, {
        token: result.token,
        // Drafts keep only edited stats, so a refresh cannot overwrite the others.
        edits: edits.map((edit) => {
          if (edit.action !== 'hero.attributes') return edit
          const action = result.rows
            ?.find((r) => r.id === edit.row)
            ?.actions.find((a) => a.id === edit.action)
          return action ? { ...edit, values: { ...defaults(action), ...edit.values } } : edit
        }),
      })
      if (serial !== generation.current) return
      const { completed, result: updated, error: issue, uncertain } = response
      const done = new Set(edits.slice(0, completed + (uncertain ? 1 : 0)))
      if (!immediate) stage(pending.filter((e) => !done.has(e)))
      if (updated?.rows) setResult(updated)
      if (issue) {
        if (immediate) {
          const progress = edits.length > 1 ? `已添加 ${completed} / ${edits.length} 名佣兵。 ` : ''
          setFeedback(progress + issue + (uncertain ? ' 请核对当前佣兵与出战阵容，再决定是否重试。' : ''))
        } else {
          const failed = edits[response.failedIndex ?? completed]
          const row = result.rows?.find((r) => r.id === failed?.row)
          const name = [row?.title, row?.actions.find((a) => a.id === failed?.action)?.label]
            .filter(Boolean)
            .join(' · ')
          setFeedback(
            '已应用 ' +
              completed +
              ' / ' +
              edits.length +
              ' 项。' +
              (name ? name + ' · ' : '') +
              issue +
              (uncertain ? ' 该项结果待核对，已移出待应用列表。' : ''),
          )
        }
      } else {
        setNotice(
          edits.length === 1 && updated && edits[0].action !== 'hero.quality'
            ? updated.message
            : immediate && edits.length > 1
              ? `已添加 ${completed} 名佣兵。`
              : '已应用 ' + completed + ' 项修改',
        )
      }
      if (issue || !updated?.rows) {
        const fresh = await api<Result>(endpoint + 'list/' + category.id, {}).catch(() => null)
        if (serial !== generation.current) return
        if (!fresh || fresh.token !== result.token) {
          setResult(undefined)
          setError((immediate && issue ? issue + ' ' : '') + '请刷新并核对当前存档与修改结果。')
        } else {
          setSave(fresh.message)
          setResult(fresh)
        }
      }
      return response
    } catch (e) {
      if (serial !== generation.current) return
      if (!immediate) stage(pending.filter((change) => !edits.includes(change)))
      setError((e as Error).message + ' 结果未确认，请刷新核对，避免重复应用。')
      setResult(undefined)
    } finally {
      applying(false)
      submitting.current = false
      if (serial === generation.current) setBusy(false)
    }
  }

  const editor: Editor = { rows: result?.rows ?? [], pending, busy, stage, submit, error: feedback }
  const label = !game.installed
    ? '未安装'
    : connected
      ? '游戏运行中'
      : status.launching
        ? '启动中…'
        : '启动游戏'
  return (
    <>
      <section className={connected ? 'hero compact' : 'hero'}>
        {game.art.hero && <img className="art" src={game.art.hero} alt="" />}
        <div className="heroText">
          <div className="platform">
            <svg viewBox="0 0 24 24" width="18" fill="currentColor" aria-hidden="true">
              <path d="M12 0A12 12 0 0 0 .1 10.6l6.4 2.7c.5-.3 1.1-.5 1.8-.5l2.9-4.2a4.6 4.6 0 1 1 4.5 4.8l-4.1 2.9a3.4 3.4 0 0 1-6.7.7L.5 15A12 12 0 1 0 12 0Zm3.8 5.6a3.1 3.1 0 1 0 0 6.2 3.1 3.1 0 0 0 0-6.2Zm0 .8a2.3 2.3 0 1 1 0 4.6 2.3 2.3 0 0 1 0-4.6ZM7 14l2 .8a1.65 1.65 0 0 1-1.3 3l-1.6-.7A2.4 2.4 0 1 0 7 14Z" />
            </svg>
            Steam <span /> macOS
          </div>
          <h1>{game.title}</h1>
          {language==='zh' && game.name !== game.title && <p>{game.name}</p>}
          {game.installed && game.trainer && <GameLanguageSwitch key={game.id} id={game.id}/>}
          <div className="actions">
            {game.trainer ? (
              <button
                className="primary"
                disabled={connected || status.launching || !game.installed}
                onClick={launch}
              >
                {status.launching ? (
                  <LoaderCircle className="spin" />
                ) : connected ? (
                  <Gamepad2 />
                ) : (
                  <Play size={17} fill="currentColor" />
                )}
                {label}
              </button>
            ) : (
              <a className="primary" href={'steam://rungameid/' + game.id}>
                <Play size={16} fill="currentColor" />
                通过 Steam 启动
              </a>
            )}
            <button
              className="heart"
              aria-pressed={loved}
              title={loved ? '取消收藏' : '添加收藏'}
              onClick={favorite}
            >
              <Heart size={20} fill={loved ? 'currentColor' : 'none'} />
            </button>
          </div>
        </div>
      </section>
      {!game.trainer || !category ? (
        <div className="empty">
          <Gamepad2 />
          <h2>这款游戏暂未适配修改器</h2>
          <p>
            Steam AppID {game.id} · Build {game.build}
          </p>
        </div>
      ) : (
        <>
          <div className="section heading">
            <h2>修改器</h2>
            <span data-on={connected} className="status">
              <i />
              {connected ? '已连接' : status.launching ? '正在连接' : '未连接'}
            </span>
            <span className="save">{save || 'v' + game.trainer.version}</span>
            <button
              className="refresh"
              disabled={busy}
              title="刷新状态与当前分类"
              onClick={async () => {
                try {
                  setStatus(await api<Status>(endpoint + 'status'))
                  setRevision((n) => n + 1)
                  if (!connected) setNotice('请先启动游戏，连接后可读取实时数据。')
                } catch (e) {
                  setError((e as Error).message)
                }
              }}
            >
              <RefreshCw size={16} className={busy ? 'spin' : ''} />
              刷新
            </button>
          </div>
          <nav>
            {game.trainer.categories.map((c) => (
              <button
                key={c.id}
                aria-current={category === c}
                disabled={busy}
                onClick={() => selectCategory(c.id)}
              >
                {c.title}
                {!!drafts[c.id]?.length && <span className="marked" />}
              </button>
            ))}
          </nav>
          {(error || status.error) && (
            <div role="alert" className="alert">
              {error || status.error}
            </div>
          )}
          {category.scales ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                submit(pending)
              }}
            >
              <div className="scales">
                {category.scales.map((scale) => {
                  const row = editor.rows.find((item) => item.id === scale.id)
                  const draft = pending.find((edit) => edit.row === scale.id)
                  const field = row?.actions[0]?.fields[0]
                  const key = field?.id ?? (scale.steps ? 'speed' : 'multiplier')
                  return (
                    <ScaleRow
                      key={scale.id}
                      scale={scale}
                      row={row}
                      busy={busy}
                      draft={draft ? Number(draft.values[key]) : undefined}
                      change={(value) => {
                        const rest = pending.filter((e) => e.row !== scale.id)
                        stage(
                          value === Number(field?.defaultValue ?? 1)
                            ? rest
                            : [
                                ...rest,
                                {
                                  row: scale.id,
                                  action: row?.actions[0]?.id ?? scale.id,
                                  values: { [key]: String(value) },
                                },
                              ],
                        )
                      }}
                    />
                  )
                })}
              </div>
              <ReviewBar
                editor={editor}
                subject={category.title}
                blocked={!connected ? '连接后可应用' : !result ? '等待读取' : undefined}
              />
            </form>
          ) : !connected ? (
            <div className="empty">
              <Gamepad2 />
              <h3>{category.description}</h3>
              <p>启动游戏并进入存档后可用</p>
            </div>
          ) : result?.rows ? (
            category.layout === 'progress' ? (
              <ProgressPanel key={editor.rows[0]?.id} editor={editor} />
            ) : category.layout === 'heroes' ? (
              <Heroes key={result.token} editor={editor} />
            ) : category.layout === 'perfect' ? (
              <PerfectMercenaries key={result.token} editor={editor} notice={notice} />
            ) : (
              <Records
                key={category.id + result.token}
                editor={editor}
                category={category}
                filters={filters[category.id] ?? emptyFilters}
                onFilter={(next) => setFilters((prev) => ({ ...prev, [category.id]: next }))}
                openGear={() => category.gearLink && selectCategory(category.gearLink)}
              />
            )
          ) : (
            busy && <div className="empty">正在读取游戏数据…</div>
          )}
        </>
      )}
      {notice && (category?.layout !== 'perfect' || !result?.rows) && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </>
  )
}

interface ScaleProps {
  scale: Scale
  row?: Row
  draft?: number
  busy: boolean
  change: (value: number) => void
}

function ScaleRow({ scale, row, busy, draft, change }: ScaleProps) {
  const { steps, title, min, max, icon } = scale
  const Icon = { speed: Gauge, loot: Gift, damage: Swords, xp: Sparkles }[icon]
  const action = row?.actions[0]
  const current = Number(action?.fields[0].defaultValue ?? 1)
  const value = draft ?? current
  const position = steps ? Math.max(0, steps.indexOf(value)) : value
  const start = steps ? 0 : min
  const end = steps ? steps.length - 1 : max
  const step = steps ? 1 : 0.1
  function move(next: number) {
    const offset = Math.max(start, Math.min(end, next))
    change(steps ? steps[offset] : Number(offset.toFixed(1)))
  }
  return (
    <div className="scale">
      <div className={'tile ' + icon}>
        <Icon size={22} />
      </div>
      <div className="description">
        <b>{title}</b>
        <small>{row && value !== current ? '当前 ' + current + '× · 待应用' : scale.detail}</small>
      </div>
      <div className="adjust">
        <button
          type="button"
          title={'降低' + title}
          disabled={busy || position <= start}
          onClick={() => move(position - step)}
        >
          <Minus size={16} />
        </button>
        <input
          aria-label={title}
          aria-valuetext={value + '×'}
          type="range"
          min={start}
          max={end}
          step={step}
          value={position}
          disabled={busy}
          style={{ backgroundSize: ((position - start) / (end - start)) * 100 + '% 100%' }}
          onChange={(e) => move(e.target.valueAsNumber)}
        />
        <button
          type="button"
          title={'提高' + title}
          disabled={busy || position >= end}
          onClick={() => move(position + step)}
        >
          <Plus size={16} />
        </button>
      </div>
      <output>{value}×</output>
      <button
        type="button"
        className="reset"
        title={title + '恢复到 1×'}
        disabled={busy || value === 1}
        onClick={() => change(1)}
      >
        <RotateCcw size={16} />
      </button>
    </div>
  )
}
