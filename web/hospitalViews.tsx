import { Assists } from './assists'
import { toggleAssist } from '../shared/assists'
import { useMemo, useState, type ReactNode } from 'react'
import {
  Check, ChevronDown, CircleDollarSign, ClipboardPlus, GraduationCap, HeartPulse, Hospital,
  ListChecks, LoaderCircle, Minus, Plus, RotateCcw, Star, Stethoscope, Users, Wrench, X,
} from 'lucide-react'
import type { Course, Employee, HospitalDraft, HospitalSnapshot, ProgressRow, Training } from '../shared/hospital'
import { hospitalOptions, advancedTraining, eligibility, preview, progressBlock, statusLabel, teams } from '../shared/hospitalRules'
import { GuildDialog, GuildSearch, matches } from './ggmControls'

type Editor = {
  snapshot: HospitalSnapshot
  draft: HospitalDraft
  change: (draft: HospitalDraft) => void
  writable: boolean
  busy: boolean
}
type Index = {
  courses: Map<string, Course>
  staff: Map<string, Employee>
  pending: Map<string, string>
  add: (orders: Training[]) => void
  remove: (id: string) => void
}
type View = Editor & Index
const unique = (values:string[]) => Array.from(new Set(values.filter(Boolean)))
const format = (n:number) => n.toLocaleString('zh-CN')
const person = (s:Employee) => s.name + ' · #' + s.id
const blank = { search:'', role:'', department:'', status:'', free:'', check:'', order:'default' }

function EmployeeCard({ view, employee, course, checked, toggle }: {
  view: View; employee: Employee; course?: Course; checked: boolean; toggle: () => void
}) {
  const { snapshot, pending, add, remove, writable, courses } = view
  const [expanded, expand] = useState(false)
  const [showAll, reveal] = useState(false)
  const scheduled = pending.get(employee.id)
  const canQueue = writable && pending.size < 128 && !scheduled
  const result = course && eligibility(employee,course,snapshot.courses)
  const options = expanded && snapshot.courses
    .filter(c => c.roles.includes(employee.role) || employee.eligible.includes(c.id))
    .map(c => ({ c, ...eligibility(employee,c,snapshot.courses) }))
    .filter(row => row.status !== 'owned')
    .sort((a,b) => Number(b.status === 'ready') - Number(a.status === 'ready'))
  function queue(c:Course) {
    add([{staff:employee.id, course:c.id}])
  }
  return <article className="tphPerson" data-marked={checked || !!scheduled}>
    <div className="tphPersonMain">
      <input type="checkbox" checked={checked} disabled={!writable} aria-label={'选择' + person(employee)} onChange={toggle}/>
      <button className="tphWho" aria-expanded={expanded} onClick={() => expand(!expanded)}>
        <div>
          <div className="tphRow">
            <b translate="no">{employee.name}</b><span className="tphRole">{employee.role}</span>
            <span className="tphStars"><Star size={12} fill="currentColor"/>{employee.rank}</span>
          </div>
          <small>#{employee.id} · {employee.department || '未分配科室'} · {employee.status}</small>
        </div>
        <ChevronDown size={15}/>
      </button>
      <div className="tphSkills">
        <div className="tphRow">
          {employee.skills.map(id => <span key={id} className="tphRole" title={courses.get(id)?.effect}>{courses.get(id)?.name || id}</span>)}
          {!employee.skills.length && <small>暂无已完成资质</small>}
        </div>
        <small>空位 {employee.free}/{employee.capacity}{employee.blocked && ' · ' + employee.blocked}</small>
      </div>
      <div className="tphOutcome">
        {scheduled ? <>
          <small className="tphMint">待学 · {courses.get(scheduled)?.name}</small>
          <button className="secondary" disabled={!writable} onClick={() => remove(employee.id)}
            aria-label={'撤回' + person(employee) + '的培训'}><Minus size={14}/>撤回</button>
        </> : course && result ? result.status === 'ready' ?
          <button className="secondary" aria-label={'为' + person(employee) + '加入' + course.name}
            disabled={!canQueue} onClick={() => queue(course)}><Plus size={14}/>加入培训</button> :
          <><span className="tphTag" data-tone={result.status}>{statusLabel[result.status]}</span>
            {result.reason && <small>{result.reason}</small>}</> : <small>暂无课程</small>}
      </div>
    </div>
    {expanded && <div className="tphChoices">
      <div className="tphRow">
        <GraduationCap size={16}/><b>选择下一项资质</b>
        <button className="refresh tphPush" aria-pressed={showAll} onClick={() => reveal(!showAll)}>
          {showAll ? '仅看可学' : '查看岗位全部课程'}
        </button>
      </div>
      {employee.skills.map(id => <small key={id}>已学 · {courses.get(id)?.name || id}　{courses.get(id)?.effect}</small>)}
      {scheduled && <p className="tphWarn">本批已安排「{courses.get(scheduled)?.name}」。每人一次学一项，换课请先撤回。</p>}
      {!showAll && options && !options.some(row => row.status === 'ready') && <p>当前没有可学课程，可查看全部岗位课程了解原因。</p>}
      {options && options.filter(row => showAll || row.status === 'ready').map(({ c, status, reason }) =>
        <div className="tphRow tphCourse" key={c.id}>
          <div><b>{c.name}</b><p>{c.effect}</p>
            {status !== 'ready' && <small className="tphWarn">{statusLabel[status]} · {reason}</small>}
          </div>
          {status === 'ready' && <button className="secondary" disabled={!canQueue}
            onClick={() => queue(c)} aria-label={'选修' + c.name}>
            {scheduled === c.id ? <Check size={15}/> : <Plus size={15}/>}{scheduled === c.id ? '已选' : '加入'}
          </button>}
        </div>)}
    </div>}
  </article>
}

function StaffView({ view }: { view: View }) {
  const {snapshot, pending, courses, add, writable} = view
  const { staff } = snapshot
  const [filter, setFilter] = useState(blank)
  const [chosen, choose] = useState('')
  const [selected, select] = useState<string[]>([])
  const [limit, show] = useState(36)
  const choices = useMemo(() => snapshot.courses.map(c => ({
    course:c, ready:staff.filter(s => s.eligible.includes(c.id) && s.free && !s.blocked).length,
  })).sort((a,b) => b.ready-a.ready), [snapshot])
  const course = courses.get(chosen) ?? choices[0]?.course
  const roles = unique(staff.map(s => s.role))
  const departments = unique(staff.map(s => s.department))
  const statuses = unique(staff.map(s => s.status))
  const marked = new Set(selected)
  const rows = staff.map(s => ({ s, result:course ? eligibility(s,course,snapshot.courses) : undefined }))
  function update(patch:Partial<typeof blank>) {
    setFilter(last => ({...last,...patch}))
    show(36)
  }
  const visible = rows.filter(({s,result}) => {
    if (filter.role && s.role !== filter.role) return false
    if (filter.department && filter.department !== s.department) return false
    if (filter.status && s.status !== filter.status) return false
    if (filter.free && (filter.free === 'open') !== (s.free > 0)) return false
    if (filter.check === 'selected' && !marked.has(s.id)) return false
    if (filter.check === 'draft' && !pending.has(s.id)) return false
    if (filter.check && !['selected','draft'].includes(filter.check) &&
      (result?.status !== filter.check || (filter.check === 'ready' && pending.has(s.id)))) return false
    return !filter.search || matches(filter.search, s.name, s.id, s.role, s.department, s.status,
      ...s.skills.map(id => courses.get(id)?.name || id))
  })
  if (filter.order === 'free') visible.sort((a,b) => b.s.free-a.s.free)
  if (filter.order === 'name') visible.sort((a,b) => a.s.name.localeCompare(b.s.name,'zh-CN'))
  if (filter.order === 'rank') visible.sort((a,b) => b.s.rank-a.s.rank)
  const candidates = rows.filter(({s}) => marked.has(s.id))
  const hidden = selected.length - visible.filter(({s}) => marked.has(s.id)).length
  const selectAll = visible.length > 0 && visible.every(({s}) => marked.has(s.id))
  const available = candidates.filter(({s,result}) => result?.status === 'ready' && !pending.has(s.id))
  const summary = new Map<string,number>()
  for (const {s,result} of candidates) {
    const text = pending.has(s.id) ? '已安排' : result ? statusLabel[result.status] : '无课程'
    summary.set(text,(summary.get(text) || 0)+1)
  }
  const over = pending.size + available.length > 128
  const togglePage = () => {
    const ids = new Set(visible.map(({s}) => s.id))
    select(selectAll ? selected.filter(id => !ids.has(id)) : unique([...selected,...ids]))
  }
  function train() {
    if (!course || !available.length || over) return
    add(available.map(({s}) => ({staff:s.id,course:course.id})))
    const accepted = new Set(available.map(({s}) => s.id))
    select(selected.filter(id => !accepted.has(id)))
  }
  return <section className="tphBox">
    <div className="tphRow">
      <Users size={17}/><h2>员工名单</h2><small>命中 {visible.length}/{staff.length} 人</small>
      <button className="refresh tphPush" onClick={() => update(blank)}>重置筛选</button>
    </div>
    <div className="tphRow tphPills">
      {['', ...roles].map(role => <button key={role} aria-pressed={filter.role === role}
        onClick={() => update({role})}>{role || '全部岗位'}<span>{role ? staff.filter(s => s.role === role).length : staff.length}</span></button>)}
    </div>
    <div className="tphRow tphFilter">
      <GuildSearch value={filter.search} hint="姓名、编号、资质" update={search => update({search})}/>
      <select aria-label="科室" value={filter.department} onChange={e => update({department:e.target.value})}>
        <option value="">全部科室</option>
        {departments.map(name => <option key={name}>{name}</option>)}
      </select>
      <select aria-label="在岗状态" value={filter.status} onChange={e => update({status:e.target.value})}>
        <option value="">全部状态</option>{statuses.map(name => <option key={name}>{name}</option>)}
      </select>
      <select aria-label="培训空位" value={filter.free} onChange={e => update({free:e.target.value})}>
        <option value="">全部空位</option><option value="open">有空位</option><option value="full">已满槽</option>
      </select>
      <select aria-label="培训资格" value={filter.check} onChange={e => update({check:e.target.value})}>
        <option value="">全部资格</option><option value="selected">仅勾选</option><option value="draft">待应用</option>
        {Object.entries(statusLabel).filter(([id]) => id !== 'invalid').map(([id,label]) => <option key={id} value={id}>{label}</option>)}
      </select>
      <select aria-label="名单排序" value={filter.order} onChange={e => update({order:e.target.value})}>
        <option value="default">原始顺序</option><option value="free">空位优先</option>
        <option value="rank">职级优先</option><option value="name">姓名顺序</option>
      </select>
    </div>
    <div className="tphTarget">
      <div className="tphRow">
        <GraduationCap size={17}/><b>培训课程</b>
        <select aria-label="培训课程" disabled={!choices.length} value={course?.id || ''} onChange={e => choose(e.target.value)}>
          {!choices.length && <option value="">暂无可用课程</option>}
          {choices.map(({course:c,ready}) => <option key={c.id} value={c.id}>{c.name} · {c.locked ? '未解锁' : ready + ' 人可学'}</option>)}
        </select>
        <small>点击姓名可单独选课</small>
      </div>
      {course && <p>{course.roles.join('、')}　{course.effect}
        {!!course.requires.length && '　需先学 ' + course.requires.map(id => courses.get(id)?.name || id).join('或')}
        {course.locked && <span className="tphWarn">　{course.locked}</span>}
      </p>}
    </div>
    <div className="tphRow tphBulk">
      <button className="secondary" disabled={!visible.length || !writable} onClick={togglePage}>
        <ListChecks size={15}/>{selectAll ? '取消全选' : '全选筛选结果'}
      </button>
      <small>勾选 {selected.length} 人{hidden > 0 && ' · 筛选外 ' + hidden + ' 人'}</small>
      {!!selected.length && <button className="refresh" onClick={() => select([])}>清空勾选</button>}
      <button className="primary tphPush" disabled={!writable || !available.length || over} onClick={train}>
        只加入可培养 {available.length} 人
      </button>
    </div>
    {(!!selected.length || pending.size >= 128) && <div className="tphRow tphBreakdown">
      {Array.from(summary).map(([label,n]) => <span className="tphRole" key={label}>{label} {n}</span>)}
      {pending.size >= 128 ? <small className="tphWarn">本批已满 128 人，请先应用或撤回部分培训。</small> :
        over && <small className="tphWarn">一次最多培训 128 人，请减少勾选。</small>}
    </div>}
    {visible.slice(0,limit).map(({s}) => <EmployeeCard key={s.id} view={view} employee={s} course={course}
      checked={marked.has(s.id)} toggle={() => select(marked.has(s.id) ? selected.filter(id => id !== s.id) : [...selected,s.id])}/>)}
    {!visible.length && <p className="tphEmpty">{staff.length ? '没有匹配的员工，试试重置筛选。' : '当前医院还没有员工，请先在游戏中招聘后刷新。'}</p>}
    {visible.length > limit && <button className="secondary tphMore" onClick={() => show(n => n+36)}>显示更多 · 还有 {visible.length-limit} 人</button>}
  </section>
}
function TeamView({ view }: { view: View }) {
  const { snapshot, draft, staff, courses, writable, add } = view
  const [index, setIndex] = useState(0)
  const groups = useMemo(() => teams(snapshot,draft),[snapshot,draft])
  const advanced = useMemo(() => advancedTraining(snapshot,draft),[snapshot,draft])
  const group = groups[index]
  const icons = [Stethoscope,HeartPulse,Wrench]
  return <>
    <section className="tphBox">
      <div className="tphRow">
        <div className="tphFlex"><h2>全院专精进阶</h2>
          <p>沿已有专精学习下一级，每人每批一门。跳过忙碌、已选和有多个同级方向的员工。</p></div>
        <button className="secondary" disabled={!writable || !advanced.length} onClick={() => add(advanced)}>
          <GraduationCap size={16}/>{advanced.length ? '一键进阶 · '+advanced.length+' 人' : '暂无可进阶员工'}
        </button>
      </div>
      {!!advanced.length && <details><summary>查看进阶名单</summary>{advanced.map(o =>
        <p key={o.staff}>{staff.get(o.staff)?.name} · {staff.get(o.staff)?.role} → {courses.get(o.course)?.name}</p>)}</details>}
    </section>
    <div className="tphTiles">
      {groups.map((g,i) => {
        const Icon = icons[i]
        const gap = g.items.reduce((sum,item) => sum+item.gap,0)
        return <button key={g.id} className="tphCard" aria-pressed={i === index} onClick={() => setIndex(i)}>
          <div className="tphRow"><Icon size={20}/><b>{g.title}</b></div>
          <span>{!g.items.length ? '暂无相关科室' : gap ? '缺 ' + gap + ' 人 · 可补 ' + g.orders.length + ' 人' : '已覆盖全部岗位'}</span>
        </button>
      })}
    </div>
    <section className="tphBox">
      <div className="tphRow">
        <div className="tphFlex"><h2>{group.title}</h2><p>{group.reason}</p></div>
        <button className="primary" disabled={!writable || !group.orders.length} onClick={() => add(group.orders)}>
          <ClipboardPlus size={15}/>只补可培养 {group.orders.length} 人
        </button>
      </div>
      <div className="tphTips">
        <p className="tphWarn">{group.tradeoff}</p>
        {group.advice.map((text,i) => <p key={i}>{text}</p>)}
      </div>
      {group.items.map((item,i) => <div className="tphLine" key={i}>
        <div className="tphRow">
          <b>{item.label}</b>
          <small>已覆盖 {item.covered}/{item.target} 人</small>
          <span className={'tphPush ' + (item.gap ? 'tphWarn' : 'tphMint')}>
            {item.gap ? '缺 ' + item.gap + ' 人' : '已备齐'}
          </span>
        </div>
        <small>{item.note}</small>
        {item.orders.map(order => {
          const s = staff.get(order.staff)
          const c = courses.get(order.course)
          if (!s || !c) return null
          return <div className="tphRow tphCourse" key={order.staff}>
            <div>
              <b>{person(s)} · {s.role}</b>
              <small>{s.department || '未分配科室'} · {s.status} · 剩余 {s.free} 个培训槽</small>
            </div>
            <div><b className="tphMint">{c.name}</b><small>{c.effect}</small></div>
            <button className="secondary" disabled={!writable} onClick={() => add([order])}
              aria-label={'为' + person(s) + '加入' + c.name}><Plus size={14}/>加入</button>
          </div>
        })}
      </div>)}
    </section>
  </>
}

function Overview({ view }:{ view:View }) {
  const {snapshot:s, draft, change, writable, courses} = view
  const money = draft.balance ?? s.balance
  const valid = Number.isSafeInteger(money) && money >= 0 && money <= 99999999
  function update(value:number) { change({...draft,balance:value === s.balance ? undefined : value}) }
  return <>
    <section className="tphBox">
      <div className="tphRow"><Hospital size={17}/><h2>{s.hospital}</h2><small>{s.mode} · {s.slot}</small></div>
      <p>资金修改只作用于当前医院。声誉供查看，其他医院和全局解锁保持原样。</p>
      <div className="tphTotals">
        <div>
          <div className="tphRow">
            <CircleDollarSign size={16}/><label htmlFor="hospital-balance">资金 · 当前 {format(s.balance)}</label>
            {draft.balance !== undefined && <button className="refresh tphPush" onClick={() => update(s.balance)}><RotateCcw size={13}/>还原</button>}
          </div>
          <input id="hospital-balance" type="number" aria-label="设为医院资金" min={0} max={99999999} required
            disabled={!writable} value={Number.isFinite(money) ? money : ''} onChange={e => update(e.target.valueAsNumber)}/>
          <div className="tphRow tphPills">{[10000,100000,1000000].map(n =>
            <button key={n} disabled={!writable || !Number.isSafeInteger(money) || money >= 99999999}
              onClick={() => update(Math.min(99999999,money+n))}>+{format(n)}</button>)}</div>
          {!valid && draft.balance !== undefined && <small className="tphWarn">输入 0 至 99,999,999 的整数。</small>}
        </div>
        <div><div className="tphRow"><Star size={16}/>医院声誉</div><strong>{s.reputation}%</strong><small>只读</small></div>
        <div><div className="tphRow"><Users size={16}/>在册员工</div><strong>{s.staff.length} 人</strong>
          <small>{s.staff.filter(e => e.free > 0 && !e.blocked).length} 人有空位且未锁定</small>
        </div>
      </div>
    </section>
    {s.mode==='生涯' && s.kudosh!==undefined && s.kudosh>=0 && <section className="tphBox">
      <div className="tphRow"><h2>Kudosh</h2><small>当前 {format(s.kudosh)} · 生涯共享</small>
        {draft.kudosh!==undefined && <button className="refresh tphPush" onClick={()=>change({...draft,kudosh:undefined})}>撤销</button>}
      </div>
      <p>补至指定余额，同时增加累计获得记录，可能触发成就。请单独提交。</p>
      <div className="tphRow tphPills">
        <input type="number" aria-label="Kudosh 目标余额" min={s.kudosh+1} max={9999999} placeholder="目标余额"
          value={Number.isFinite(draft.kudosh)?draft.kudosh:''} disabled={!writable}
          onChange={e=>change({...draft,kudosh:e.target.value?e.target.valueAsNumber:undefined})}/>
        {[1000,10000,100000].map(n=><button key={n} disabled={!writable||s.kudosh!>=n} onClick={()=>change({...draft,kudosh:n})}>补至 {format(n)}</button>)}
      </div>
    </section>}
    <section className="tphBox">
        {s.treatmentHooks===false && <p>诊疗和升级辅助未加载，请检查模组日志。</p>}
        <Assists options={hospitalOptions(s)} current={s.assists} target={draft.assists} disabled={!writable}
          note="医院恢复运行后生效，切换医院或读档后关闭。"
          change={assists=>change({...draft,assists})}/>
      </section>
      <section className="tphBox">
      <div className="tphRow"><Stethoscope size={17}/><h2>科室与岗位</h2><small>{s.wards.length} 类科室</small></div>
      {!s.wards.length && <p>暂未识别科室，请在游戏中完成建设后刷新。</p>}
      {s.wards.map((w,i) => <div className="tphRow tphLine" key={i}>
        <b>{w.name} × {w.count}</b>
        {w.roles.map(role => <span key={role} className="tphRole">{role}</span>)}
        {w.course && <small className="tphPush">{courses.get(w.course)?.name || w.course}</small>}
      </div>)}
    </section>
  </>
}

const categories = {room:'房间建筑', machine:'机器升级', rank:'员工满星'}
const hints = {
  room: '开放当前关卡允许的房间建造许可。回游戏重新打开建造菜单，仍需选址并支付建造费。',
  machine: '开放所选机器的全部升级等级。建好对应科室后，仍需安排具备机械学资格的勤杂工逐级施工。',
  rank: '直接升至岗位上限，增加培训槽，当前等级经验归零。保留已有资格和薪资，建议回游戏检查薪酬满意度。',
}
function progressText(row:ProgressRow) {
  if (row.kind === 'room') return row.current ? '已解锁' : '未解锁 → 可建造'
  const unit = row.kind === 'rank' ? ' 星' : ' 级'
  return (row.current < row.max ? row.current + unit + ' → ' : '') + row.max + unit
}

function Progress({view}:{view:View}) {
  const {snapshot:s, draft, change, writable} = view
  const [kind, setKind] = useState<ProgressRow['kind']>(s.mode === '生涯' ? 'room' : 'rank')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  if (!s.progress) return <div className="tphNote">请退出双点医院，更新并重启模组版以读取解锁清单。</div>
  const selected = new Set(draft.progress)
  const rows = s.progress.filter(r => r.kind === kind)
  const visible = rows.filter(r => (!search || matches(search,r.name,r.detail,r.id)) &&
    (filter === 'all' || (filter === 'queued' ? selected.has(r.id) :
      filter === 'done' ? r.current === r.max : !progressBlock(r,s.mode))))
  const additions = visible.filter(r => !selected.has(r.id) && !progressBlock(r,s.mode))
  const over = selected.size + additions.length > 128
  function update(ids:string[], add:boolean) {
    for (const id of ids) if (add) selected.add(id); else selected.delete(id)
    change({...draft,progress:[...selected]})
  }
  return <section className="tphBox tphProgress">
    <div className="tphRow"><Hospital size={17}/><h2>进度解锁</h2>
      <small>{s.mode === '生涯' ? '建造和升级许可影响整个生涯槽位，员工仅限本院。' : '沙盒沿用建档时的解锁设置，仅支持员工升星。'}</small>
    </div>
    <div className="tphRow tphPills">
      {(Object.keys(categories) as ProgressRow['kind'][]).map(key =>
        (s.mode === '生涯' || key === 'rank') && <button key={key} aria-pressed={key === kind}
          onClick={() => {setKind(key);setSearch('');setFilter('all')}}>
          {categories[key]}<span>{s.progress?.filter(r => r.kind === key && !progressBlock(r,s.mode)).length} 可选</span>
        </button>)}
    </div>
    <p>{hints[kind]}</p>
    <div className="tphRow tphFilter">
      <GuildSearch value={search} hint={kind === 'rank' ? '员工、岗位或编号' : '房间、机器或编号'} update={setSearch}/>
      <select aria-label="进度状态" value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="all">全部状态</option><option value="ready">仅可选</option>
        <option value="done">已达成</option><option value="queued">待应用</option>
      </select>
      <small>显示 {visible.length}/{rows.length}</small>
      <button className="primary tphPush" disabled={!writable || !additions.length || over}
        onClick={() => update(additions.map(r => r.id),true)}><Plus size={15}/>加入筛选结果 · {additions.length}</button>
    </div>
    {over && <p className="tphWarn">每批最多 128 项进度，请缩小筛选范围或分批应用。</p>}
    {!visible.length && <p className="tphEmpty">{!rows.length ? '当前医院未返回此类可识别项目。' : '没有匹配项，请调整筛选。'}</p>}
    {visible.map(row => {
      const queued = selected.has(row.id)
      const reason = progressBlock(row,s.mode)
      return <div className="tphRow tphLine" key={row.id}>
        <div><b>{row.name}</b><small>{row.detail}</small></div>
        <span className="tphPush">{progressText(row)}</span>
        {reason ? <small>{reason}</small> :
          <button className="secondary" aria-pressed={queued} disabled={!writable || (!queued && selected.size >= 128)}
            onClick={() => update([row.id],!queued)}>{queued ? <Check size={14}/> : <Plus size={14}/>}{queued ? '已加入' : '加入'}</button>}
      </div>
    })}
  </section>
}

function Review({ view, apply }: { view:View; apply:()=>void }) {
  const {snapshot, draft, change, remove, busy, writable} = view
  const [expanded, expand] = useState(false)
  const [confirm, ask] = useState(false)
  const plan = preview(snapshot,draft)
  const total = Number(draft.kudosh!==undefined) + plan.assists.length + draft.training.length + Number(draft.balance !== undefined) + (draft.progress?.length ?? 0)
  const blocked = !writable || busy || !!plan.error || !plan.changed
  function queue(frozen:boolean) {
    return <div className="tphQueue">
      {draft.kudosh!==undefined && <div className="tphRow"><b>生涯 Kudosh · 同步增加累计记录</b>
        <span>{snapshot.kudosh} → {draft.kudosh}</span>
        {!frozen && <button onClick={()=>change({...draft,kudosh:undefined})}>撤销</button>}
      </div>}
      {draft.balance !== undefined && <div className="tphRow">
        <b>医院资金</b>
        <span className="tphMint tphPush">{format(snapshot.balance)} → {Number.isFinite(plan.balance) ? format(plan.balance) : '需核对'}</span>
        {!frozen && <button aria-label="撤销资金" onClick={() => change({...draft,balance:undefined})}><X size={16}/></button>}
      </div>}
      {plan.assists.map(({id,name,on})=><div className="tphRow" key={id}>
        <b>{name}</b><span className="tphMint tphPush">{on?'关 → 开':'开 → 关'} · 仅当前医院</span>
        {!frozen && <button aria-label={'撤销'+name} onClick={()=>change({...draft,
          assists:toggleAssist(snapshot.assists!,draft.assists,id)})}><X size={16}/></button>}
      </div>)}
      {plan.progress.map(row => <div className="tphRow" key={row.id}>
        <div><b>{categories[row.kind]} · {row.name}</b><small>{row.detail}</small></div>
        <span className="tphMint tphPush">{progressText(row)}</span>
        {!frozen && <button aria-label={'撤销' + row.name} onClick={() => change({...draft,
          progress:draft.progress?.filter(id => id !== row.id)})}><X size={16}/></button>}
      </div>)}
      {plan.lines.map(({staff,course,reason,status,order}) => <div className="tphRow" key={order.staff}>
        <div><b>{staff ? person(staff) + ' · ' + staff.role : '未找到员工'}</b>
          <small className={status === 'ready' ? '' : 'tphWarn'}>{reason}</small></div>
        <span className="tphMint tphPush">+ {course?.name || order.course}</span>
        {!frozen && <button aria-label={'撤销' + (staff ? person(staff) : order.staff)} onClick={() => remove(order.staff)}>
          <X size={16}/></button>}
      </div>)}
    </div>
  }
  if (!total) return null
  return <>
    <div className="review tphReview">
      {expanded && queue(false)}
      {plan.error && <p className="tphWarn" role="alert">{plan.error}</p>}
      <div className="tphRow">
        <button className="tphToggle" aria-expanded={expanded} onClick={() => expand(!expanded)}>
          <ChevronDown size={15}/>待应用 {total} 项
        </button>
        <small>{[plan.assists.length && "局内辅助 "+plan.assists.length+" 项",plan.progress.length && '进度 ' + plan.progress.length + ' 项',
          draft.training.length && '培训 ' + draft.training.length + ' 人', draft.balance !== undefined && '修改资金'].filter(Boolean).join(' · ')}</small>
        <button className="refresh tphPush" disabled={busy} onClick={() => {change({training:[]});expand(false)}}>清空</button>
        <button className="primary" disabled={blocked} onClick={() => ask(true)}>
          {busy && <LoaderCircle className="spin" size={15}/>}预览并应用
        </button>
      </div>
    </div>
    {confirm && <GuildDialog title="确认本次修改" busy={busy} close={() => ask(false)}>
      <p>{snapshot.hospital} · {snapshot.mode} · {snapshot.slot}　共 {total} 项</p>
      {queue(true)}
      {plan.progress.some(r => r.kind !== 'rank') && <p className="tphWarn">建造和升级许可会影响该生涯槽位内所有医院，不会自动建造、施工或完成科研。</p>}
      {plan.progress.some(r => r.kind === 'rank') && <p className="tphWarn">所选员工将升至最高星级，当前等级经验归零，薪资不变。</p>}
      <p>{!!draft.training.length && '培训会直接新增资质，每人占用一个空槽。保留已有资质和工作安排。'}自动备份对应整个槽位上次存盘的进度。局内开关只在当前医院有效，其他修改请在游戏内保存。</p>
      <div className="tphRow tphDialogActions">
        <button className="secondary" autoFocus disabled={busy} onClick={() => ask(false)}>返回修改</button>
        <button className="primary" disabled={blocked} onClick={() => {ask(false);apply()}}>确认应用</button>
      </div>
    </GuildDialog>}
  </>
}

export function HospitalWorkspace(props:Editor & { tab:number; children:ReactNode; apply:()=>void }) {
  const {snapshot,draft,tab,change,apply,children,busy} = props
  const courses = useMemo(() => new Map(snapshot.courses.map(c => [c.id,c])),[snapshot])
  const staff = useMemo(() => new Map(snapshot.staff.map(s => [s.id,s])),[snapshot])
  const pending = new Map(draft.training.map(o => [o.staff,o.course]))
  const view:View = {
    ...props, courses, staff, pending,
    writable:props.writable && !busy,
    add(orders) {
      const additions = orders.filter(order => !pending.has(order.staff))
      if (additions.length) change({...draft, training:[...draft.training,...additions]})
    },
    remove(id) { change({...draft,training:draft.training.filter(order => order.staff !== id)}) },
  }
  return <>
    <fieldset disabled={busy}>
      <div hidden={tab !== 0}><StaffView view={view}/></div>
      {tab === 1 && <TeamView view={view}/>}
      {tab === 2 && <Overview view={view}/>}
      {tab === 3 && <Progress view={view}/>}
      {tab === 4 && children}
    </fieldset>
    <Review view={view} apply={apply}/>
  </>
}
