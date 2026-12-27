import { BattlePanel } from './battle'
import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArchiveRestore,
  ArrowRight,
  CheckCircle2,
  DatabaseBackup,
  FileInput,
  Info,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  Swords,
  X,
} from 'lucide-react'
import type { Backup, Change, Command, Diff, Slot, Snapshot } from '../shared/ggm'
import type { Game, Status } from '../shared/model'
import { api } from './api'
import { GuildBanner, GuildDialog } from './ggmControls'
import {
  describe,
  Formations,
  isValid,
  keyOf,
  PerfectGladiators,
  Progress,
  Resources,
  Warehouse,
  Roster,
  tabs,
  tabOf,
  type Tab,
} from './ggmViews'
import './gladiator.css'

interface Props {
  game: Game
  applying: (busy: boolean) => void
  loved: boolean
  favorite: () => void
  offline: (value: boolean) => void
}
type Dialog =
  | { kind: 'preview'; diffs: Diff[] }
  | { kind: 'import'; destination: string }
  | { kind: 'restore'; backup: Backup }
  | { kind: 'discard'; next: 'launch' | 'read'; slot?: string }

const request = (body: Command) => api<Snapshot>('1043260/guild', body)
const slotLabel = (slot: Slot) =>
  slot.legacy ? '旧档 · ' + slot.name.replace(/^旧[版档] · /, '') : slot.name
const unavailable = '请先正常退出游戏，等待 Steam 云同步完成后刷新。'
function Backups({
  snapshot,
  blocked,
  restore,
}: {
  snapshot: Snapshot
  blocked: boolean
  restore: (backup: Backup) => void
}) {
  const selected = snapshot.slots.find((s) => s.id === snapshot.slot)
  return (
    <section className="ggmBlock">
      <div className="ggmHeading">
        <DatabaseBackup size={17} />
        <h2>自动备份</h2>
        <small>{selected?.name}</small>
      </div>
      <p>仅显示当前存档的备份。恢复会替换这个存档的进度，请先核对目标和备份时间。</p>
      {!snapshot.backups.length && (
        <div className="ggmNotice">
          <ShieldCheck size={16} />
          这里还没有备份。应用修改前会自动备份。
        </div>
      )}
      {snapshot.backups.map((backup) => (
        <div className="ggmRow ggmBackup" key={backup.id}>
          <div>
            <b>{new Date(backup.date).toLocaleString('zh-CN')}</b>
            <p>{backup.detail}</p>
          </div>
          <button className="secondary" disabled={blocked} onClick={() => restore(backup)}>
            <ArchiveRestore size={15} />
            恢复此备份
          </button>
        </div>
      ))}
    </section>
  )
}

export function GladiatorTrainer({ game, applying, loved, favorite, offline }: Props) {
  const [data, setData] = useState<Snapshot>()
  const [drafts, setDrafts] = useState<Change[]>([])
  const [tab, setTab] = useState<Tab>('角斗士')
  const [dialog, setDialog] = useState<Dialog>()
  const [busy, setBusy] = useState(false)
  const [running, setRunning] = useState(false)
  const [launching, setLaunching] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [stale, setStale] = useState(false)
  const mounted = useRef(false)
  const submitting = useRef(false)
  const lastRun = useRef<boolean | undefined>(undefined)
  const selected = data?.slots.find((s) => s.id === data.slot)
  const destinations = data?.slots.filter((s) => s.empty && !s.legacy && !s.blocked) ?? []
  const guild = data?.guild
  const blocked = running || launching || stale || !!data?.blocked || !!selected?.blocked
  const team = drafts.find((c) => c.kind === 'squad')
  const hasTeam = !!team
  const separate = tab === '一键编队' ? drafts.length > 0 && !hasTeam : hasTeam
  const invalid = guild ? drafts.filter((c) => !isValid(c, guild, data!.resources)) : []
  function clear() {
    setDrafts([])
    setNotice('')
    setError('')
    setDialog(undefined)
  }
  function slide(next: Tab) {
    setTab(next)
    document.querySelector('main')?.scrollTo(0, 0)
  }
  function stage(change: Change, remove = false) {
    if (submitting.current || blocked) return
    setError('')
    setNotice('')
    setDrafts((prev) => {
      const rest = prev.filter((c) => keyOf(c) !== keyOf(change))
      return remove ? rest : [...rest, change]
    })
  }
  function lock(locked: boolean) {
    submitting.current = locked
    setBusy(locked)
    applying(locked)
  }
  async function read(slot?: string) {
    if (submitting.current) return
    lock(true)
    setError('')
    setNotice('')
    setDialog(undefined)
    try {
      const next = await request({ op: 'read', slot })
      if (!mounted.current) return
      offline(false)
      if (next.token !== data?.token || next.slot !== data?.slot || next.running || next.blocked) {
        setDrafts([])
        if (drafts.length) setNotice('存档或游戏状态已变化，旧草稿已清空。')
      }
      if (next.slot !== data?.slot || !next.guild) setTab(next.guild ? '角斗士' : '备份与恢复')
      setData(next)
      setStale(false)
      setRunning(next.running)
      lastRun.current = next.running
      if (next.message) setNotice(next.message)
    } catch (e) {
      setError((e as Error).message)
      setStale(true)
    } finally {
      lock(false)
    }
  }
  useEffect(() => {
    mounted.current = true
    void read()
    let polling = false
    async function poll() {
      if (polling || submitting.current) return
      polling = true
      try {
        const next = await api<Status>(game.id + '/status')
        if (!mounted.current || submitting.current) return
        offline(false)
        const active = !!next.run
        setRunning(active)
        setLaunching(next.launching)
        if (lastRun.current != null && lastRun.current !== active) {
          clear()
          setStale(true)
          setNotice(active ? '游戏已启动，旧草稿已清空。' : '游戏已退出，请等待云同步完成后刷新。')
        }
        lastRun.current = active
        if (next.error) setError(next.error)
      } catch {
        if (!mounted.current || submitting.current) return
        offline(true)
        clear()
        setStale(true)
      } finally {
        polling = false
      }
    }
    const timer = setInterval(poll, 2500)
    return () => {
      mounted.current = false
      clearInterval(timer)
    }
  }, [game.id])

  async function launch() {
    if (submitting.current || running || launching) return
    clear()
    setLaunching(true)
    lock(true)
    try {
      const next = await api<Status>(game.id + '/launch', {})
      setLaunching(next.launching)
      setRunning(!!next.run)
      setStale(true)
      if (next.error) setError(next.error)
      else setNotice('已启动战斗模组版。请在游戏中选择对应存档。')
    } catch (e) {
      setLaunching(false)
      setError((e as Error).message)
    } finally {
      lock(false)
    }
  }
  function navigate(next: 'launch' | 'read', slot?: string) {
    if (drafts.length) setDialog({ kind: 'discard', next, slot })
    else if (next === 'launch') void launch()
    else void read(slot)
  }
  async function send(action: Command) {
    if (!data || submitting.current || blocked) return
    if (action.op === 'apply' && selected?.legacy) return
    const preview = action.op === 'preview'
    lock(true)
    setNotice('')
    setError('')
    try {
      const next = await request({ ...action, slot: data.slot, token: data.token })
      if (!mounted.current) return
      if (preview) {
        if (!next.changes?.length) setError('没有需要写入的变化，请调整选择。')
        else setDialog({ kind: 'preview', diffs: next.changes })
        return
      }
      clear()
      setData(next)
      setRunning(next.running)
      lastRun.current = next.running
      if (action.op !== 'apply') slide(next.guild ? '角斗士' : '备份与恢复')
      setNotice(
        next.message ||
          (action.op === 'restore'
            ? '已恢复备份。'
            : action.op === 'import'
              ? '已导入存档，请核对名单。'
              : '已应用修改，已重新读取存档。'),
      )
    } catch (e) {
      setDialog(undefined)
      if (!preview) {
        // A lost reply must never make it possible to send a recruitment twice.
        setDrafts([])
        setStale(true)
      }
      setError((e as Error).message + (preview ? '' : ' 请刷新并核对结果，避免重复提交。'))
    } finally {
      lock(false)
    }
  }
  const slotTitle = selected ? slotLabel(selected) : '选择存档'
  const editing = guild && { guild, drafts, stage, locked: blocked }
  const working = busy || blocked
  const close = () => setDialog(undefined)
  const previewTitle = selected?.legacy ? '旧档修改预览' : '确认本次修改'
  const hasSave = !!data?.slot

  return (
    <div className="ggm">
      <GuildBanner
        game={game}
        loved={loved}
        favorite={favorite}
        running={running}
        launching={launching}
        blocked={busy}
        launch={() => navigate('launch')}
      />
      <BattlePanel running={running}/>
      <div className="ggmTop">
        <div className="ggmHeading">
          <h2>存档编辑</h2>
          <span className={'ggmTag' + (blocked || selected?.legacy ? ' ggmReadOnly' : '')}>
            {running
              ? '运行中 · 只读'
              : stale
                ? '待刷新'
                : blocked
                  ? '只读'
                  : selected?.legacy
                    ? '旧档 · 可预览'
                    : data?.guild
                      ? '离线可编辑'
                      : busy
                        ? '读取中'
                        : '离线'}
          </span>
          {!!data?.slots.length && (
            <select
              value={data.slot ?? ''}
              aria-label="选择存档"
              disabled={busy}
              onChange={(e) => navigate('read', e.currentTarget.value)}
            >
              {!hasSave && (
                <option disabled value="">
                  选择存档
                </option>
              )}
              {data.slots.map((s) => (
                <option key={s.id} value={s.id}>
                  {slotLabel(s)}
                  {s.empty ? ' · 空档' : ''}
                  {s.blocked ? ' · 不可用' : ''}
                </option>
              ))}
            </select>
          )}
          {guild && (
            <small>
              名册 {guild.fighters.length} / {guild.capacity}
            </small>
          )}
          <button className="refresh" disabled={busy} onClick={() => read(stale ? undefined : data?.slot)}>
            <RefreshCw size={15} className={busy ? 'spin' : ''} />
            刷新
          </button>
        </div>
        {hasSave && (
          <nav aria-label="角斗士公会编辑分类">
            {tabs.map((value) => (
              <button
                key={value}
                aria-current={tab === value}
                disabled={busy || (!guild && value !== '备份与恢复')}
                onClick={() => slide(value)}
              >
                {value}
                {drafts.some((c) => tabOf(c) === value) && <span className="marked" />}
              </button>
            ))}
          </nav>
        )}
      </div>
      {selected?.detail && <p className="ggmMeta">{selected.detail}</p>}
      {(running || launching || stale || selected?.blocked || data?.blocked) && (
        <div className="ggmNotice" data-kind="warn">
          <AlertTriangle size={16} />
          {running || launching
            ? unavailable
            : stale
              ? '请刷新后重新核对存档。'
              : selected?.blocked || data?.blocked}
        </div>
      )}
      {selected?.legacy && guild && (
        <div className="ggmNotice ggmRow">
          <div>
            <b>旧版存档</b>
            <p>可浏览和预览。导入当前版本的空槽后再编辑，原存档保留。</p>
            {!destinations.length && <p className="ggmWarning">当前版本没有可导入的空槽。</p>}
          </div>
          <button
            className="secondary"
            disabled={working || !destinations.length}
            onClick={() => setDialog({ kind: 'import', destination: destinations[0].id })}
          >
            <FileInput size={15} />
            导入到空档
          </button>
        </div>
      )}
      {!selected?.legacy && !blocked && guild && (
        <p className="ggmMeta">请在游戏退出、Steam 云同步完成后编辑。写入前会自动备份。</p>
      )}
      {notice && (
        <div role="status" className="ggmNotice" data-kind="success">
          <CheckCircle2 size={16} />
          {notice}
          <button aria-label="关闭提示" onClick={() => setNotice('')}>
            <X size={14} />
          </button>
        </div>
      )}
      {error && !drafts.length && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}
      {!data && (
        <div className="empty">
          {busy ? (
            <>
              <LoaderCircle className="spin" />
              正在读取本机存档…
            </>
          ) : (
            '暂时无法获取存档，请刷新重试。'
          )}
        </div>
      )}
      {data && !guild && (
        <div className="ggmNotice">
          <Info size={16} />
          {selected?.empty
            ? '当前为空档。可在上方选择其他存档，或在游戏中开始战役并保存。'
            : '请选择有效的战役存档。首次游玩请先在游戏中创建战役，保存退出后刷新。'}
        </div>
      )}
      {data && hasSave && (
        <div className="ggmBody" key={data.slot}>
          {editing && (
            <>
              {separate && tab !== '备份与恢复' && (
                <div className="ggmNotice" data-kind="warn">
                  <Info size={16} />
                  编队需要单独应用。请先应用或撤回底栏中的修改。
                </div>
              )}
              <fieldset disabled={busy || separate} key={blocked ? 'read-only' : 'editable'}>
                <section hidden={tab !== '角斗士'}>
                  <Roster {...editing} />
                </section>
                <section hidden={tab !== '完美角斗士'}>
                  <PerfectGladiators {...editing} />
                </section>
                <section hidden={tab !== '一键编队'}>
                  <Formations {...editing} />
                </section>
                <section hidden={tab !== '进度解锁'}>
                  <Progress {...editing} />
                </section>
                <section hidden={tab !== '装备库'}><Warehouse {...editing}/></section>
                <fieldset disabled={blocked} hidden={tab !== '公会资源'}>
                  <Resources {...editing} resources={data.resources} />
                </fieldset>
              </fieldset>
            </>
          )}
          {tab === '备份与恢复' && (
            <Backups
              snapshot={data}
              blocked={working || !!selected?.legacy}
              restore={(backup) => setDialog({ kind: 'restore', backup })}
            />
          )}
          {guild && drafts.length > 0 && (
            <div className="review ggmReview">
              {error && (
                <div role="alert" className="alert">
                  {error}
                </div>
              )}
              {!!invalid.length && (
                <p className="ggmWarning">
                  请检查输入　{invalid.map((c) => describe(c, guild, data.resources)).join('、')}
                </p>
              )}
              <div className="ggmWrap">
                {drafts.map((c) => (
                  <button
                    key={keyOf(c)}
                    className="ggmPill"
                    onClick={() => stage(c, true)}
                    title="撤回此项"
                    disabled={working}
                  >
                    {describe(c, guild, data.resources)}
                    <X size={13} />
                  </button>
                ))}
              </div>
              <div className="ggmRow">
                <b>
                  {slotTitle} · 已选 {drafts.length} 项
                </b>
                <div className="ggmActions">
                  <button className="ggmMuted" disabled={busy} onClick={clear}>
                    清空草稿
                  </button>
                  <button
                    className="primary"
                    disabled={working || !!invalid.length}
                    onClick={() => send({ op: 'preview', changes: drafts })}
                  >
                    {busy ? <LoaderCircle className="spin" size={15} /> : <ShieldCheck size={16} />}预览修改
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
      {dialog?.kind === 'preview' && (
        <GuildDialog title={previewTitle} busy={busy} close={close}>
          {team && guild && (
            <div className="ggmNotice">
              <Swords size={16} />
              {describe(team, guild, data!.resources)}
            </div>
          )}
          <p>
            {slotTitle} · {dialog.diffs.length} 处变化。
            {selected?.legacy
              ? '仅供预览。请先导入到空档，再在新档中选择修改。'
              : '写入前将自动备份当前存档。'}
          </p>
          <div className="ggmScroll">
            {dialog.diffs.map((diff, i) => (
              <div key={i}>
                <b>{diff.label}</b>
                <div className="ggmDiff">
                  <span>{diff.before || '空'}</span>
                  <ArrowRight size={14} />
                  <strong>{diff.after || '空'}</strong>
                </div>
                {diff.warning && <p className="ggmWarning">{diff.warning}</p>}
              </div>
            ))}
          </div>
          <div className="ggmActions">
            <button className="secondary" disabled={busy} onClick={close}>
              返回调整
            </button>
            {!selected?.legacy && (
              <button
                className="primary"
                disabled={working}
                onClick={() => send({ op: 'apply', changes: drafts })}
              >
                {busy && <LoaderCircle className="spin" size={15} />}确认应用
              </button>
            )}
          </div>
        </GuildDialog>
      )}
      {dialog?.kind === 'restore' && (
        <GuildDialog title="确认恢复存档" busy={busy} close={close}>
          <p>
            将用 {new Date(dialog.backup.date).toLocaleString('zh-CN')} 的备份替换「{slotTitle}」的进度。
            {drafts.length > 0 && '当前草稿将清空。'}
          </p>
          <p>{dialog.backup.detail}</p>
          <div className="ggmActions">
            <button className="secondary" disabled={busy} onClick={close}>
              取消
            </button>
            <button
              className="primary"
              disabled={working}
              onClick={() => send({ op: 'restore', backup: dialog.backup.id })}
            >
              确认恢复
            </button>
          </div>
        </GuildDialog>
      )}
      {dialog?.kind === 'import' && (
        <GuildDialog title="导入到空档" busy={busy} close={close}>
          <p>来源　{slotTitle}</p>
          <p>
            复制现有进度到下方空槽。保留原档，需在游戏中选择新档验证兼容性。
            {drafts.length > 0 && '预览草稿不会导入，将在成功后清空。'}
          </p>
          <label>
            当前版本目标空档
            <select
              value={dialog.destination}
              disabled={busy}
              onChange={(e) => setDialog({ kind: 'import', destination: e.currentTarget.value })}
            >
              {destinations.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <div className="ggmActions">
            <button className="secondary" disabled={busy} onClick={close}>
              取消
            </button>
            <button
              className="primary"
              disabled={working || !dialog.destination}
              onClick={() => send({ op: 'import', destination: dialog.destination })}
            >
              确认导入
            </button>
          </div>
        </GuildDialog>
      )}
      {dialog?.kind === 'discard' && (
        <GuildDialog title="确认放弃草稿" busy={busy} close={close}>
          <p>
            {dialog.next === 'read' ? '切换存档' : '启动游戏'}将放弃 {drafts.length} 项未应用的修改。
          </p>
          <div className="ggmActions">
            <button className="secondary" onClick={close}>
              继续编辑
            </button>
            <button
              className="primary"
              onClick={() => {
                clear()
                if (dialog.next === 'launch') void launch()
                else void read(dialog.slot)
              }}
            >
              放弃并继续
            </button>
          </div>
        </GuildDialog>
      )}
    </div>
  )
}
