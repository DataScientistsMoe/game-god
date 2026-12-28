import { GameLanguageSwitch } from './gameLanguage'
import { searchable } from './i18n'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Gamepad2, Heart, LoaderCircle, Play, RotateCcw, Search, X } from 'lucide-react'
import type { Game } from '../shared/model'

export function GuildBanner({
  game,
  loved,
  favorite,
  running,
  launching,
  blocked,
  launch,
}: {
  game: Game
  loved: boolean
  favorite: () => void
  running: boolean
  launching: boolean
  blocked: boolean
  launch: () => void
}) {
  return (
    <section className="hero compact ggmHero">
      {game.art.hero && <img className="art" src={game.art.hero} alt="" />}
      <div className="heroText">
        <div>
          <h1>{game.title}</h1>
          <div className="ggmVersion">
            Steam · macOS　Build {game.build || '—'}　GameGod v{game.trainer?.version}
          </div>
          {game.installed && game.trainer && <GameLanguageSwitch key={game.id} id={game.id}/>}
        </div>
        <div className="actions">
          <button
            className="primary"
            disabled={!game.installed || running || launching || blocked}
            onClick={launch}
          >
            {launching ? (
              <LoaderCircle size={16} className="spin" />
            ) : running ? (
              <Gamepad2 size={17} />
            ) : (
              <Play size={16} fill="currentColor" />
            )}
            {!game.installed ? '未安装' : launching ? '启动中…' : running ? '游戏运行中' : '启动模组版'}
          </button>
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
  )
}

export function GuildSearch({
  value,
  hint,
  update,
}: {
  value: string
  hint: string
  update: (value: string) => void
}) {
  return (
    <label className="search">
      <Search size={15} />
      <input
        type="search"
        aria-label={hint}
        placeholder={hint}
        value={value}
        onChange={(e) => update(e.currentTarget.value)}
      />
      {value && (
        <button type="button" onClick={() => update('')} aria-label={'清空' + hint}>
          <X size={14} />
        </button>
      )}
    </label>
  )
}

export function matches(query: string, ...content: string[]) {
  const text = content.map(searchable).join(' ').normalize('NFKC').toLowerCase()
  return query
    .trim()
    .normalize('NFKC')
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word))
}

export function GuildDialog({
  title,
  children,
  busy,
  close,
}: {
  title: string
  children: ReactNode
  busy: boolean
  close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const label = useId()
  useEffect(() => {
    const modal = dialog.current!
    modal.showModal()
    return () => modal.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      className="ggmModal"
      aria-labelledby={label}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <div className="ggmRow">
        <h2 id={label}>{title}</h2>
        <button aria-label="关闭" disabled={busy} onClick={close}>
          <X size={18} />
        </button>
      </div>
      {children}
    </dialog>
  )
}

export function NumberField({
  label,
  current,
  value,
  min,
  max,
  update,
  quick,
}: {
  label: string
  current: number
  value: number
  min: number
  max: number
  update: (value: number) => void
  quick?: number[]
}) {
  const input = useId()
  const dirty = value !== current
  const valid = Number.isSafeInteger(value) && value >= min && value <= max
  return (
    <div className={'ggmNumber' + (dirty ? ' dirty' : '')}>
      <div className="ggmRow">
        <label htmlFor={input}>{label}</label>
        {dirty && (
          <button type="button" title={'还原' + label} onClick={() => update(current)}>
            <RotateCcw size={12} />
            {current}
          </button>
        )}
      </div>
      <input
        id={input}
        type="number"
        min={min}
        max={max}
        step="1"
        required
        value={Number.isFinite(value) ? value : ''}
        aria-invalid={!valid}
        onChange={(e) => update(e.currentTarget.valueAsNumber)}
      />
      {!valid && (
        <small className="ggmWarning">
          请输入 {min} 至 {max} 的整数
        </small>
      )}
      {quick && (
        <div className="ggmActions">
          {quick.map((n) => (
            <button
              className="ggmPill"
              key={n}
              aria-label={label + '增加' + n}
              disabled={!valid || value >= max}
              onClick={() => update(Math.min(max, value + n))}
            >
              +{n.toLocaleString('zh-CN')}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
