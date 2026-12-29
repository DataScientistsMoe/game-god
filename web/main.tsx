import { Fragment, useMemo, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  CircleHelp,
  ChevronRight,
  Gamepad2,
  Heart,
  LibraryBig, Download, History as HistoryIcon,
  PanelLeft,
  RefreshCw,
  Search,
  Settings2, Trophy,
  X,
} from 'lucide-react'
import type { Game } from '../shared/model'
import { api } from './api'
import { WorkshopTrainer } from './workshop'
import { workshops } from '../shared/workshop'
import { Trainer } from './trainer'
import { HospitalTrainer } from './hospital'
import { FarmTrainer } from './farm'
import { GladiatorTrainer } from './gladiator'
import { LanguageContext } from './i18n/render'
import { libraryRows, loadList, type Order, type Shelf, type History } from './library'
import { initialLanguage } from './i18n'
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
  const [language, setLanguage] = useState(initialLanguage)
  useEffect(() => {
    localStorage.setItem('gamegod.language',language)
    document.documentElement.lang=language==='zh'?'zh-CN':'en'
    document.title=language==='zh'?'GameGod · 游戏库':'GameGod · Library'
  },[language])
  const [games, setGames] = useState<Game[]>([])
  const [applying, setApplying] = useState(false)
  const [current, setCurrent] = useState('')
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [favorites, setFavorites] = useState<string[]>(() => loadList<string[]>('favorites',[],Array.isArray))
  const [filter, setFilter] = useState<Shelf>('all')
  const [supportedOnly, setSupportedOnly] = useState(localStorage.supportedOnly === 'true')
  const [collapsed, setCollapsed] = useState(false)
  const [mobile, setMobile] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [help, setHelp] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const main = useRef<HTMLElement>(null)
  const selected = games.find((game) => game.id === current)
  const ActiveTrainer = selected && Object.hasOwn(workshops,selected.id) ? WorkshopTrainer : selected?.id === '1043260' ? GladiatorTrainer : selected?.id === '413150' ? FarmTrainer : selected?.id === '535930' ? HospitalTrainer : Trainer
  const zh = language==='zh'
  const list = useRef<HTMLDivElement>(null)
  const [history,setHistory] = useState<History>(()=>loadList<History>('gamegod.played',{},v=>typeof v==='object'&&!Array.isArray(v)))
  const [installedOnly,setInstalledOnly] = useState(localStorage.installedOnly==='true')
  const [order,setOrder] = useState<Order>(()=>localStorage.order==='name'?'name':localStorage.order==='popular'?'popular':'smart')
  const options = {shelf:filter,order,history,language,search,supportedOnly,installedOnly,favorites}
  const shown = useMemo(()=>libraryRows(games,options),[games,filter,order,history,language,search,supportedOnly,installedOnly,favorites])
  const counts:Record<string,number> = {}
  for (const {section} of shown) counts[section]=(counts[section]||0)+1
  const headings = zh ? {recent:'最近玩过',favorites:'我的收藏',popular:'热门游戏',other:'其他游戏',name:'游戏名称',results:'搜索结果'}
    : {recent:'Recently played',favorites:'Favorites',popular:'Popular',other:'Other games',name:'Title',results:'Results'}
  useEffect(()=>{
    localStorage.order=order
    localStorage.installedOnly=String(installedOnly)
    localStorage.supportedOnly=String(supportedOnly)
    list.current?.scrollTo(0,0)
  },[order,filter,search,installedOnly,supportedOnly])
  useEffect(()=>{
    function playing(e:Event){
      const id=(e as CustomEvent<string>).detail
      setHistory(previous=>({...previous,[id]:Date.now()}))
    }
    window.addEventListener('gamegod:playing',playing)
    return ()=>window.removeEventListener('gamegod:playing',playing)
  },[])
  useEffect(()=>{localStorage.setItem('gamegod.played',JSON.stringify(history))},[history])
  function pick(id:string) {
    if (applying && id!==current) return
    setCurrent(id)
    setMobile(false)
    main.current?.scrollTo(0,0)
  }
  async function scan() {
    setSyncing(true)
    try {
      const data = await api<Game[]>('library')
      setGames(data)
      setCurrent((id) => data.find((item) => item.id === id)?.id || libraryRows(data,options)[0]?.game.id || data[0]?.id || '')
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
        setFilter('all')
        requestAnimationFrame(() => {input.current?.focus();input.current?.select()})
      }
      if (e.key === 'Escape' && document.activeElement!==input.current) setMobile(false)
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])

  function favorite(target:string) {
    const next = favorites.includes(target)
      ? favorites.filter((id) => id !== target)
      : [...favorites, target]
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
    <LanguageContext.Provider value={language}>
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
            placeholder={zh?'名称、拼音或 ID':'Title or App ID'}
            onKeyDown={e=>{
              if(e.nativeEvent.isComposing)return
              if(e.key==='Enter' && shown[0]) pick(shown[0].game.id)
              if(e.key==='Escape'){e.stopPropagation(); if(search)setSearch('');else {input.current?.blur();setMobile(false)}}
            }}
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
          {([['all',LibraryBig,zh?'全部':'All'],['recent',HistoryIcon,zh?'最近':'Recent'],['favorites',Heart,zh?'收藏':'Saved']] as const)
            .map(([key,Icon,label])=><button key={key} aria-pressed={filter===key}
              className={filter===key?'active':''} onClick={()=>setFilter(key)}>
              <Icon size={15}/>{label}
            </button>)}
        </div>
        <div className="libraryTools">
          <button aria-pressed={installedOnly} onClick={()=>setInstalledOnly(!installedOnly)}>{zh?'已安装':'Installed'}</button>
          <button aria-pressed={supportedOnly} onClick={()=>setSupportedOnly(!supportedOnly)}>{zh?'已适配':'Supported'}</button>
          {filter!=='recent' && <select aria-label={zh?'游戏排序':'Sort games'} value={order}
            onChange={e=>setOrder(e.target.value as Order)}>
            <option value="smart">{zh?'智能':'Smart'}</option>
            <option value="popular">{zh?'热度':'Popular'}</option>
            <option value="name">{zh?'名称':'A–Z'}</option>
          </select>}
        </div>
        <div className="games" ref={list}>
          {shown.map(({game,name,section,favorite:loved,played},i) => (
            <Fragment key={game.id}>
              {shown[i-1]?.section!==section && <div className="listHead">
                {headings[section]}
                <span>{counts[section]}</span>
              </div>}
              <div className={'libraryRow'+(game.id===current?' chosen':'')}>
                <button className="pickGame" disabled={applying && current!==game.id}
                  aria-current={game.id===current} title={name+(played?' · '+new Date(played).toLocaleDateString(language):'')}
                  onClick={()=>pick(game.id)}>
                  {game.art.icon ? <img src={game.art.icon} alt="" loading="lazy"/> : <Gamepad2 size={23}/>}
                  <span>{name}</span>
                  {!game.installed && <Download size={14} aria-label={zh?'未安装':'Not installed'}/>}
                </button>
                <button className="saveGame" aria-pressed={loved} title={loved?(zh?'取消收藏':'Unfavorite'):(zh?'收藏':'Favorite')}
                  aria-label={(loved?(zh?'取消收藏':'Unfavorite'):(zh?'收藏':'Favorite'))+' '+name}
                  onClick={()=>favorite(game.id)}><Heart size={15} fill={loved?'currentColor':'none'}/></button>
              </div>
            </Fragment>
          ))}
          {!shown.length && !syncing && <div className="libraryEmpty">
            <p>{search || installedOnly || supportedOnly ? (zh?'没有匹配的游戏':'No matches') :
              filter==='favorites' ? (zh?'点游戏旁的爱心加入收藏':'Use the heart to save a game') :
              filter==='recent' ? (zh?'近 30 天没有游玩记录':'No games played in 30 days') : (zh?'暂无游戏':'No games')}</p>
            <button onClick={()=>{setFilter('all');setSearch('');setInstalledOnly(false);setSupportedOnly(false)}}>
              {zh?'查看全部游戏':'Show all games'}
            </button>
          </div>}
        </div>
        <div className="libraryFooter">
          <button className="settings" onClick={() => showDialog(false)}>
            <Settings2 size={17} />偏好设置
          </button>
          <button title="重新扫描 Steam 游戏" onClick={scan} disabled={syncing}>
            <RefreshCw className={syncing ? 'spin' : ''} size={16} />
          </button>
        </div>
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
          <button className="languageSwitch" translate="no" aria-label={language==='zh'?'Switch to English':'切换到中文'}
            onClick={()=>setLanguage(language==='zh'?'en':'zh')}>
            <span data-active={language==='zh'}>中文</span><span data-active={language==='en'}>EN</span>
          </button>
          {selected?.trainer && <a className="achievementLink" href={'https://steamcommunity.com/achievements/'+selected.id}
            aria-label={zh?'在 Steam 查看成就':'View achievements on Steam'} title={zh?'在 Steam 查看成就':'View achievements on Steam'}>
            <Trophy size={17}/>
          </a>}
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
              favorite={()=>favorite(current)}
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
        {help && selected?.id === '535930' ? (
          <>
            <h3>连接医院</h3>
            <p>退出普通版，保持 Steam 运行。启动模组版后进入医院，先保存，再用游戏速度栏暂停，关闭菜单并刷新。</p>
            <h3>医院管理</h3>
            <p>在暂停时选择诊疗、机器和人员辅助并应用。恢复运行后生效。Kudosh 要单独提交，会增加整个生涯的余额和累计记录。</p>
            <h3>按岗位补缺</h3>
            <p>先看科室建议或筛选员工。每人每批新增一门资格，保留原有技能。核对名单和资金后一起应用，再回游戏保存。</p>
            <h3>进度解锁</h3>
            <p>房间和机器升级许可影响当前生涯的所有医院。员工升星只影响本院，增加培训槽并重置当级经验。</p>
            <h3>恢复整个槽位</h3>
            <p>备份取自应用前的磁盘存档。退出游戏并等待云同步完成后，可恢复同一槽位的所有医院。</p>
          </>
        ) : help && selected?.id === '413150' ? (
          <>
            <h3>连接单人农场</h3>
            <p>退出普通版，点「启动模组版」，在游戏中载入单人农场并关闭菜单。先核对农场、玩家和日期。</p>
            <h3>农夫与工具、地图与社交</h3>
            <p>前者设置自动钓鱼、动物照料和机器加速。后者可调整明日天气和村民好感。瞬移请下马后单独提交。</p>
            <h3>按缺口准备背包</h3>
            <p>选择出行包或物品，按品质补至目标数量。只统计随身背包。确认后在游戏里睡觉保存。</p>
            <h3>进度解锁</h3>
            <p>技能可以单项提升或一次升满。住宅和工具仍需睡一晚，升级职业在游戏内选择。</p>
            <h3>备份与恢复</h3>
            <p>应用前自动备份最近一次磁盘存档。恢复整份农场前请退出游戏并等待云同步完成。</p>
          </>
        ) : help && selected?.id === '1043260' ? (
          <>
            <h3>战斗与消费辅助</h3>
            <p>登录 Steam，点「启动模组版」。连接后直接点开关，退出游戏后重置。切换窗口前请在游戏内暂停。</p>
            <h3>离线编辑公会</h3>
            <p>从游戏内保存并退出，等待 Steam 同步结束。选择存档后预览修改，确认应用后再启动游戏并载入同一个槽位。</p>
            <h3>旧版与备份</h3>
            <p>旧版进度只供浏览和预览，可导入当前版本的空档。每次写入前会备份目标档和任务进度。恢复会覆盖该档，请先核对日期。</p>
            <h3>进度解锁</h3>
            <p>公会设施和职业建筑可以分组升满。开放招募和特质候选是两个独立的战役选项。</p>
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
            <h3>进度解锁</h3>
            <p>进入城镇后可分别选择征程、圣碑、崇拜者和建筑。满级只强化等级，全部改建包括功能和加成。确认前请检查必要前置，应用会备份并保存。</p>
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
            <p>{zh?'智能排序优先显示近 30 天最近玩的 3 款，再列出收藏，其余按 Steam 热度排列。记录来自本机 Steam 和已连接的游戏。按 ⌘ K 搜索，回车打开首项。':'Smart shows up to three games played in the past 30 days, then favorites, then Steam popularity. Activity comes from local Steam records and connected games. Press ⌘ K to search and Enter to open the first result.'}</p>
            <label className="check">
              <input
                type="checkbox"
                checked={supportedOnly}
                onChange={(e) => {
                  setSupportedOnly(e.target.checked)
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
    </LanguageContext.Provider>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
