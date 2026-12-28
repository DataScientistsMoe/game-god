import { GameLanguageSwitch } from './gameLanguage'
import { useEffect, useRef, useState } from 'react'
import {
  ArchiveRestore, Backpack, CalendarDays, Check, DatabaseBackup, Gamepad2, Heart, Info,
  LoaderCircle, Play, RefreshCw, ShieldCheck, Sprout, UserRound, X,
} from 'lucide-react'
import type { FarmBackup, FarmDraft, FarmRequest, FarmState } from '../shared/farm'
import type { Game, Status } from '../shared/model'
import { seasonLabel } from '../shared/farmRules'
import { api } from './api'
import { GuildDialog } from './ggmControls'
import { FarmWorkspace } from './farmViews'
import './farm.css'

interface Props {
  game: Game
  applying: (busy: boolean) => void
  loved: boolean
  favorite: () => void
  offline: (value: boolean) => void
}

const tabs = ['出行准备', '物品库', '农夫与工具', '进度解锁', '地图与社交', '备份与恢复', '快捷操作']
const moment = (backup: FarmBackup) => new Date(backup.created).toLocaleString('zh-CN', { hour12: false })
const emptyDraft = (): FarmDraft => ({ orders: [] })

function Backups({ state, busy, select }: { state: FarmState; busy: boolean; select: (backup: FarmBackup) => void }) {
  const paused = !state.canLaunch || !!state.run || state.starting
  return (
    <section className="farmPanel">
      <div className="farmRow"><DatabaseBackup size={18}/><h2>农场存档备份</h2><small>共 {state.backups.length} 份</small></div>
      <p>应用前备份农场上一次睡觉保存的进度。恢复将替换整个农场，当天尚未存盘的操作不在备份内。</p>
      {paused && <p className="farmWarn">恢复前请确认模组版可用，正常退出游戏，等 Steam 云同步结束后刷新。</p>}
      {!state.backups.length && <div className="farmNote"><ShieldCheck size={17}/>还没有备份。首次应用前，请先在游戏里睡觉存档。</div>}
      {state.backups.map(b => (
        <div className="farmLine farmRow" key={b.id}>
          <div><b>{b.save}</b><small>{moment(b)}　{b.reason}</small></div>
          <button className="secondary" disabled={busy || paused || !b.revision} onClick={() => select(b)}>
            <ArchiveRestore size={15}/>恢复此备份
          </button>
        </div>
      ))}
    </section>
  )
}

function ProgressGuide() {
  return <section className="farmPanel">
    <h2>农场进度</h2>
    <p>从上方启动模组版，进入单人农场并关闭菜单。载入后可选择以下项目。</p>
    <ol className="farmSteps">
      <li><b>技能等级</b><p>单项升级或五项升满。过夜时由你选择职业。</p></li>
      <li><b>施工与升级</b><p>完成在建项目，住宅与工具升级保留最后一晚。</p></li>
      <li><b>特殊物品与能力</b><p>选择钥匙和特殊能力，保留社区中心进度。</p></li>
    </ol>
  </section>
}

function FarmGuide() {
  return (
    <section className="farmPanel">
      <div className="farmRow"><Sprout size={18}/><h2>连接你的农场</h2></div>
      <ol className="farmSteps">
        <li><b>启动模组版</b><p>先退出普通版游戏，从上方启动。分屏与合作模式不可编辑。</p></li>
        <li><b>选择单人存档</b><p>在游戏里载入要编辑的农场，回到可自由行动的状态。新农场请先睡觉存档。</p></li>
        <li><b>按缺口补给</b><p>核对农场和玩家，按季节选种或准备矿洞、钓鱼物资。预览后一起应用，睡觉后保存。</p></li>
      </ol>
    </section>
  )
}

export function FarmTrainer({ game, applying, loved, favorite, offline }: Props) {
  const [state, setState] = useState<FarmState>()
  const [draft, setDraft] = useState<FarmDraft>(emptyDraft)
  const [tab, setTab] = useState(0)
  const [restore, setRestore] = useState<FarmBackup>()
  const [pending, setPending] = useState<FarmRequest['op']>()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [stale, setStale] = useState(false)
  const mounted = useRef(false)
  const serial = useRef(0)
  const submitting = useRef(false)
  const last = useRef<FarmState | undefined>(undefined)
  const endpoint = game.id + '/'
  const farm = !stale && state?.snapshot
  const running = !!state?.run
  const launching = state?.starting || pending === 'launch'
  const busy = !!pending
  const active = (farm || tab === 3 || tab === 5) ? tab : 0

  function change(next: FarmDraft) {
    if (submitting.current) return
    setDraft(next)
    setNotice('')
  }

  function retire() {
    setDraft(emptyDraft())
    setRestore(undefined)
    setStale(true)
  }

  async function send(body: FarmRequest, reset = false) {
    if (submitting.current) return
    submitting.current = true
    serial.current++
    setPending(body.op)
    setError('')
    setNotice('')
    setRestore(undefined)
    if (reset) retire()
    const write = body.op === 'apply' || body.op === 'restore'
    if (write) applying(true)
    try {
      const next = await api<FarmState>(endpoint + 'farm', body)
      if (!mounted.current) return
      offline(false)
      const previous = last.current?.snapshot
      if (write || next.run !== last.current?.run || next.snapshot?.token !== previous?.token) {
        setDraft(emptyDraft())
        if (!write && previous && !reset) setNotice('农场或背包已变化，已清空旧草稿。')
      }
      if (write) {
        setNotice(next.message || (body.op === 'apply' ? '修改已应用，请在游戏中睡觉存档。' : '已恢复备份。'))
        requestAnimationFrame(() => document.querySelector('.farmNote')?.scrollIntoView({ block: 'nearest' }))
      }
      if (body.op === 'launch') setTab(current => current === 3 ? 3 : 0)
      last.current = next
      setState(write ? { ...next, message: '' } : next)
      setStale(false)
    } catch (e) {
      if (!mounted.current) return
      retire()
      setError((e as Error).message + (write ? ' 请先刷新并核对结果，再决定是否重新操作。' : ''))
    } finally {
      submitting.current = false
      if (mounted.current) setPending(undefined)
      if (write) applying(false)
    }
  }

  useEffect(() => {
    mounted.current = true
    void send({ op: 'read' })
    let polling = false
    async function poll() {
      if (polling || submitting.current) return
      polling = true
      const at = serial.current
      try {
        const status = await api<Status>(endpoint + 'status')
        if (!mounted.current || serial.current !== at) return
        offline(false)
        if (status.run !== last.current?.run || status.launching !== last.current?.starting) {
          await send({ op: 'read' }, true)
        }
      } catch {
        if (!mounted.current || serial.current !== at) return
        offline(true)
        retire()
        last.current = undefined
      } finally {
        polling = false
      }
    }
    const timer = window.setInterval(poll, 2200)
    return () => {
      mounted.current = false
      window.clearInterval(timer)
    }
  }, [game.id])

  function openTab(i: number) {
    setTab(i)
    document.querySelector('.farmTop')?.scrollIntoView({ block: 'start' })
  }
  return (
    <div className="farm">
      <section className="hero compact">
        {game.art.hero && <img className="art" src={game.art.hero} alt="" />}
        <div className="heroText">
          <div>
            <h1>{game.title}</h1>
            <div className="farmVersion">Steam · macOS　Build {game.build || '—'}　适配器 v{game.trainer?.version}</div>
            {game.installed && game.trainer && <GameLanguageSwitch key={game.id} id={game.id}/>}
          </div>
          <div className="actions">
            <button className="primary" disabled={busy || !game.installed || stale || !state?.canLaunch || !!launching || running}
              onClick={() => void send({ op: 'launch' })}>
              {launching ? <LoaderCircle className="spin" size={16}/> : running ? <Gamepad2 size={17}/> : <Play size={16} fill="currentColor"/>}
              {!game.installed ? '未安装' : launching ? '启动中…' : running ? '游戏运行中' : '启动模组版'}
            </button>
            <button className="heart" title={loved ? '取消收藏' : '添加收藏'} aria-pressed={loved} onClick={favorite}>
              <Heart size={19} fill={loved ? 'currentColor' : 'none'}/>
            </button>
          </div>
        </div>
      </section>
      <div className="farmTop">
        <div className="farmRow">
          <span className="status" data-on={!!farm}><i/>{stale ? '待刷新' : farm ? '单人已连接' : running ? '等待进档' : '未连接'}</span>
          {farm && <>
            {!!farm.assists?.length && <button className="refresh" onClick={()=>openTab(2)}>辅助中 · {farm.assists.length}</button>}
            <strong className="farmName" translate="no" title={farm.farm}>{farm.farm}</strong>
            <span className="farmName" translate="no" title={farm.player}><UserRound size={14}/>{farm.player}</span>
            <span><CalendarDays size={14}/>第 {farm.year} 年 · {seasonLabel(farm.season)} {farm.day} 日</span>
            <span><Backpack size={14}/>{farm.slots.length}/{farm.capacity} 格</span>
          </>}
          <button className="refresh" disabled={busy} onClick={() => void send({ op: 'read' })}>
            <RefreshCw size={15} className={pending === 'read' ? 'spin' : ''}/>刷新
          </button>
        </div>
        <nav aria-label="农场管理">
          {tabs.map((label, i) => (farm || i === 0 || i === 3 || i === 5) && (i!==6 || (farm && farm.workshopTools)) &&
            <button key={i} aria-current={active === i} onClick={() => openTab(i)}>{!farm && !i ? '连接农场' : label}</button>)}
        </nav>
      </div>
      {error && <div className="alert" role="alert">{error}<button disabled={busy} onClick={() => void send({ op: 'read' })}>刷新</button></div>}
      {!error && (notice || state?.message) && <div className="farmNote" role="status" data-success={!!notice}>
        {notice ? <Check size={16}/> : <Info size={16}/>}<span>{notice || state?.message}</span>
        {notice && <button aria-label="关闭提示" onClick={() => setNotice('')}><X size={15}/></button>}
      </div>}
      {!state && !error ? <div className="empty"><LoaderCircle className="spin"/>正在读取农场…</div> :
        !farm ? active === 3 ? <ProgressGuide/> : active === 5 && state && !stale ? <Backups state={state} busy={busy} select={setRestore}/> : <FarmGuide/> :
        <FarmWorkspace key={farm.token} farm={farm} tab={active} draft={draft} busy={busy} change={change}
          apply={() => void send({ op: 'apply', token: farm.token, draft })}>
          <Backups state={state} busy={busy} select={setRestore}/>
        </FarmWorkspace>}
      {restore && <GuildDialog title="恢复农场存档？" close={() => setRestore(undefined)} busy={busy}>
        <p>确认用 {moment(restore)} 的备份替换「{restore.save}」？农场将回到备份时的进度。请先退出游戏并确认云同步完成。</p>
        <div className="farmDialogActions">
          <button className="secondary" autoFocus onClick={() => setRestore(undefined)}>取消</button>
          <button className="primary" onClick={() => void send({ op: 'restore', id: restore.id, revision: restore.revision })}>确认恢复</button>
        </div>
      </GuildDialog>}
    </div>
  )
}
