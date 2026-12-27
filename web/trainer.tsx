import { useEffect, useRef, useState } from 'react'
import {
  ChevronRight,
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
  Search,
  Sparkles,
  Swords,
  X,
} from 'lucide-react'
import type { Edit, Game, Result, Row, Scale, Status } from '../shared/model'
import { api } from './api'

type Apply = (edit: Omit<Edit, 'token'>) => Promise<boolean>
const disconnected: Status = { run: '', launching: false, error: '' }

interface Props {
  game: Game
  loved: boolean
  favorite: () => void
  offline: (value: boolean) => void
}

export function Trainer({ game, loved, favorite, offline }: Props) {
  const [status, setStatus] = useState(disconnected)
  const [categoryId, setCategoryId] = useState(game.trainer?.categories[0].id)
  const category = game.trainer?.categories.find((c) => c.id === categoryId)
  const [result, setResult] = useState<Result>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [save, setSave] = useState('')
  const [revision, setRevision] = useState(0)
  const [drafts, setDrafts] = useState<Record<string, number | undefined>>({})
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

  useEffect(() => {
    const serial = ++generation.current
    setError('')
    setResult(undefined)
    setSave('')
    setBusy(false)
    if (!category || !status.run) return
    setBusy(true)
    api<Result>(endpoint + 'list/' + category.id, {})
      .then((data) => {
        if (serial !== generation.current) return
        setResult(data)
        setSave(data.message)
      })
      .catch((e) => {
        if (serial === generation.current) setError(e.message)
      })
      .finally(() => {
        if (serial === generation.current) setBusy(false)
      })
    return () => {
      generation.current++
    }
  }, [status.run, categoryId, revision])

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

  const apply: Apply = async (edit) => {
    if (!category || !result || busy || !connected) return false
    const serial = generation.current
    setBusy(true)
    setError('')
    try {
      const data = await api<Result>(endpoint + 'apply/' + category.id, { ...edit, token: result.token })
      if (serial !== generation.current) return false
      if (data.rows) setResult(data)
      else setRevision((n) => n + 1)
      setNotice(data.message)
      return true
    } catch (e) {
      if (serial === generation.current) setError((e as Error).message)
      return false
    } finally {
      if (serial === generation.current) setBusy(false)
    }
  }
  const label = !game.installed
    ? '未安装'
    : connected
      ? '游戏运行中'
      : status.launching
        ? '启动中…'
        : '启动游戏'
  return (
    <>
      <section className="hero">
        {game.art.hero && <img className="art" src={game.art.hero} alt="" />}
        <div className="heroText">
          <div className="platform">
            <svg viewBox="0 0 24 24" width="18" fill="currentColor" aria-hidden="true">
              <path d="M12 0A12 12 0 0 0 .1 10.6l6.4 2.7c.5-.3 1.1-.5 1.8-.5l2.9-4.2a4.6 4.6 0 1 1 4.5 4.8l-4.1 2.9a3.4 3.4 0 0 1-6.7.7L.5 15A12 12 0 1 0 12 0Zm3.8 5.6a3.1 3.1 0 1 0 0 6.2 3.1 3.1 0 0 0 0-6.2Zm0 .8a2.3 2.3 0 1 1 0 4.6 2.3 2.3 0 0 1 0-4.6ZM7 14l2 .8a1.65 1.65 0 0 1-1.3 3l-1.6-.7A2.4 2.4 0 1 0 7 14Z" />
            </svg>
            Steam <span /> macOS
          </div>
          <h1>{game.title}</h1>
          {game.name !== game.title && <p>{game.name}</p>}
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
                onClick={() => setCategoryId(c.id)}
              >
                {c.title}
              </button>
            ))}
          </nav>
          {(error || status.error) && (
            <div role="alert" className="alert">
              {error || status.error}
            </div>
          )}
          {category.scales ? (
            <div className="scales">
              {category.scales.map((scale) => {
                const row = result?.rows?.find((item) => item.id === scale.id)
                return (
                  <ScaleRow
                    key={scale.id}
                    scale={scale}
                    row={row}
                    busy={busy}
                    apply={apply}
                    draft={drafts[scale.id]}
                    change={(value) => setDrafts((prev) => ({ ...prev, [scale.id]: value }))}
                  />
                )
              })}
              {!connected && <p className="hint">可先设置倍率，启动游戏并连接后再应用。</p>}
            </div>
          ) : !connected ? (
            <div className="empty">
              <Gamepad2 />
              <h3>{category.description}</h3>
              <p>启动游戏并进入存档后可用</p>
            </div>
          ) : result?.rows ? (
            <Records
              key={category.id + result.token}
              rows={result.rows}
              busy={busy}
              apply={apply}
              error={error}
            />
          ) : (
            busy && <div className="empty">正在读取游戏数据…</div>
          )}
        </>
      )}
      {notice && (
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
  change: (value?: number) => void
  apply: Apply
}

function ScaleRow({ scale, row, busy, draft, change, apply }: ScaleProps) {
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
  async function submit() {
    if (!action || !row) return
    const ok = await apply({
      row: row.id,
      action: action.id,
      values: { [action.fields[0].id]: String(value) },
    })
    if (ok) change()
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
          title={'提高' + title}
          disabled={busy || position >= end}
          onClick={() => move(position + step)}
        >
          <Plus size={16} />
        </button>
      </div>
      <output>{value}×</output>
      <button
        className="reset"
        title={title + '恢复到 1×'}
        disabled={busy || value === 1}
        onClick={() => change(1)}
      >
        <RotateCcw size={16} />
      </button>
      {row && (
        <button className="apply" disabled={busy || value === current} onClick={submit}>
          应用
        </button>
      )}
    </div>
  )
}

function Records({ rows, busy, apply, error }: { rows: Row[]; busy: boolean; apply: Apply; error: string }) {
  const [query, setQuery] = useState('')
  const [selected, select] = useState<Row>()
  const [index, setIndex] = useState(0)
  const [limit, setLimit] = useState(50)
  const dialog = useRef<HTMLDialogElement>(null)
  const action = selected?.actions[index]
  const matches = rows.filter((item) =>
    [item.title, item.detail, item.id, item.value]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  )
  return (
    <>
      <div className="recordsBar">
        <label className="search">
          <Search size={17} />
          <input
            placeholder="搜索名称、分类或 ID"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setLimit(50)
            }}
          />
        </label>
        <span>{matches.length} 项</span>
      </div>
      {matches.slice(0, limit).map((row) => (
        <button
          key={row.id}
          className="record"
          disabled={busy || !row.actions.length}
          onClick={() => {
            select(row)
            setIndex(0)
            dialog.current?.showModal()
          }}
        >
          <div className="description">
            <b>{row.title}</b>
            <small>{row.detail}</small>
          </div>
          <strong>{row.value}</strong>
          {row.actions.length > 0 && <ChevronRight size={16} />}
        </button>
      ))}
      {matches.length > limit && (
        <button className="secondary more" onClick={() => setLimit(limit + 50)}>
          显示更多
        </button>
      )}
      {!matches.length && <p className="empty">{query ? '没有匹配的项目' : '当前分类暂无数据'}</p>}
      <dialog ref={dialog} onClose={() => select(undefined)}>
        {selected && action && (
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              const values = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
              if (await apply({ row: selected.id, action: action.id, values })) dialog.current?.close()
            }}
          >
            <div className="section">
              <h2>{selected.title}</h2>
              <button type="button" title="关闭" onClick={() => dialog.current?.close()}>
                <X />
              </button>
            </div>
            <p>
              {selected.detail}　{selected.value}
            </p>
            <label>
              操作
              <select value={index} onChange={(e) => setIndex(Number(e.target.value))}>
                {selected.actions.map((option, i) => (
                  <option key={option.id} value={i}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            {action.fields.map((field) => (
              <label key={action.id + field.id}>
                {field.label}
                {field.options.length ? (
                  <select name={field.id} defaultValue={field.defaultValue}>
                    {field.options.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input required name={field.id} defaultValue={field.defaultValue} />
                )}
              </label>
            ))}
            {error && <p className="alert">{error}</p>}
            <button className="primary" disabled={busy}>
              {busy ? '处理中…' : '确认应用'}
            </button>
          </form>
        )}
      </dialog>
    </>
  )
}
