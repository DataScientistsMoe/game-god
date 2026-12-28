import { GameLanguageSwitch } from './gameLanguage'
import { useEffect, useRef, useState } from 'react'
import { ArchiveRestore, Check, CircleDollarSign, DatabaseBackup, Gamepad2, Heart, Hospital,
  Info, LoaderCircle, Play, RefreshCw, ShieldCheck, Star, X } from 'lucide-react'
import type { Game, Status } from '../shared/model'
import type { HospitalBackup, HospitalDraft, HospitalRequest, HospitalState } from '../shared/hospital'
import { api } from './api'
import { GuildDialog } from './ggmControls'
import { HospitalWorkspace } from './hospitalViews'
import './hospital.css'

interface Props {
  game: Game
  applying: (busy: boolean) => void
  loved: boolean
  favorite: () => void
  offline: (value: boolean) => void
}

const tabs = ['员工培训', '科室补缺', '医院管理', '进度解锁', '备份与恢复']
const backupTab = tabs.length - 1
const time = (backup: HospitalBackup) => new Date(backup.created).toLocaleString('zh-CN', { hour12: false })

function ProgressGuide() {
  return <section className="tphBox">
    <h2>医院进度</h2>
    <p>从上方启动模组版，进入医院，手动保存并暂停。载入后可选择以下项目。</p>
    <ol className="tphSteps">
      <li><b>房间建筑</b><p>开放当前生涯的建造许可，保留关卡和扩展包限制。</p></li>
      <li><b>机器升级</b><p>解锁机器升级许可，仍需勤杂工施工。</p></li>
      <li><b>员工满星</b><p>按岗位升至最高职级，保留资格，重置当级经验。</p></li>
    </ol>
  </section>
}

function Guide() {
  return <section className="tphBox">
    <div className="tphRow"><Hospital size={18}/><h2>连接你的医院</h2></div>
    <ol className="tphSteps">
      <li><b>启动模组版</b><p>先退出普通版，在上方启动模组版。在游戏中选择要经营的医院。</p></li>
      <li><b>存盘并暂停</b><p>在游戏里保存一次，再暂停时间。回到这里刷新，核对存档和医院名称。</p></li>
      <li><b>按岗位培训</b><p>筛选员工或查看科室缺口，预览后一起应用。回到游戏核对结果并手动保存。</p></li>
    </ol>
  </section>
}

function Backups({ state, busy, select }: { state: HospitalState; busy: boolean; select: (b: HospitalBackup) => void }) {
  const locked = !!state.run || state.starting || !state.canLaunch
  return <section className="tphBox">
    <div className="tphRow"><DatabaseBackup size={18}/><h2>医院存档备份</h2><small>共 {state.backups.length} 份</small></div>
    <p>每次应用前备份最近一次存盘的整个槽位，包含该槽位内其他医院。尚未保存的操作不在备份内。</p>
    {locked && <p className="tphWarn">请先退出游戏，等待 Steam 云同步结束，确认模组版可用后刷新。</p>}
    {!state.backups.length && <div className="tphRow tphLine"><ShieldCheck size={17}/>尚无可用备份。首次修改前请先在游戏中存盘。</div>}
    {state.backups.map(b => <div className="tphRow tphLine" key={b.id}>
      <div><b>{b.save}</b><small>{time(b)}　{b.reason}</small></div>
      <button className="secondary tphPush" disabled={busy || locked || !b.revision} onClick={() => select(b)}>
        <ArchiveRestore size={15}/>恢复此备份
      </button>
    </div>)}
  </section>
}

export function HospitalTrainer({ game, applying, loved, favorite, offline }: Props) {
  const [state, setState] = useState<HospitalState>()
  const [tab, setTab] = useState(0)
  const [draft, setDraft] = useState<HospitalDraft>({ training: [] })
  const [restore, setRestore] = useState<HospitalBackup>()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pending, setPending] = useState<HospitalRequest['op']>()
  const [stale, setStale] = useState(false)
  const mounted = useRef(false)
  const sending = useRef(false)
  const sequence = useRef(0)
  const previous = useRef<HospitalState | undefined>(undefined)
  const bar = useRef<HTMLDivElement>(null)
  const prefix = game.id + '/'
  const hospital = !stale && state?.snapshot
  const running = !!state?.run
  const launching = !!state?.starting || pending === 'launch'
  const busy = !!pending
  const active = (hospital || tab === 3 || tab === backupTab) ? tab : 0
  const writable = !!hospital && hospital.paused && !hospital.blocked
  const status = stale ? '待刷新' : hospital ? writable ? '已暂停' : '只读' : running ? '等待进档' : '未连接'

  function retire() {
    setDraft({ training: [] })
    setRestore(undefined)
    setStale(true)
  }

  async function send(body: HospitalRequest, invalidate = false) {
    if (sending.current) return
    sending.current = true
    sequence.current++
    setPending(body.op)
    setNotice('')
    setError('')
    setRestore(undefined)
    if (invalidate) retire()
    const write = body.op === 'restore' || body.op === 'apply'
    if (write) applying(true)
    try {
      const next = await api<HospitalState>(prefix + 'hospital', body)
      if (!mounted.current) return
      offline(false)
      const last = previous.current
      if (write || next.run !== last?.run || next.snapshot?.token !== last?.snapshot?.token) {
        setDraft({ training: [] })
        if (!write && last?.snapshot && !invalidate) setNotice('医院或员工状态已变化，旧草稿已清空。')
      }
      if (write) setNotice(next.message || (body.op === 'apply'
        ? '已应用，请回到游戏核对并手动保存。' : '存档已恢复。'))
      if (body.op === 'launch') setTab(current => current === 3 ? 3 : 0)
      previous.current = next
      setState(write ? { ...next, message: '' } : next)
      setStale(false)
    } catch (e) {
      if (!mounted.current) return
      retire()
      setError((e as Error).message + (write ? ' 请先刷新核对结果，勿重复提交。' : ''))
    } finally {
      sending.current = false
      if (mounted.current) {
        setPending(undefined)
        if (write) requestAnimationFrame(() => bar.current?.scrollIntoView({ block: 'start' }))
      }
      if (write) applying(false)
    }
  }

  useEffect(() => {
    mounted.current = true
    void send({ op:'read' })
    let polling = false
    async function poll() {
      if (polling || sending.current) return
      polling = true
      const at = sequence.current
      try {
        const latest = await api<Status>(prefix + 'status')
        if (!mounted.current || at !== sequence.current) return
        offline(false)
        if (latest.run !== previous.current?.run || latest.launching !== previous.current?.starting)
          await send({ op: 'read' }, true)
      } catch {
        if (!mounted.current || at !== sequence.current) return
        retire()
        previous.current = undefined
        offline(true)
      } finally {
        polling = false
      }
    }
    const timer = window.setInterval(poll, 2000)
    return () => {
      mounted.current = false
      window.clearInterval(timer)
    }
  }, [game.id])

  return <div className="tph">
    <section className="hero compact">
      {game.art.hero && <img className="art" src={game.art.hero} alt=""/>}
      <div className="heroText">
        <div>
          <h1>{game.title}</h1>
          <div className="tphVersion">Steam · macOS　Build {game.build || '—'}　适配器 v{game.trainer?.version}</div>
          {game.installed && game.trainer && <GameLanguageSwitch key={game.id} id={game.id}/>}
        </div>
        <div className="actions">
          <button className="primary" disabled={busy || !game.installed || stale || !state?.canLaunch || launching || running}
            onClick={() => void send({ op: 'launch' })}>
            {launching ? <LoaderCircle size={16} className="spin"/> : running ? <Gamepad2 size={16}/> : <Play size={16} fill="currentColor"/>}
            {!game.installed ? '未安装' : launching ? '启动中…' : running ? '游戏运行中' : '启动模组版'}
          </button>
          <button className="heart" aria-label={loved ? '取消收藏' : '添加收藏'} onClick={favorite}>
            <Heart size={19} fill={loved ? 'currentColor' : 'none'}/>
          </button>
        </div>
      </div>
    </section>
    <div className="tphHeader" ref={bar}>
      <div className="tphRow">
        <span className="status" data-on={writable}><i/>{status}</span>
        {hospital && <>
          {!!hospital.assists?.length && <button className="refresh" onClick={()=>setTab(2)}>辅助中 · {hospital.assists.length}</button>}
          <strong translate="no" title={hospital.hospital}>{hospital.hospital}</strong>
          <span>{hospital.mode} · {hospital.slot}</span>
          <span><CircleDollarSign size={14}/>资金 {hospital.balance.toLocaleString('zh-CN')}</span>
          <span><Star size={14}/>声誉 {hospital.reputation}%</span>
        </>}
        <button className="refresh tphPush" disabled={busy} onClick={() => void send({ op: 'read' })}>
          <RefreshCw size={15} className={pending === 'read' ? 'spin' : ''}/>刷新
        </button>
      </div>
      <nav aria-label="医院管理">
        {tabs.map((label,i) => (hospital || i === 0 || i === 3 || i === backupTab) &&
          <button key={label} aria-current={active === i} onClick={() => {setTab(i); bar.current?.scrollIntoView({block:'start'})}}>
            {!hospital && !i ? '连接医院' : label}
          </button>)}
      </nav>
    </div>
    {error && <div role="alert" className="alert">{error}<button disabled={busy} onClick={() => void send({op:'read'})}>刷新</button></div>}
    {!error && (notice || state?.message) && <div className="tphNote" role="status" data-success={!!notice}>
      {notice ? <Check size={16}/> : <Info size={16}/>}<span>{notice || state?.message}</span>
      {notice && <button aria-label="关闭提示" onClick={() => setNotice('')}><X size={16}/></button>}
    </div>}
    {hospital && !writable && (!hospital.blocked || hospital.blocked !== state?.message) &&
      <div className="tphNote tphWarn"><Info size={16}/>{hospital.blocked || '请在游戏中暂停时间，再刷新以编辑。'}</div>}
    {!state && !error ? <div className="empty"><LoaderCircle size={18} className="spin"/>正在读取医院…</div> :
      !hospital ? active === 3 ? <ProgressGuide/> : active === backupTab && state && !stale ? <Backups state={state} busy={busy} select={setRestore}/> : <Guide/> :
      <HospitalWorkspace key={hospital.token} snapshot={hospital} tab={active} draft={draft}
        busy={busy} writable={writable} change={next => { if (!sending.current && writable) {setDraft(next);setNotice('')} }}
        apply={() => void send({op:'apply',token:hospital.token,draft})}>
        <Backups state={state} busy={busy} select={setRestore}/>
      </HospitalWorkspace>}
    {restore && <GuildDialog title="恢复整个存档槽位？" busy={busy} close={() => setRestore(undefined)}>
      <p>将「{restore.save}」恢复到 {time(restore)}，该槽位内其他医院也会回退。请退出游戏并确认云同步完成。</p>
      <div className="tphRow tphDialogActions">
        <button className="secondary" autoFocus disabled={busy} onClick={() => setRestore(undefined)}>取消</button>
        <button className="primary" disabled={busy} onClick={() => void send({op:'restore',id:restore.id,revision:restore.revision})}>确认恢复</button>
      </div>
    </GuildDialog>}
  </div>
}
