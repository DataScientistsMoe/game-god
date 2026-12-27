import { Assists } from './assists'
import { toggleAssist } from '../shared/assists'
import { useMemo, useState, type ReactNode } from 'react'
import {
  ArrowRight, Backpack, Check, CheckCircle2, ChevronDown, Coins, Fish, HeartPulse, ListChecks, LoaderCircle,
  PackageOpen, Pickaxe, Plus, RotateCcw, Sprout, X, Zap,
} from 'lucide-react'
import type { FarmDraft, FarmSnapshot, Order, Product, Season } from '../shared/farm'
import { FarmActions } from './farmActions'
import { FarmProgress } from './farmProgress'
import { farmOptions, hints, kits, rodUpgrade, preview, progressValue, qualityLabel, seasonLabel, skillLabel } from '../shared/farmRules'
import { GuildDialog, GuildSearch, matches } from './ggmControls'

type Editor = {
  farm: FarmSnapshot
  draft: FarmDraft
  change: (next: FarmDraft) => void
}
type Props = Editor & { tab: number; busy: boolean; apply: () => void; children: ReactNode }
type Plan = ReturnType<typeof preview>
type Kit = ReturnType<typeof kits>[number]
const grades = [0, 1, 2, 4]
const seasons: Season[] = ['spring', 'summer', 'fall', 'winter']
const icons = [Sprout, Pickaxe, Fish]
const format = (n: number) => Number.isFinite(n) ? n.toLocaleString('zh-CN') : '—'
const key = (o: Order) => o.id + ':' + o.quality
const numberOf = (d: FarmDraft) => d.orders.length + (d.progress?.length ?? 0) + Number(d.money !== undefined) + Number(!!d.energy) + Number(!!d.heal)
const valid = (n: number) => Number.isInteger(n) && n > 0 && n <= 9999

function ProductRow({ farm, product, order, selected, update, toggle, kit, setQuality }: {
  farm: FarmSnapshot
  product: Product
  order: Order
  selected: boolean
  update: (order: Order) => void
  toggle: () => void
  kit?: Kit['items'][number]
  setQuality?: (q: number) => void
}) {
  const { name, description, seasons, category, source } = product
  const line = preview(farm, { orders: [order] }).lines[0]
  const good = valid(order.count) && line && !line.error
  const title = name + (product.quality ? ' · ' + qualityLabel(order.quality) : '')
  const met = good && !line.delta
  return (
    <div className="farmProduct" data-selected={selected}>
      <div className="farmProductText">
        <div className="farmRow">
          <b>{name}</b>
          <span className="farmTag">{category}</span>
          {!!seasons.length && <small>{seasons.map(seasonLabel).join(' / ')}</small>}
        </div>
        <details>
          <summary>{kit ? kit.note : source || '物品详情'} <ChevronDown size={12}/></summary>
          {description && <p>{description}</p>}
          {kit && <p>{source}　{kit.alternative}</p>}
          <small>{product.id} · 每格最多 {format(product.maxStack)}</small>
        </details>
      </div>
      <div className="farmQuantity">
        {product.quality && setQuality && <select aria-label={name + '品质'} value={order.quality}
          onChange={e => setQuality(Number(e.target.value))}>
          {grades.map(q => <option key={q} value={q}>{qualityLabel(q)}</option>)}
        </select>}
        <select aria-label={name + '数量模式'} value={order.mode} onChange={e => update({ ...order, mode: e.target.value as Order['mode'] })}>
          <option value="target">补至</option><option value="add">增加</option>
        </select>
        <input type="number" required min={1} max={9999} aria-label={name + '数量'}
          value={Number.isFinite(order.count) ? order.count : ''}
          onChange={e => update({ ...order, count: e.target.valueAsNumber })}
          onKeyDown={e => { if (e.key === 'Enter' && !selected && good && !met) toggle() }}/>
        <button className="secondary" aria-label={(selected ? '移除' : '加入') + title} aria-pressed={selected}
          disabled={!selected && (!good || met)} onClick={toggle}>
          {selected || met ? <Check size={14}/> : <Plus size={14}/>}{selected ? '已选' : met ? '已足' : '加入'}
        </button>
        <small className={good ? '' : 'farmWarn'}>
          {good ? <>已有 {line.owned}　<em>+{line.delta}</em>　合并 {line.merge} · 新占 {line.slots} 格</> :
            valid(order.count) ? line?.error || '请检查物品' : '请输入 1 至 9999 的整数'}
        </small>
      </div>
    </div>
  )
}

function Supplies({ farm, draft, change, catalog }: Editor & { catalog: boolean }) {
  const [kitIndex, selectKit] = useState(0)
  const [filter, setFilter] = useState({ category: '', season: '', source: '', quality: '', owned: '', search: '', sort: '' })
  const [shown, setShown] = useState(30)
  const [count, setCount] = useState(1)
  const [mode, setMode] = useState<Order['mode']>('target')
  const [rod, setRod] = useState('')
  const [custom, setCustom] = useState<Record<string, Order>>({})
  const [quality, setQuality] = useState<Record<string, number>>({})
  const products = useMemo(() => new Map(farm.catalog.map(p => [p.id, p])), [farm.catalog])
  const selected = new Map(draft.orders.map(o => [key(o), o]))
  const packs = useMemo(() => kits(farm, rod), [farm, rod])
  const pack = packs[kitIndex]
  const upgrade = pack.id === 'fish' && !rod ? rodUpgrade(farm,draft) : undefined
  const original = useMemo(() => new Map(farm.slots.map(s => [s.id, s])), [farm.slots])
  const inBag = (id: string, grade: number) => farm.slots.reduce((n, s) => n + (s.id === id && s.quality === grade ? s.count : 0), 0)
  const scope = catalog ? 'catalog' : pack.id
  function settings(base: Order) {
    const entry = key(base)
    const order = selected.get(entry) ?? custom[scope + ':' + entry] ?? base
    return {
      order,
      selected: selected.has(entry),
      update(next: Order) {
        setCustom(prev => ({ ...prev, [scope + ':' + entry]: next }))
        if (selected.has(entry)) change({ ...draft, orders: draft.orders.map(o => key(o) === entry ? next : o) })
      },
      toggle() {
        change({ ...draft, orders: selected.has(entry)
          ? draft.orders.filter(o => key(o) !== entry)
          : [...draft.orders, order] })
      },
    }
  }
  function choose(next: Partial<typeof filter>) {
    setFilter(prev => ({ ...prev, ...next }))
    if (next.quality !== undefined) setQuality({})
    setShown(30)
  }
  const categoryCounts = new Map<string, number>()
  const sources = new Set<string>()
  for (const p of farm.catalog) {
    categoryCounts.set(p.category, (categoryCounts.get(p.category) ?? 0) + 1)
    if (p.source && (!filter.category || filter.category === p.category)) sources.add(p.source)
  }
  const pending = new Set(draft.orders.map(o => o.id))
  function base(p: Product): Order {
    const grade = p.quality ? quality[p.id] ?? Number(filter.quality || 0) : 0
    return { id: p.id, count, mode, quality: grade }
  }
  const results = !catalog ? [] : farm.catalog.filter(p => {
    if (filter.category && p.category !== filter.category) return false
    if (filter.source && p.source !== filter.source) return false
    if (filter.season && !p.seasons.includes(filter.season as Season)) return false
    if (filter.quality && !p.quality) return false
    if (filter.owned === 'bag' && !original.has(p.id)) return false
    if (filter.owned === 'selected' && !pending.has(p.id)) return false
    if (filter.owned === 'missing') {
      const order = settings(base(p)).order
      if (inBag(p.id, order.quality) >= order.count) return false
    }
    return !filter.search || matches(filter.search, p.name, p.category, p.id, p.source, p.description)
  })
  if (filter.sort === 'name') results.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
  if (filter.sort === 'count') results.sort((a, b) => inBag(b.id, base(b).quality) - inBag(a.id, base(a).quality))
  if (catalog) return (
    <section className="farmPanel">
      <div className="farmPills">
        {[['', farm.catalog.length] as const, ...categoryCounts].map(([name, n]) =>
          <button key={name} aria-pressed={filter.category === name} onClick={() => choose({ category: name, source: '' })}>
            {name || '全部'} <span>{n}</span>
          </button>)}
      </div>
      <div className="farmFilters">
        <GuildSearch hint="名称、用途或物品 ID" value={filter.search} update={search => choose({ search })}/>
        <select aria-label="物品季节" value={filter.season} onChange={e => choose({ season: e.target.value })}>
          <option value="">全部季节</option>
          {seasons.map(s => <option key={s} value={s}>{seasonLabel(s)}{farm.season === s ? ' · 当季' : ''}</option>)}
        </select>
        <select aria-label="物品品质" value={filter.quality} onChange={e => choose({ quality: e.target.value })}>
          <option value="">全部品质</option>
          {grades.map(q => <option key={q} value={q}>{qualityLabel(q)}</option>)}
        </select>
        <select aria-label="物品来源" value={filter.source} onChange={e => choose({ source: e.target.value })}>
          <option value="">全部来源</option>
          {[...sources].sort().map(s => <option key={s}>{s}</option>)}
        </select>
        <select aria-label="背包与缺口" value={filter.owned} onChange={e => choose({ owned: e.target.value })}>
          <option value="">全部物品</option><option value="bag">背包已有</option>
          <option value="missing">未达目标量</option><option value="selected">已选物品</option>
        </select>
        <select aria-label="物品排序" value={filter.sort} onChange={e => choose({ sort: e.target.value })}>
          <option value="">默认排序</option><option value="name">名称排序</option><option value="count">已有量从高到低</option>
        </select>
        <button className="refresh" onClick={() => choose({ category: '', season: '', quality: '', source: '', owned: '', search: '', sort: '' })}>
          <RotateCcw size={14}/>重置
        </button>
      </div>
      <div className="farmRow farmBulk">
        <b>找到 {results.length} 种</b><small>已选 {draft.orders.length} 项</small>
        <div className="farmRow">
          <small>新选择默认</small>
          <select aria-label="默认数量模式" value={mode} onChange={e => setMode(e.target.value as Order['mode'])}>
            <option value="add">增加</option><option value="target">补至</option>
          </select>
          <input type="number" required aria-label="默认数量" min={1} max={9999} value={Number.isFinite(count) ? count : ''}
            onChange={e => setCount(e.target.valueAsNumber)}/>
          {[1, 10, 30, 99].map(n => <button key={n} aria-pressed={count === n} onClick={() => setCount(n)}>{n}</button>)}
        </div>
      </div>
      <small className="farmQuantityHint">「补至」只加不足的数量，按同品质统计。「增加」会在已有数量上再加。单独编辑过的项目保留原设置。</small>
      {results.slice(0, shown).map(p =>
        <ProductRow key={p.id} farm={farm} product={p} {...settings(base(p))}
          setQuality={q => setQuality(prev => ({ ...prev, [p.id]: q }))}/>)}
      {!results.length && <div className="empty"><PackageOpen/>没有匹配的物品，请调整搜索或筛选条件。</div>}
      {shown < results.length && <button className="secondary more" onClick={() => setShown(shown + 30)}>再显示 {Math.min(30, results.length - shown)} 种</button>}
    </section>
  )

  const rows = pack.items.map(item => ({ item, product: products.get(item.order.id), options: settings(item.order) }))
  const missing = rows.filter(({ product, options: { order, selected } }) => product && !selected &&
    valid(order.count) && (order.mode === 'add' || inBag(order.id, order.quality) < order.count))
  const next = { ...draft, orders: [...draft.orders, ...missing.map(row => row.options.order)] }
  const combined = preview(farm, next)
  return (
    <>
      <div className="farmKits">
        {packs.map((kit, i) => {
          const Icon = icons[i]
          const done = kit.items.filter(({ order }) => inBag(order.id, order.quality) >= order.count).length
          return (
            <button key={kit.id} aria-pressed={kitIndex === i} onClick={() => selectKit(i)}>
              <span className="farmRow"><Icon size={20}/><b>{kit.title}</b></span>
              <small>{kit.stage}</small>
              <span className="farmRow">{done === kit.items.length ? <CheckCircle2 size={14}/> : <Backpack size={14}/>}
                已备齐 {done}/{kit.items.length} 种</span>
            </button>
          )
        })}
      </div>
      <section className="farmPanel">
        <div className="farmPackTitle farmRow">
          <div>
            <h2>{pack.title}</h2>
            <p>{pack.reason}</p>
          </div>
          <button className="primary" disabled={!missing.length} onClick={() => change(next)}>
            <ListChecks size={17}/>{missing.length ? '补齐 ' + missing.length + ' 项' : '无需再添加'}
          </button>
        </div>
        {pack.id === 'fish' && <div className="farmRow farmRods">
          <label>鱼竿搭配
            <select aria-label="鱼竿搭配" value={rod} onChange={e => setRod(e.target.value)}>
              <option value="">按随身鱼竿</option>
              {farm.catalog.filter(p => p.source === '鱼竿').map(p =>
                <option key={p.id} value={p.id}>{p.name}{original.has(p.id) ? ' · 已有' : ''}</option>)}
            </select>
          </label>
          <small>换竿会调整推荐的鱼饵与浮标，已选物品仍保留。</small>
        </div>}
        {upgrade && <div className="farmRow farmRods">
          <div><b>技能进阶 · {upgrade.rod.name}</b>
            <p>{upgrade.error || '按当前钓鱼等级准备新竿和出行补给，保留原竿与已选物品。'}</p></div>
          <button type="button" className="secondary" disabled={!!upgrade.error}
            onClick={()=>{setRod(upgrade.rod.id);change(upgrade.next)}}>一键优化搭配</button>
        </div>}
        <div className="farmTip">
          <p>{pack.tradeoff}</p>
          {pack.advice.map((a, i) => <p key={i}>{a}</p>)}
        </div>
        <div className="farmRow farmPackStats">
          <small>只统计随身背包 · 不动箱子，不替换工具</small>
          <small className={combined.error ? 'farmWarn' : ''}>
            {combined.error || '含已选共需 ' + combined.slots + ' 格 · 可用 ' + combined.free + ' 格'}
          </small>
        </div>
        {rows.map(({ item, product, options }) => product ?
          <ProductRow key={product.id} farm={farm} product={product} kit={item} {...options}/> :
          <p key={item.order.id} className="farmWarn">缺少 {item.order.id} · {item.alternative}</p>)}
      </section>
    </>
  )
}
function Farmer({ farm, draft, change }: Editor) {
  const tips = hints(farm)
  const money = draft.money ?? farm.money
  const resources = [
    { field: 'heal', title: '生命', icon: HeartPulse, now: farm.health, max: farm.maxHealth },
    { field: 'energy', title: '体力', icon: Zap, now: farm.stamina, max: farm.maxStamina },
  ] as const
  function setMoney(n: number) {
    change({ ...draft, money: n === farm.money ? undefined : n })
  }
  return (
    <>
      <section className="farmPanel">
        <div className="farmRow"><h2>{farm.player}</h2><small>只修改当前农夫</small></div>
        <div className="farmStats">
          <div>
            <div className="farmRow">
              <Coins size={16}/>金币 <small>{format(farm.money)} G</small>
              {draft.money !== undefined && <button aria-label="撤销金币" onClick={() => setMoney(farm.money)}><RotateCcw size={14}/></button>}
            </div>
            <input aria-label="设为金币" type="number" min={0} max={99999999} required
              value={Number.isFinite(money) ? money : ''} onChange={e => setMoney(e.target.valueAsNumber)}/>
            <div className="farmPills">{[1000, 10000, 100000].map(n =>
              <button key={n} disabled={!Number.isInteger(money) || money < 0 || money >= 99999999}
                onClick={() => setMoney(Math.min(money + n, 99999999))}>+{format(n)}</button>)}</div>
          </div>
          {resources.map(({ field, title, now, max, icon: Icon }) => (
            <div key={field}>
              <div className="farmRow"><Icon size={16}/>{title}</div>
              <p><b>{Math.floor(now)}</b> / {max}</p>
              <button className="secondary" aria-pressed={!!draft[field]} disabled={now >= max}
                onClick={() => change({ ...draft, [field]: !draft[field] })}>
                {draft[field] && <Check size={15}/>}{now >= max ? '已满' : draft[field] ? '已选恢复' : '恢复全部' + title}
              </button>
            </div>
          ))}
        </div>
      </section>
      <section className="farmPanel">
        {farm.workshopTools && farm.assists && <div className="farmPills">
          {Object.entries({'农场日常':['water','animals','machines','can'],'矿洞远征':['health','stamina','speed'],'悠闲垂钓':['bite','fishing','stamina']}).map(([name,ids])=>
            <button key={name} onClick={()=>change({...draft,assists:Array.from(new Set([...(draft.assists??farm.assists??[]),...ids]))})}>{name}</button>)}
        </div>}
        <Assists options={farmOptions(farm)} current={farm.assists} target={draft.assists}
          note="仅当前单人农场生效，回到标题后关闭。"
          change={assists=>change({...draft,assists})}/>
      </section>
      <section className="farmPanel">
        <div className="farmRow"><h2>技能与工具规划</h2><small>在「进度解锁」中提升技能</small></div>
        {farm.skills.map(({ name, level }) => {
          const skill = skillLabel(name)
          const tip = tips.find(t => t.startsWith(skill + ' · '))
          return <div key={name} className="farmSkill">
            <b>{skill}</b><span className="farmTag">{level} 级</span>
            <p>{tip?.slice(skill.length + 3)}</p>
          </div>
        })}
      </section>
      <section className="farmPanel">
        <div className="farmRow"><Backpack size={17}/><h2>随身背包</h2><small>剩余 {farm.capacity - farm.slots.length} 格 · 不含箱子</small></div>
        <div className="farmSlots">
          {farm.slots.map(s => <div key={s.index}>
            <span>{s.name}</span>
            <small>{s.quality > 0 ? qualityLabel(s.quality) + ' · ' : ''}×{s.count}</small>
          </div>)}
          {!farm.slots.length && <p>背包内没有物品。</p>}
        </div>
      </section>
    </>
  )
}

function Rows({ farm, draft, change, plan, frozen }: Editor & { plan: Plan; frozen: boolean }) {
  const rows = plan.lines.map(({ product, order, delta, owned, slots, merge, error }) => ({
    id: key(order),
    label: (product?.name || order.id) + (product?.quality ? ' · ' + qualityLabel(order.quality) : ''),
    before: format(owned),
    after: format(owned + delta),
    detail: delta ? '+' + delta + ' · 合并 ' + merge + ' · 新占 ' + slots + ' 格' : '已有足量',
    error,
    remove: () => change({ ...draft, orders: draft.orders.filter(o => key(o) !== key(order)) }),
  }))
  for (const [field, label, before, after] of [
    ['money', '金币', farm.money, draft.money],
    ['heal', '生命', farm.health, draft.heal ? farm.maxHealth : undefined],
    ['energy', '体力', farm.stamina, draft.energy ? farm.maxStamina : undefined],
  ] as const) {
    if (after === undefined) continue
    rows.push({ id: field, label, before: format(before), after: format(after),
      detail: after < before ? '将减少 ' + format(before - after) : '', error: '',
      remove: () => change({ ...draft, [field]: undefined }) })
  }
  for (const {id,name,on} of plan.assists) {
    rows.push({id:'assist/'+id,label:name,before:on?'关':'开',after:on?'开':'关',detail:'当前农场 · 回标题失效',error:'',
      remove:()=>change({...draft,assists:toggleAssist(farm.assists!,draft.assists,id)})})
  }
  for (const {item,target} of plan.progress) {
    rows.push({id:item.id, label:item.name, before:progressValue(item,item.current), after:progressValue(item,target),
      detail:item.detail, error:'',
      remove:() => change({...draft,progress:draft.progress?.filter(p => p.id !== item.id)})})
  }
  return <div className="farmRows">
    {rows.map(row => <div className="farmRow" key={row.id}>
      <div><b>{row.label}</b>
        {row.error || row.detail ? <small className={row.error ? 'farmWarn' : ''}>{row.error || row.detail}</small> : null}</div>
      <span>{row.before} <ArrowRight size={13}/> <em>{row.after}</em></span>
      {!frozen && <button aria-label={'撤销' + row.label} onClick={row.remove}><X size={16}/></button>}
    </div>)}
  </div>
}

export function FarmWorkspace({ tab, busy, children, apply, ...editor }: Props) {
  const { farm, draft, change } = editor
  const [expanded, expand] = useState(false)
  const [confirm, ask] = useState(false)
  const plan = preview(farm, draft)
  const total = numberOf(draft) + plan.assists.length
  const blocked = busy || !!plan.error || !plan.changed
  return <>
    <fieldset disabled={busy}>
      {tab <= 1 ? <Supplies {...editor} catalog={tab === 1}/> : tab === 2 ? <Farmer {...editor}/> : tab === 3 ? <FarmProgress {...editor}/> : tab === 4 ? <FarmProgress {...editor} daily/> : tab===6 ? <FarmActions {...editor}/> : children}
    </fieldset>
    {!!total && <div className="review farmReview">
      {expanded && <Rows {...editor} plan={plan} frozen={false}/>}
      {plan.error && <p className="farmWarn" role="alert">{plan.error}</p>}
      <div className="farmRow">
        <button className="farmCount" aria-expanded={expanded} onClick={() => expand(!expanded)}>
          <ChevronDown size={16}/>待应用 {total} 项
        </button>
        <small>{[plan.assists.length && '局内辅助 '+plan.assists.length+' 项',plan.progress.length && '进度 '+plan.progress.length+' 项',
          draft.orders.length && '新增 ' + format(plan.delta) + ' 件 · 占用 ' + plan.slots + '/' + plan.free + ' 空格'].filter(Boolean).join(' · ')}</small>
        <button className="refresh" disabled={busy} onClick={() => { change({ orders: [] }); expand(false) }}>清空</button>
        <button className="primary" disabled={blocked} onClick={() => ask(true)}>
          {busy && <LoaderCircle size={15} className="spin"/>}预览并应用
        </button>
      </div>
    </div>}
    {confirm && <GuildDialog title="确认本次修改" busy={busy} close={() => ask(false)}>
      <p>{farm.farm} · {farm.player}　{seasonLabel(farm.season)} {farm.day} 日</p>
      <Rows {...editor} plan={plan} frozen/>
      {plan.progress.some(p=>p.item.group==='friend') && <p>仅调整好感点，不更改恋爱、婚姻或事件记录。</p>}
      {plan.progress.some(p => p.item.group === 'unlock') && <p className="farmWarn">提前解锁可能跳过相关剧情和领取流程。</p>}
      <p>将更新当前农场。自动备份保留上次睡觉时的进度。局内开关回标题后关闭，其他修改请睡觉存档。</p>
      <div className="farmDialogActions">
        <button autoFocus className="secondary" disabled={busy} onClick={() => ask(false)}>返回修改</button>
        <button className="primary" disabled={blocked} onClick={() => { ask(false); apply() }}>确认应用</button>
      </div>
    </GuildDialog>}
  </>
}
