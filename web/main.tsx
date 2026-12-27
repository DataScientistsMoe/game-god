import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  CircleHelp,
  ChevronRight,
  Gamepad2,
  Heart,
  LibraryBig,
  PanelLeft,
  RefreshCw,
  Search,
  Settings2,
  X,
} from 'lucide-react'
import type { Game } from '../shared/model'
import { api } from './api'
import { Trainer } from './trainer'
import { GladiatorTrainer } from './gladiator'
import logo from './logo.svg'
import './style.css'
import './editing.css'
import './catalog.css'

function Logo() {
  return (
    <div className="logo">
      <img width="34" height="36" src={logo} alt="" />
      GameGod
    </div>
  )
}

function App() {
  const [games, setGames] = useState<Game[]>([])
  const [applying, setApplying] = useState(false)
  const [current, setCurrent] = useState('')
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [favorites, setFavorites] = useState<string[]>(() => JSON.parse(localStorage.favorites || '[]'))
  const [filter, setFilter] = useState<'all' | 'favorites'>('all')
  const [supportedOnly, setSupportedOnly] = useState(localStorage.supportedOnly === 'true')
  const [collapsed, setCollapsed] = useState(false)
  const [mobile, setMobile] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [help, setHelp] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const main = useRef<HTMLElement>(null)
  const selected = games.find((game) => game.id === current)
  const ActiveTrainer = selected?.id === '1043260' ? GladiatorTrainer : Trainer
  const shown = games.filter((game) => {
    if (filter === 'favorites' && !favorites.includes(game.id)) return false
    if (supportedOnly && !game.trainer) return false
    return [game.title, game.name, game.id].join(' ').toLowerCase().includes(search.trim().toLowerCase())
  })

  async function scan() {
    setSyncing(true)
    try {
      const data = await api<Game[]>('library')
      setGames(data)
      setCurrent((id) => data.find((item) => item.id === id)?.id || data[0]?.id || '')
      setError('')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSyncing(false)
    }
  }

  useEffect(() => {
    scan()
    function shortcut(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCollapsed(false)
        setMobile(true)
        requestAnimationFrame(() => input.current?.focus())
      }
      if (e.key === 'Escape') setMobile(false)
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])

  function favorite() {
    const next = favorites.includes(current)
      ? favorites.filter((id) => id !== current)
      : [...favorites, current]
    setFavorites(next)
    localStorage.favorites = JSON.stringify(next)
  }
  function showDialog(isHelp: boolean) {
    setHelp(isHelp)
    dialog.current?.showModal()
  }
  function toggle() {
    if (matchMedia('(max-width: 850px)').matches) setMobile(!mobile)
    else setCollapsed(!collapsed)
  }

  return (
    <div className={'shell' + (collapsed ? ' small' : '') + (mobile ? ' mobile' : '')}>
      <button className="shade" onClick={() => setMobile(false)} aria-label="关闭侧栏" />
      <aside>
        <Logo />
        <label className="search">
          <Search size={17} />
          <input
            ref={input}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索游戏"
            aria-label="搜索游戏"
          />
          {search ? (
            <button onClick={() => setSearch('')} aria-label="清空搜索">
              <X size={15} />
            </button>
          ) : (
            <kbd>⌘ K</kbd>
          )}
        </label>
        <div className="sideNav">
          <button className={filter !== 'favorites' ? 'active' : ''} onClick={() => setFilter('all')}>
            <LibraryBig />
            游戏库
          </button>
          <button className={filter === 'favorites' ? 'active' : ''} onClick={() => setFilter('favorites')}>
            <Heart />
            我的收藏
          </button>
        </div>
        <div className="listHead">
          {filter === 'favorites' ? '已收藏' : supportedOnly ? '已适配' : '我的游戏'}{' '}
          <span>{shown.length}</span>
          <button title="重新扫描 Steam 游戏" onClick={scan} disabled={syncing}>
            <RefreshCw className={syncing ? 'spin' : ''} size={15} />
          </button>
        </div>
        <div className="games">
          {shown.map((game) => (
            <button
              key={game.id}
              disabled={applying && current !== game.id}
              title={game.title}
              className={game.id === current ? 'chosen' : ''}
              onClick={() => {
                setCurrent(game.id)
                setMobile(false)
                main.current?.scrollTo(0, 0)
              }}
            >
              {game.art.icon ? <img src={game.art.icon} alt="" /> : <Gamepad2 />}
              <span>{game.title}</span>
              {favorites.includes(game.id) && <Heart size={13} fill="currentColor" />}
            </button>
          ))}
          {!shown.length && <p>{search ? '没有匹配的游戏' : '暂无游戏'}</p>}
        </div>
        <button className="settings" onClick={() => showDialog(false)}>
          <Settings2 size={19} />
          偏好设置
        </button>
      </aside>
      <main ref={main}>
        <header>
          <button onClick={toggle} title="展开或收起游戏库">
            <PanelLeft size={19} />
          </button>
          <span className="divider" />
          <button
            onClick={() => {
              setCollapsed(false)
              setMobile(true)
              setFilter('all')
              setSearch('')
            }}
          >
            游戏库
          </button>
          <ChevronRight size={14} />
          <strong>{selected?.title}</strong>
          <span className="status" data-on={!error}>
            <i />
            {error ? '服务离线' : '本地服务在线'}
          </span>
          <button title="使用指南" onClick={() => showDialog(true)}>
            <CircleHelp size={19} />
          </button>
        </header>
        <div className="content">
          {error && (
            <div className="alert">
              {error}
              <button onClick={scan}>重试</button>
            </div>
          )}
          {selected && (
            <ActiveTrainer
              key={current}
              game={selected}
              applying={setApplying}
              favorite={favorite}
              loved={favorites.includes(current)}
              offline={(disconnected) => setError(disconnected ? '本地服务已断开，请重新启动 GameGod。' : '')}
            />
          )}
        </div>
      </main>
      <dialog ref={dialog}>
        <div className="section">
          <h2>{help ? '使用指南' : '偏好设置'}</h2>
          <button title="关闭" onClick={() => dialog.current?.close()}>
            <X />
          </button>
        </div>
        {help && selected?.id === '1043260' ? (
          <>
            <h3>离线编辑公会</h3>
            <p>从游戏内保存并退出，等待 Steam 同步结束。选择存档后预览修改，确认应用后再启动游戏并载入同一个槽位。</p>
            <h3>旧版与备份</h3>
            <p>旧版进度只供浏览和预览，可导入当前版本的空档。每次写入前会备份目标档和任务进度。恢复会覆盖该档，请先核对日期。</p>
            <h3>阵容与布阵</h3>
            <p>编队调整名册顺序和记忆位置。进入战斗时仍需按当前赛制确认出场人选及站位。</p>
          </>
        ) : help ? (
          <>
            <h3>连接游戏</h3>
            <p>登录 Steam，先退出普通版游戏和旧版面板。在游戏页点击「启动游戏」，进入存档后刷新所需分类。</p>
            <h3>应用修改</h3>
            <p>
              核对当前存档后，直接编辑多项，再点底部「一键应用」。修改按分类应用，角色与天赋只应用当前佣兵。点待应用项数可预览和撤销。
              在「完美佣兵」中选择 3、4、5 人方案，预览后补位或强化。超出出战上限的成员留在名册待命。
            </p>
            <h3>连接超时</h3>
            <p>检查游戏窗口和 Steam 云同步状态。模组版若卡在初始化，请退出游戏后重新启动。</p>
            <p>
              Steam AppID {selected?.id} · Build {selected?.build || '未安装'}{' '}
              {selected?.trainer && ' · 修改器 v' + selected.trainer.version}
            </p>
          </>
        ) : (
          <>
            <h3>游戏库筛选</h3>
            <label className="check">
              <input
                type="checkbox"
                checked={supportedOnly}
                onChange={(e) => {
                  setSupportedOnly(e.target.checked)
                  localStorage.supportedOnly = String(e.target.checked)
                }}
              />
              仅显示已适配修改器的游戏
            </label>
            <p>
              已识别 {games.filter((g) => g.installed).length} 款本地 Steam 游戏，其中{' '}
              {games.filter((g) => g.trainer && g.installed).length} 款已适配。
            </p>
            <button className="secondary" onClick={scan} disabled={syncing}>
              <RefreshCw size={16} />
              重新扫描
            </button>
          </>
        )}
      </dialog>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
