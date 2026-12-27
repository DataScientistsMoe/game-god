import { useState } from 'react'
import {
  Check,
  ChevronRight,
  CirclePlus,
  Coins,
  Gem,
  Package,
  Plus,
  RotateCcw,
  ShieldHalf,
  Sparkles,
  Swords,
  UserRound,
  Users,
  WandSparkles,
  X,
} from 'lucide-react'
import type { Build, Change, Fighter, Guild, Stat } from '../shared/ggm'
import { GuildDialog, GuildSearch, matches, NumberField } from './ggmControls'

export const tabs = ['角斗士', '完美角斗士', '一键编队', '公会资源', '备份与恢复'] as const
export type Tab = (typeof tabs)[number]
type FighterEdit = Extract<Change, { kind: 'edit' }>
type Plan = Extract<Change, { kind: 'build' }>
type Equipment = Extract<Change, { kind: 'equip' }>
type Trait = Extract<Change, { kind: 'trait' }>

export function keyOf(c: Change) {
  switch (c.kind) {
    case 'squad':
      return 'squad'
    case 'build':
      return c.target != null ? 'build/' + c.target : 'recruit/' + c.build
    case 'equip':
    case 'trait':
      return [c.kind, c.id, c.slot].join('/')
    default:
      return c.kind + '/' + c.id
  }
}
export function tabOf(c: Change): Tab {
  switch (c.kind) {
    case 'squad':
      return '一键编队'
    case 'build':
      return '完美角斗士'
    case 'resource':
      return '公会资源'
    default:
      return '角斗士'
  }
}
function identity(f: Fighter) {
  return '#' + (f.slot + 1) + ' ' + f.name + ' · ' + f.job
}
function nameOf(guild: Guild, id: string) {
  const fighter = guild.fighters.find((f) => f.id === id)
  return fighter ? identity(fighter) : id
}
export function describe(c: Change, guild: Guild, resources: Stat[]) {
  switch (c.kind) {
    case 'resource':
      return resources.find((r) => r.id === c.id)?.name || c.id
    case 'squad': {
      if (c.squad === 'custom') return '自选阵容 · ' + c.members?.length + ' 人'
      const team = guild.squads.find((s) => s.id === c.squad)
      const count = c.allNew ? team?.newMembers?.length : team?.members.length
      return team?.name + ' · ' + (c.allNew ? '全部新招' : '优先沿用') + ' · ' + count + ' 人'
    }
    case 'build':
      return (
        (c.target != null ? '强化 ' + nameOf(guild, c.target) : '新增') +
        ' · ' +
        guild.builds.find((b) => b.id === c.build)?.name
      )
    case 'edit':
      return nameOf(guild, c.id) + ' · 培养'
    case 'trait':
      return nameOf(guild, c.id) + ' · 特质 ' + (c.slot + 1)
    case 'equip':
      return nameOf(guild, c.id) + ' · 装备 ' + (c.slot + 1)
  }
}
export function isValid(c: Change, guild: Guild, resources: Stat[]) {
  const inRange = (s: Stat | undefined, n: number) =>
    s && Number.isSafeInteger(n) && n >= s.min && n <= s.max
  if (c.kind === 'resource')
    return inRange(
      resources.find((r) => r.id === c.id),
      c.value,
    )
  if (c.kind === 'edit') {
    const f = guild.fighters.find((f) => f.id === c.id)
    return (
      f &&
      (c.name == null || validName(c.name)) &&
      Object.entries(c.stats ?? {}).every(([id, n]) =>
        inRange(
          f.stats.find((s) => s.id === id),
          n,
        ),
      )
    )
  }
  return true
}
const validName = (name: string) =>
  name.trim().length > 0 && name.length <= 24 && !/[.,*|!:;<>\p{Cc}]/u.test(name)
function affects(c: Change, id: string) {
  if (c.kind === 'build') return c.target === id
  return c.kind !== 'resource' && c.kind !== 'squad' && c.id === id
}
function options(values: string[]) {
  return Array.from(new Set(values.filter(Boolean))).map((v) => (
    <option key={v} value={v}>
      {v}
    </option>
  ))
}
type Editing = {
  locked: boolean
  guild: Guild
  drafts: Change[]
  stage: (change: Change, remove?: boolean) => void
}

export function Resources({ resources, drafts, stage }: Editing & { resources: Stat[] }) {
  return (
    <>
      <div className="ggmHeading">
        <Coins size={19} />
        <h2>公会资源</h2>
        <small>输入目标总量，或使用快捷增加。</small>
      </div>
      <div className="ggmCards">
        {resources.map((r) => {
          const draft = drafts.find((c) => c.kind === 'resource' && c.id === r.id)
          const n = draft?.kind === 'resource' ? draft.value : r.value
          return (
            <section className="ggmBlock" key={r.id}>
              <NumberField
                label={r.name}
                value={n}
                current={r.value}
                min={r.min}
                max={r.max}
                quick={r.max >= 10000 ? [100, 1000, 10000] : [1, 10, 100].filter((i) => i <= r.max)}
                update={(value) => stage({ kind: 'resource', id: r.id, value }, value === r.value)}
              />
              <small>
                当前 {r.value.toLocaleString('zh-CN')}　范围 {r.min} – {r.max.toLocaleString('zh-CN')}
              </small>
            </section>
          )
        })}
      </div>
      {!resources.length && <p>这个存档没有可编辑的公会资源。</p>}
    </>
  )
}

type Picker = { kind: 'equip' | 'trait'; slot: number }
function SlotPicker({
  guild,
  drafts,
  stage,
  fighter,
  picker,
  close,
}: Editing & {
  fighter: Fighter
  picker: Picker
  close: () => void
}) {
  const [query, setQuery] = useState('')
  const [quality, setQuality] = useState('')
  const equip = picker.kind === 'equip'
  const list = equip
    ? guild.inventory
    : guild.traits.filter((t) => !fighter.allowedTraits || fighter.allowedTraits.includes(t.id))
  const slots = equip ? fighter.gear : fighter.traits
  const before = slots.find((i, index) => (i.slot ?? index) === picker.slot)
  const make = (id: string): Equipment | Trait =>
    equip
      ? { kind: 'equip', id: fighter.id, slot: picker.slot, item: id }
      : { kind: 'trait', id: fighter.id, slot: picker.slot, trait: id }
  const key = keyOf(make(''))
  const pending = drafts.find((c) => keyOf(c) === key)
  const matched = list.filter(
    (v) => (!quality || v.quality === quality) && matches(query, v.name, v.detail, v.id, v.quality || ''),
  )
  function choose(id: string) {
    const same = !equip && id === before?.id && before.quality === list.find((t) => t.id === id)?.quality
    stage(make(id), same || (!id && !before?.id))
    close()
  }
  return (
    <GuildDialog
      title={(equip ? '更换装备' : '选择特质') + ' · ' + (picker.slot + 1)}
      busy={false}
      close={close}
    >
      <p>
        {identity(fighter)}　当前 {before?.name || '空槽'}
      </p>
      {before?.id && (
        <div className="ggmNotice">
          {before.name}　{before.detail}
        </div>
      )}
      <div className="ggmToolbar">
        <GuildSearch
          value={query}
          update={setQuery}
          hint={equip ? '搜索库存装备、效果' : '搜索特质、效果'}
        />
        {list.some((i) => i.quality) && (
          <select value={quality} onChange={(e) => setQuality(e.currentTarget.value)} aria-label="筛选品质">
            <option value="">全部品质</option>
            {options(list.map((i) => i.quality || ''))}
          </select>
        )}
      </div>
      <small>
        {equip ? '只列出仓库闲置装备' : '选择或升级至三级'} · {matched.length} / {list.length}
      </small>
      <div className="ggmScroll">
        {matched.map((item) => {
          const conflict = drafts.find(
            (c) => equip && c.kind === 'equip' && c.item === item.id && keyOf(c) !== key,
          )
          const duplicate = slots.some((other, i) => {
            const slot = other.slot ?? i
            const changed = drafts.find(
              (c) => c.kind === picker.kind && c.id === fighter.id && c.slot === slot,
            )
            const existing =
              changed?.kind === 'equip'
                ? changed.item.split(':').at(-1)
                : changed?.kind === 'trait'
                  ? changed.trait
                  : other.id
            return slot !== picker.slot && existing === (equip ? item.id.split(':').at(-1) : item.id)
          })
          const reason =
            conflict?.kind === 'equip'
              ? '已分配给 ' + nameOf(guild, conflict.id)
              : duplicate
                ? equip
                  ? '已有同款装备'
                  : '已有此特质'
                : ''
          return (
            <button key={item.id} className="ggmOption" onClick={() => choose(item.id)} disabled={!!reason}>
              <div>
                <b>{item.name}</b> {item.quality && <span className="ggmTag">{item.quality}</span>}{' '}
                {equip && item.slot != null && <small>仓库 #{item.slot + 1}</small>}
                <p>{item.detail}</p>
                {!!reason && <small className="ggmWarning">{reason}</small>}
              </div>
              {!reason && <Plus size={16} />}
            </button>
          )
        })}
        {!matched.length && <p>{list.length ? '没有匹配的条目。' : '暂无可选条目。'}</p>}
      </div>
      <div className="ggmActions">
        {pending && (
          <button
            className="ggmMuted"
            onClick={() => {
              stage(pending, true)
              close()
            }}
          >
            撤销本格修改
          </button>
        )}
        {before?.id && (
          <button className="secondary" onClick={() => choose('')}>
            {equip ? '卸回仓库' : '移除此特质'}
          </button>
        )}
        <button className="secondary" onClick={close}>
          取消
        </button>
      </div>
    </GuildDialog>
  )
}

function Slots({
  guild,
  fighter,
  drafts,
  kind,
  open,
}: Pick<Editing, 'guild' | 'drafts'> & {
  fighter: Fighter
  kind: Picker['kind']
  open: (picker: Picker) => void
}) {
  const equip = kind === 'equip'
  const name = equip ? '装备' : '特质'
  const items = equip ? fighter.gear : fighter.traits
  const pool = equip ? guild.inventory : guild.traits
  return (
    <section className="ggmSlots">
      <div className="ggmHeading">
        {equip ? <Package size={16} /> : <Gem size={15} />}
        <h3>{name}</h3>
        <small>
          {items.filter((i) => i.id).length} / {items.length}　{equip ? '库存' : '候选'} {pool.length}
        </small>
      </div>
      <div className="ggmGrid">
        {items.map((item, i) => {
          const slot = item.slot ?? i
          const pending = drafts.find((c) => c.kind === kind && c.id === fighter.id && c.slot === slot)
          const id =
            pending?.kind === 'equip' ? pending.item : pending?.kind === 'trait' ? pending.trait : null
          const next = id == null ? item : pool.find((entry) => entry.id === id)
          return (
            <button
              className="ggmSlot"
              data-dirty={!!pending}
              key={slot}
              onClick={() => open({ kind, slot })}
            >
              <div>
                <small>
                  {name} {slot + 1}　{next?.quality}
                </small>
                <b>
                  {pending && <>{item.name || '空槽'} → </>}
                  {next?.name || '空槽'}
                </b>
                <p>{next?.detail || (next?.id ? '' : '点击选择' + name)}</p>
              </div>
              {next?.id ? <ChevronRight size={15} /> : <CirclePlus size={15} />}
            </button>
          )
        })}
      </div>
      {!items.length && <small>暂无可编辑的{name}栏。</small>}
    </section>
  )
}

function FighterCard({ fighter, ...editing }: Editing & { fighter: Fighter }) {
  const { guild, drafts, stage } = editing
  const [picker, setPicker] = useState<Picker>()
  const draft = drafts.find((c): c is FighterEdit => c.kind === 'edit' && c.id === fighter.id)
  const chosen = drafts.find((c): c is Plan => c.kind === 'build' && c.target === fighter.id)
  const build = guild.builds.find((b) => b.id === chosen?.build)
  const input = draft?.name ?? fighter.name
  function edit(name = input, stats = draft?.stats || {}) {
    const value = name === fighter.name ? undefined : name
    stage({ kind: 'edit', id: fighter.id, name: value, stats }, value == null && !Object.keys(stats).length)
  }
  return (
    <section className="ggmBlock">
      <div className="ggmHeading">
        <div className="tile speed">
          <UserRound size={21} />
        </div>
        <div>
          <h2>
            {fighter.name} <small>#{fighter.slot + 1}</small>
          </h2>
          <p>
            {fighter.job} · 等级 {fighter.level} · 站位 {fighter.position}
          </p>
        </div>
        <span className="ggmTag">{fighter.role}</span>
        {draft && (
          <button className="ggmMuted" onClick={() => stage(draft, true)}>
            <RotateCcw size={13} />
            还原属性与姓名
          </button>
        )}
      </div>
      {fighter.blocked && (
        <div className="ggmNotice" data-kind="warn">
          {fighter.blocked}
        </div>
      )}
      {build && chosen && (
        <div className="ggmNotice ggmRow" data-kind="success">
          已选强化 · {build.name}
          <button onClick={() => stage(chosen, true)}>取消强化</button>
        </div>
      )}
      <fieldset disabled={editing.locked || !!fighter.blocked || !!chosen}>
        <div className="ggmNumbers">
          <div className={'ggmNumber' + (draft?.name != null ? ' dirty' : '')}>
            <div className="ggmRow">
              <label htmlFor="ggm-name">姓名</label>
            </div>
            <input
              id="ggm-name"
              value={input}
              maxLength={24}
              onChange={(e) => edit(e.currentTarget.value)}
            />
            {draft?.name != null && !validName(input) && (
              <small className="ggmWarning">需 1–24 字，请去除英文分隔符。</small>
            )}
          </div>
          {fighter.stats.map((s) => (
            <NumberField
              key={s.id}
              label={s.name}
              current={s.value}
              min={s.min}
              max={s.max}
              value={draft?.stats?.[s.id] ?? s.value}
              update={(n) => {
                const next = { ...draft?.stats, [s.id]: n }
                if (n === s.value) delete next[s.id]
                edit(input, next)
              }}
            />
          ))}
        </div>
        <Slots {...editing} fighter={fighter} kind="equip" open={setPicker} />
        <Slots {...editing} fighter={fighter} kind="trait" open={setPicker} />
      </fieldset>
      {picker && (
        <SlotPicker {...editing} fighter={fighter} picker={picker} close={() => setPicker(undefined)} />
      )}
    </section>
  )
}

export function Roster(editing: Editing) {
  const { guild, drafts } = editing
  const [query, setQuery] = useState('')
  const [job, setJob] = useState('')
  const [filter, setFilter] = useState('')
  const [role, setRole] = useState('')
  const [sort, setSort] = useState('')
  const [focus, setFocus] = useState('')
  const visible = guild.fighters.filter((f) => {
    if (job && f.job !== job) return false
    if (role && f.role !== role) return false
    if (filter === 'available' && f.blocked) return false
    if (filter === 'missing' && !f.gear.some((g) => !g.id)) return false
    if (filter === 'draft' && !drafts.some((c) => affects(c, f.id))) return false
    return matches(query, identity(f), '等级'+f.level, f.role, f.position, ...f.gear.concat(f.traits).map((i) => i.name))
  })
  if (sort) visible.sort((a,b) => sort === 'high' ? b.level-a.level : a.level-b.level)
  const selected = visible.find((f) => f.id === focus) ?? visible[0]
  return (
    <div className="ggmRoster">
      <section className="ggmBlock">
        <div className="ggmHeading">
          <Users size={17} />
          <h2>公会成员</h2>
          <small>
            {visible.length} / {guild.fighters.length} 人
          </small>
        </div>
        <div className="ggmToolbar">
          <GuildSearch value={query} update={setQuery} hint="姓名、定位、特质、装备" />
          <select aria-label="筛选职业" value={job} onChange={(e) => setJob(e.currentTarget.value)}>
            <option value="">全部职业</option>
            {options(guild.fighters.map((f) => f.job))}
          </select>
          <select aria-label="筛选成员" value={filter} onChange={(e) => setFilter(e.currentTarget.value)}>
            <option value="">全部成员</option>
            <option value="available">可调整</option>
            <option value="missing">缺装备</option>
            <option value="draft">待修改</option>
          </select>
          <select aria-label="筛选定位" value={role} onChange={(e) => setRole(e.currentTarget.value)}>
            <option value="">全部定位</option>
            {options(guild.fighters.map((f) => f.role))}
          </select>
          <select aria-label="名册排序" value={sort} onChange={(e) => setSort(e.currentTarget.value)}>
            <option value="">名册顺序</option>
            <option value="high">等级从高到低</option>
            <option value="low">等级从低到高</option>
          </select>
        </div>
        <div className="ggmList">
          {visible.map((f) => (
            <button key={f.id} aria-current={selected?.id === f.id} onClick={() => setFocus(f.id)}>
              <div>
                <b>
                  {f.name} <small>#{f.slot + 1}</small>
                </b>
                <small>
                  {f.job} · 等级 {f.level} · 站位 {f.position}
                </small>
              </div>
              {drafts.some((c) => affects(c, f.id)) ? (
                <span className="ggmTag">待修改</span>
              ) : (
                <small>{f.blocked ? '锁定' : f.role}</small>
              )}
            </button>
          ))}
        </div>
        {(job || query || filter || role || sort) && (
          <button
            className="ggmMuted"
            onClick={() => {
              setQuery('')
              setJob('')
              setFilter('')
              setRole('')
              setSort('')
            }}
          >
            清除筛选
          </button>
        )}
      </section>
      {selected ? (
        <FighterCard {...editing} key={selected.id} fighter={selected} />
      ) : (
        <div className="ggmBlock">
          <p>
            {guild.fighters.length
              ? '没有匹配的成员，已选修改仍保留在底栏。'
              : '名册为空。可前往「完美角斗士」查看可招募的流派。'}
          </p>
        </div>
      )}
    </div>
  )
}

function BuildCard({ build, guild, drafts, stage, free, locked }: Editing & { build: Build; free: number }) {
  const [id, choose] = useState('')
  const targets = guild.fighters.filter((f) => f.builds.includes(build.id))
  const current = targets.find((f) => f.id === id)
  const recruit: Plan = { kind: 'build', build: build.id }
  const upgrade: Plan = { ...recruit, target: current?.id }
  const incoming = drafts.some((c) => keyOf(c) === keyOf(recruit))
  const enhanced = drafts.filter(
    (c): c is Plan => c.kind === 'build' && c.build === build.id && c.target != null,
  )
  const occupied = current && drafts.some((c) => affects(c, current.id))
  const reason = incoming
    ? ''
    : !build.canAdd
      ? build.reason || '当前无法招募'
      : free <= 0
        ? '名册空位不足，可改为强化已有成员。'
        : ''
  return (
    <article className="ggmBlock ggmBuild" data-selected={incoming || enhanced.length > 0}>
      <div className="ggmHeading">
        <div className="tile loot">
          <Sparkles size={19} />
        </div>
        <div>
          <small>{build.job}</small>
          <h3>{build.name}</h3>
        </div>
        <span className="ggmTag">{build.role}</span>
      </div>
      <p>{build.description}</p>
      <details>
        <summary>属性、装备与取舍</summary>
        <dl>
          <dt>属性</dt>
          <dd>{build.stats}</dd>
          <dt>特质</dt>
          <dd>{build.traits}</dd>
          <dt>装备</dt>
          <dd>{build.gear}</dd>
          <dt>取舍</dt>
          <dd>{build.tradeoff}</dd>
        </dl>
      </details>
      <fieldset className="ggmBuildActions" disabled={locked}>
        {reason && <small className="ggmWarning">{reason}</small>}
        <button
          className="ggmPill"
          aria-pressed={incoming}
          aria-label={(incoming ? '撤销新增' : '新增') + build.name}
          disabled={!!reason}
          onClick={() => stage(recruit, incoming)}
        >
          {incoming ? <Check size={15} /> : <Plus size={15} />}
          {incoming ? '已选新增 · 点击撤回' : '新增角斗士'}
        </button>
        {targets.length > 0 && (
          <div className="ggmTarget">
            <select
              aria-label={build.name + '强化对象'}
              value={current?.id ?? ''}
              onChange={(e) => choose(e.currentTarget.value)}
            >
              <option value="">选择已有成员</option>
              {targets.map((f) => (
                <option key={f.id} value={f.id} disabled={!!f.blocked}>
                  {identity(f)}
                  {f.blocked ? ' · 锁定' : ''}
                </option>
              ))}
            </select>
            <button
              className="secondary"
              disabled={!current || !!occupied || !!current.blocked}
              aria-label={'强化为' + build.name}
              onClick={() => {
                stage(upgrade)
                choose('')
              }}
            >
              强化
            </button>
          </div>
        )}
        {occupied && <small className="ggmWarning">此人已有修改，请先撤回其草稿。</small>}
        {enhanced.map((c) => (
          <button className="ggmMuted" key={c.target} onClick={() => stage(c, true)}>
            已选强化 · {nameOf(guild, c.target!)} <X size={12} />
          </button>
        ))}
      </fieldset>
    </article>
  )
}

export function PerfectGladiators(editing: Editing) {
  const { guild, drafts } = editing
  const [query, setQuery] = useState('')
  const [job, setJob] = useState('')
  const [role, setRole] = useState('')
  const [goal, setGoal] = useState('')
  const goals = [
    { label: '补强前排', roles: ['前排承伤', '前排支援'] },
    { label: '提升输出', roles: ['近战输出', '远程输出', '突袭后排', '法术爆发', '范围压制'] },
    { label: '控制与续航', roles: ['团队支援', '召唤支援', '后排控制'] },
  ]
  const group = goals.find((g) => g.label === goal)
  const added = drafts.filter((c) => c.kind === 'build' && c.target == null).length
  const free = Math.max(0, guild.capacity - guild.fighters.length - added)
  const visible = guild.builds.filter(
    (b) =>
      (!group || group.roles.includes(b.role)) &&
      (!job || b.job === job) &&
      (!role || role === b.role) &&
      matches(query, b.job, b.name, b.description, b.role, b.traits, b.gear, b.id),
  )
  return (
    <>
      <div className="ggmHeading">
        <WandSparkles size={17} />
        <h2>流派搭配</h2>
        <small>
          已选新增 {added} 人 · 还可新增 {free} 人
        </small>
      </div>
      <p>
        新增占用宿舍空位。强化补足属性并替换装备与可培养特质，换下的物品退回仓库。可跨职业多选后一起应用。
      </p>
      <div className="ggmWrap ggmGoals">
        {['全部流派', ...goals.map((g) => g.label)].map((label, i) => (
          <button
            className="ggmPill"
            key={label}
            aria-pressed={i === 0 ? !goal : goal === label}
            onClick={() => {
              setGoal(i === 0 ? '' : label)
              setRole('')
              setJob('')
            }}
          >
            {i === 1 ? (
              <ShieldHalf size={15} />
            ) : i === 2 ? (
              <Swords size={15} />
            ) : i === 3 ? (
              <Sparkles size={15} />
            ) : null}
            {label}
          </button>
        ))}
      </div>
      <div className="ggmToolbar">
        <GuildSearch value={query} update={setQuery} hint="搜索流派、特质、装备" />
        <select aria-label="流派职业" value={job} onChange={(e) => setJob(e.currentTarget.value)}>
          <option value="">全部职业</option>
          {options(guild.builds.map((b) => b.job))}
        </select>
        <select aria-label="流派定位" value={role} onChange={(e) => setRole(e.currentTarget.value)}>
          <option value="">全部定位</option>
          {options(guild.builds.filter((b) => !group || group.roles.includes(b.role)).map((b) => b.role))}
        </select>
        <small>
          {visible.length} / {guild.builds.length} 个流派
        </small>
        {(query || job || role || goal) && (
          <button
            className="ggmMuted"
            onClick={() => {
              setJob('')
              setQuery('')
              setRole('')
              setGoal('')
            }}
          >
            清除筛选
          </button>
        )}
      </div>
      <div className="ggmCards">
        {visible.map((build) => (
          <BuildCard {...editing} key={build.id} build={build} free={free} />
        ))}
        {!visible.length && <p>没有符合条件的流派。</p>}
      </div>
    </>
  )
}

function CopyFormation({ code }: { code: string }) {
  const [result, setResult] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      setResult('ok')
    } catch {
      setResult('manual')
    }
  }
  return (
    <>
      <button type="button" className="ggmMuted" onClick={copy}>
        复制模拟器阵容
      </button>
      {result === 'ok' && (
        <small role="status" className="ggmOk">
          已复制，在等级编辑器中加载己方战斗队伍。
        </small>
      )}
      {result === 'manual' && (
        <label>
          请手动复制阵容码
          <textarea value={code} readOnly onFocus={(e) => e.currentTarget.select()} />
        </label>
      )}
    </>
  )
}

export function Formations({ guild, drafts, stage, locked }: Editing) {
  const selected = drafts.find((c) => c.kind === 'squad')
  const custom = selected?.kind === 'squad' && selected.squad === 'custom'
  const ids = custom ? (selected.members ?? []) : []
  const [query, setQuery] = useState('')
  const [recruit, setRecruit] = useState(false)
  const allNew = selected ? !!selected.allNew : recruit
  function update(next: string[]) {
    setRecruit(false)
    stage({ kind: 'squad', squad: 'custom', members: next }, next.length === 0)
  }
  function move(i: number, delta: number) {
    const next = ids.slice()
    next.splice(i + delta, 0, next.splice(i, 1)[0])
    update(next)
  }
  return (
    <>
      <div className="ggmHeading">
        <Swords size={18} />
        <h2>战役阵容</h2>
        <small>宿舍空位 {Math.max(0, guild.capacity - guild.fighters.length)} 人</small>
      </div>
      <div className="ggmRow ggmMode">
        <label className="check">
          <input
            type="checkbox"
            checked={allNew}
            disabled={!!selected}
            onChange={(e) => setRecruit(e.currentTarget.checked)}
          />
          全部新招完美队员
        </label>
        {selected && <small>撤回已选阵容后可切换模式。</small>}
      </div>
      <p>
        {allNew
          ? '按模板全员新招，每人占用一个宿舍空位并增加工资。原成员和装备保留。'
          : '优先使用现有成员，保留其装备与成长，仅在缺少职业时补招。'}
        编队调整名册顺序和记忆位置，实战首次仍需按关卡人数和站位限制部署。
      </p>
      <p>模拟器使用独立的完整预设。复制阵容后，在游戏等级编辑器中加载己方战斗队伍。</p>
      <div className="ggmCards ggmTeams">
        {guild.squads.map((s) => {
          const active = selected?.kind === 'squad' && selected.squad === s.id
          const names = allNew ? (s.newMembers ?? []) : s.members
          const reason = allNew
            ? s.allNewBlocked || (!names.length ? '此模板不支持全员新招。' : '')
            : s.blocked
          return (
            <section key={s.id} className="ggmBlock ggmBuild" data-selected={active}>
              <div className="ggmHeading">
                <h3>{s.name}</h3>
                <small>
                  {allNew && '新招 '}
                  {names.length} 人
                </small>
              </div>
              <p>{s.description}</p>
              <ol>
                {names.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ol>
              <p>{allNew ? '新招 ' + names.length + ' 名完美角斗士，整队排列到名册前列。' : s.detail}</p>
              <div className="ggmBuildActions">
                {reason && <small className="ggmWarning">{reason}</small>}
                <button
                  className="ggmPill"
                  aria-pressed={active}
                  aria-label={(active ? '取消编队' : '选择编队') + s.name}
                  disabled={locked || !!reason || (!!selected && !active)}
                  onClick={() => {
                    stage({ kind: 'squad', squad: s.id, allNew: allNew || undefined }, active)
                    setRecruit(false)
                  }}
                >
                  {active ? <Check size={15} /> : <Swords size={15} />}
                  {active ? '已选阵容 · 点击撤回' : '选择阵容'}
                </button>
                {s.code && <CopyFormation code={s.code} />}
              </div>
            </section>
          )
        })}
      </div>
      <section className="ggmBlock">
        <div className="ggmHeading">
          <Users size={17} />
          <h2>自选队员</h2>
          <small>已选 {ids.length} / 10 人</small>
        </div>
        <p>
          {selected && !custom ? '请先取消预设阵容。' : '点击成员依次加入，按前排到后排排序，不自动招募。'}
        </p>
        {ids.length > 0 && (
          <div className="ggmOrder">
            {ids.map((id, i) => (
              <div className="ggmRow" key={id}>
                <b>
                  {i + 1}. {nameOf(guild, id)}
                </b>
                <div className="ggmActions">
                  <button className="ggmPill" disabled={!i} onClick={() => move(i, -1)}>
                    前移
                  </button>
                  <button className="ggmPill" disabled={i === ids.length - 1} onClick={() => move(i, 1)}>
                    后移
                  </button>
                  <button
                    aria-label={'移除' + nameOf(guild, id)}
                    onClick={() => update(ids.filter((v) => v !== id))}
                  >
                    <X size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="ggmToolbar">
          <GuildSearch value={query} update={setQuery} hint="搜索队员、职业、定位" />
        </div>
        <div className="ggmWrap">
          {guild.fighters
            .filter((f) => matches(query, identity(f), f.role))
            .map((f) => {
              const active = ids.includes(f.id)
              return (
                <button
                  key={f.id}
                  className="ggmPill"
                  aria-pressed={active}
                  title={f.blocked}
                  disabled={locked || !!f.blocked || (!!selected && !custom) || (!active && ids.length >= 10)}
                  onClick={() => update(active ? ids.filter((v) => v !== f.id) : [...ids, f.id])}
                >
                  {active && <Check size={13} />}
                  {identity(f)}
                  {f.blocked ? ' · 锁定' : ''}
                </button>
              )
            })}
        </div>
      </section>
    </>
  )
}
