import { assistPlan, hospitalAssists } from './assists'
import type { Course, Employee, HospitalDraft, HospitalSnapshot, ProgressRow, Training, Ward } from './hospital'

export const statusLabel = {
  ready: '可培养', owned: '已掌握', full: '无空位', prerequisite: '缺前置',
  busy: '暂时忙碌', role: '岗位不符', locked: '未开放', invalid: '需核对',
}
export type TrainingStatus = keyof typeof statusLabel
type Verdict = { status: TrainingStatus; reason: string }
export interface TrainingLine extends Verdict {
  staff?: Employee
  course?: Course
  order: Training
}

export function eligibility(staff: Employee, course: Course, courses: Course[] = []): Verdict {
  if (staff.skills.includes(course.id)) return { status: 'owned', reason: '已掌握这项资格。' }
  if (!course.roles.includes(staff.role)) return { status: 'role', reason: '当前岗位不能学习这门课程。' }
  if (!Number.isInteger(staff.free) || staff.free < 1 || staff.skills.length >= staff.capacity)
    return { status: 'full', reason: '没有空余培训槽，请先在游戏中晋升或换人。' }
  if (staff.blocked) return { status: 'busy', reason: staff.blocked }
  if (course.locked) return { status: 'locked', reason: course.locked }
  // TH20 accepts any one of RequiredQualifications. Only completed courses count.
  if (course.requires.length && !course.requires.some(id => staff.skills.includes(id))) {
    const names = course.requires.map(id => courses.find(c => c.id === id)?.name ?? id)
    return { status: 'prerequisite', reason: '需先学会' + names.join('或') + '。' }
  }
  if (!staff.eligible.includes(course.id))
    return { status: 'locked', reason: '当前游戏未将此课程列为可学项目。' }
  return { status: 'ready', reason: '占用 1 个培训槽，学完还剩 ' + (staff.free - 1) + ' 个。' }
}

const block = (s: HospitalSnapshot) => s.blocked || (s.paused ? '' : '请先在医院内暂停游戏并刷新。')

export function progressBlock(row: ProgressRow, mode: string) {
  if (!['room','machine','rank'].includes(row.kind) || !row.id.startsWith(row.kind + '/') ||
      !Number.isSafeInteger(row.current) || !Number.isSafeInteger(row.max) || row.max < 1 ||
      row.current < (row.kind === 'room' ? 0 : 1) || row.current > row.max ||
      (row.kind === 'room' && row.max !== 1) || (row.kind === 'rank' && row.max > 5))
    return '进度定义异常，请刷新。'
  if (row.kind !== 'rank' && mode !== '生涯') return '仅生涯模式可修改建造与升级许可。'
  if (row.current === row.max) return row.kind === 'room' ? '已解锁' : '已达上限'
  return row.blocked
}

export function hospitalOptions(s:HospitalSnapshot) {
  return Object.fromEntries(Object.entries(hospitalAssists).filter(([id])=>
    id==='maintenance' ? s.treatmentHooks!==undefined : !['cure','diagnosis','upgrade'].includes(id) || s.treatmentHooks))
}

export function preview(s: HospitalSnapshot, draft: HospitalDraft) {
  const balance = draft.balance === undefined ? s.balance : draft.balance
  let error = block(s)
  if (!Array.isArray(draft.training)) error ||= '培训清单格式有误。'
  else if (draft.training.length > 128) error ||= '每批最多培养 128 人。'
  if (draft.balance !== undefined && (!Number.isSafeInteger(balance) || balance < 0 || balance > 99999999))
    error ||= '医院资金须为 0 到 99,999,999 的整数。'

  const rows = Array.isArray(draft.training) ? draft.training : []
  const selected = new Set<string>()
  const duplicate = new Set<string>()
  for (const row of rows) {
    if (selected.has(row?.staff)) duplicate.add(row?.staff)
    selected.add(row?.staff)
  }
  const lines: TrainingLine[] = rows.map(order => {
    const staff = s.staff.find(e => e.id === order?.staff)
    const course = s.courses.find(c => c.id === order?.course)
    const line = { staff, course, order }
    if (!staff || !course) return { ...line, status:'invalid', reason:'员工或课程已变化，请刷新。' }
    if (duplicate.has(staff.id)) return { ...line, status:'invalid', reason:'每批每人只能新增一项资格。' }
    const verdict = eligibility(staff, course, s.courses)
    if (block(s) && verdict.status === 'ready') return { ...line, status:'locked', reason:block(s) }
    return { ...line, ...verdict }
  })
  const ready = lines.filter(line => line.status === 'ready')
  const invalid = lines.find(line => line.status !== 'ready')
  if (invalid) error ||= (invalid.staff ? invalid.staff.name + ' · ' : '') + invalid.reason
  const progress: ProgressRow[] = []
  if (draft.progress !== undefined) {
    if (!Array.isArray(draft.progress) || draft.progress.length > 128)
      error ||= '每批最多选择 128 项进度。'
    else if (new Set(draft.progress).size !== draft.progress.length) error ||= '进度清单含重复项目。'
    else for (const id of draft.progress) {
      const matches = s.progress?.filter(row => row.id === id)
      if (!matches || matches.length !== 1) { error ||= '进度项目已变化，请刷新。'; continue }
      const item = matches[0]
      const reason = progressBlock(item, s.mode)
      if (reason) error ||= item.name + ' · ' + reason
      progress.push(item)
    }
  }
  if (draft.kudosh !== undefined) {
    if (s.mode!=='生涯' || s.kudosh===undefined || s.kudosh<0 || !Number.isSafeInteger(draft.kudosh) ||
        draft.kudosh<=s.kudosh || draft.kudosh>9999999) error ||= 'Kudosh 只可增加至 9,999,999 以内的整数。'
    if (draft.assists!==undefined || rows.length || progress.length || draft.balance!==undefined)
      error ||= 'Kudosh 影响整个生涯，请单独提交。'
  }
  const assists = assistPlan(hospitalOptions(s), s.assists, draft.assists)
  error ||= assists.error
  return { assists:assists.changes, lines, ready, progress, error, changed: draft.kudosh !== undefined || assists.changes.length > 0 || ready.length > 0 || balance !== s.balance || progress.length > 0, balance }
}

export interface TeamItem {
  label: string
  target: number
  covered: number
  gap: number
  note: string
  orders: Training[]
}
export interface HospitalTeam {
  id: 'diagnosis' | 'treatment' | 'maintenance'
  title: string
  reason: string
  tradeoff: string
  advice: string[]
  items: TeamItem[]
  orders: Training[]
}

type Group = HospitalTeam['id']
interface Need {
  label: string
  department: string
  target: number
  options: {role: string; course: string}[]
}

const diagnosisRooms = new Set(['GeneralDiagnosis', 'Cardiography', 'FluidAnalysis', 'XRay', 'MRIScanner'])
const clinics = new Set([
  'ClinicCubism', 'Chromatherapy', 'LightHeaded', 'MummyClinic', 'ElectricShockClinic', 'ClownClinic',
  'PandemicClinic', 'AnimalMagnetismClinic', 'TurtleHeadClinic', 'ClinicVI10', 'InjectionRoom',
  'Pharmacy', 'OperatingTheater', 'FractureWard', 'DNAAnalysis', 'Ward', 'Psychiatry',
])

// Use the game's internal room and course terms, never infer a writable ID
// from a translated label. An explicit qualification takes priority.
function courseFor(ward: Ward, role: string) {
  const type = ward.type
  if (ward.course) return ward.course
  if (role === '医生' && type === 'GPOffice') return 'Qualification/Doctor_GeneralPractice_1_Name'
  // Build 20226401 shares the Doctor diagnosis and treatment IDs with nurses.
  if (role === '护士') {
    if (type === 'Ward' || type === 'FractureWard') return 'Qualification/Nurse_WardManagement_1_Name'
    if (type === 'Pharmacy') return 'Qualification/Nurse_Pharmacy_1_Name'
    if (type === 'InjectionRoom') return 'Qualification/Nurse_Injections_1_Name'
  }
  if (type && diagnosisRooms.has(type)) return 'Qualification/Doctor_Diagnosis_1_Name'
  return 'Qualification/Doctor_Treatment_1_Name'
}

function needs(s: HospitalSnapshot) {
  const groups: Record<Group, Need[]> = { diagnosis:[], treatment:[], maintenance:[] }
  let desks = 0
  for (const w of s.wards) {
    if (!w.type || w.count < 1) continue
    if (w.type === 'Reception') desks += w.count
    const group = w.type === 'GPOffice' || diagnosisRooms.has(w.type) ? 'diagnosis'
      : clinics.has(w.type) ? 'treatment' : undefined
    if (!group) continue
    // A single job can be covered by either of two roles. A second
    // mandatory position in the same department has its own Ward row.
    const roles = w.roles.filter(role => role === '医生' || role === '护士')
    if (roles.length) groups[group].push({
      department:w.name, label:w.name + ' · ' + roles.join('或'), target:w.count,
      options:roles.map(role => ({role, course:courseFor(w,role)})),
    })
  }
  groups.maintenance.push({
    department:'', label:'日常维修', target:1, options:[{role:'勤杂工',course:'Qualification/Janitor_Maintenance_1_Name'}],
  })
  if (s.staff.filter(e => e.role === '勤杂工').length > 1)
    groups.maintenance.push({
      department:'', label:'机器升级', target:1, options:[{role:'勤杂工',course:'Qualification/Janitor_Mechanics_1_Name'}],
    })
  if (desks || s.staff.some(e => e.role === '助理'))
    groups.maintenance.push({
      department:'', label:'接待服务', target:Math.max(1,desks), options:[{role:'助理',course:'Qualification/Assistant_Service_1_Name'}],
    })
  return groups
}

function plan(s: HospitalSnapshot, goals: Need[], draft: HospitalDraft): TeamItem[] {
  // Count existing specialists before recommending new training. A person
  // covers at most one position within a plan, including unsaved selections.
  const used = new Set<string>()
  const reserved = new Set(draft.training.map(order => order.staff))
  const planned = new Map(preview(s,draft).ready.map(line => [line.order.staff,line.order.course]))
  let remaining = Math.max(0,128 - draft.training.length)
  const courses = new Map(s.courses.map(c => [c.id,c]))
  const staff = s.staff.filter(e => e.status !== '离职' && e.blocked !== '员工已离职或正在离院')
  const choose = (goal: Need, count: number, accepts: (e:Employee, id:string) => boolean) => {
    const selected: { order: Training; score: number }[] = []
    if (!count) return []
    for (const e of staff) {
      const option = goal.options.find(o => o.role === e.role)
      if (!option || used.has(e.id) || !accepts(e,option.course)) continue
      const score = Number(!!goal.department && e.department === goal.department) * 100
        + Number(!e.department || e.department === '未分配') * 10 + e.free
      selected.push({ order:{staff:e.id,course:option.course},score })
    }
    const orders = selected.sort((a,b) => b.score-a.score || a.order.staff.localeCompare(b.order.staff))
      .slice(0,count).map(p => p.order)
    for (const order of orders) used.add(order.staff)
    return orders
  }

  // Cover single-role positions first so a flexible position doesn't
  // consume the only doctor when a nurse could cover it too.
  const ranked = [...goals].sort((a,b) => a.options.length - b.options.length)
  const coverage = new Map(ranked.map(goal => {
    const existing = choose(goal,goal.target,(e,id) => e.skills.includes(id))
    const pending = choose(goal,goal.target - existing.length,(e,id) => planned.get(e.id) === id)
    return [goal,{existing,pending}]
  }))
  const items = new Map<Need,TeamItem>()
  for (const goal of ranked) {
    const {existing,pending} = coverage.get(goal)!
    const {label,target} = goal
    const covered = existing.length + pending.length
    const gap = target - covered
    const options = goal.options.flatMap(o => {
      const c = courses.get(o.course)
      return c?.roles.includes(o.role) ? [c] : []
    })
    const names = [...new Set(options.map(c => c.name))]
    const tips = [names.join('或') || '本院暂无对应课程']
    if (pending.length) tips.push('含已选 ' + pending.length + ' 人')
    const orders = block(s) ? [] : choose(goal, Math.min(gap,remaining), (e,id) => {
      const c = courses.get(id)
      return !!c && !reserved.has(e.id) && eligibility(e,c).status === 'ready'
    })
    remaining -= orders.length
    if (gap > orders.length) {
      if (block(s)) tips.push(block(s))
      else if (!remaining) tips.push('本批已满，可分批处理')
      else if (options.length && options.every(c => c.locked)) tips.push(options[0].locked)
      else tips.push('仍缺 ' + (gap-orders.length) + ' 人，可招聘相应专才或先培养前置资格')
    }
    items.set(goal,{label,target,covered,gap,note:tips.join(' · '),orders})
  }
  return goals.map(g => items.get(g)!)
}

// Follow a learned qualification's own numbered series. Never spend
// a slot choosing between equally advanced specialties for the player.
export function advancedTraining(s: HospitalSnapshot, draft: HospitalDraft): Training[] {
  if (block(s)) return []
  const reserved = new Set(draft.training.map(order=>order.staff))
  const orders: Training[] = []
  for (const e of s.staff) {
    if (orders.length + draft.training.length >= 128) break
    if (reserved.has(e.id) || e.status === '离职' || e.blocked || !e.free) continue
    const options = s.courses.flatMap(course => {
      const match = /^(.*_)([1-9]\d*)_Name$/.exec(course.id)
      if (!match || !course.requires.length) return []
      const tier = Number(match[2])
      const previous = match[1]+(tier-1)+'_Name'
      if (tier<2 || !course.requires.includes(previous) || !e.skills.includes(previous) ||
          eligibility(e,course).status!=='ready') return []
      return [{course:course.id,tier}]
    }).sort((a,b)=>b.tier-a.tier)
    if (!options.length || options[0].tier===options[1]?.tier) continue
    reserved.add(e.id)
    orders.push({staff:e.id,course:options[0].course})
  }
  return orders
}

export function teams(s: HospitalSnapshot, draft: HospitalDraft = {training:[]}): HospitalTeam[] {
  const goals = needs(s)
  function group(id: Group, title: string, reason: string, tradeoff: string, advice: string[]): HospitalTeam {
    const items = plan(s,goals[id],draft)
    if (!items.length) advice.push('尚未识别对应科室。建成开放后刷新，或到员工名单手动选课。')
    return { id,title,reason,tradeoff,advice,items,orders:items.flatMap(item => item.orders) }
  }
  return [
    group('diagnosis','诊断组','优先为全科和检查科室配备相应专才，减少重复问诊。',
      '全科优先学全科专精，其他检查优先学诊断。课程会占用培训槽。',
      ['每间已识别诊室按每个所需岗位一名专才估算。','已覆盖人数含草稿，仅代表资格储备，排班需另行安排。']),
    group('treatment','治疗组','按治疗科室补齐所需专科资格，再考虑通用治疗能力。',
      '病房管理可兼顾诊断与治疗。若人手有限，优先照顾排队较长的科室。',
      ['每间已识别治疗室按每个所需岗位一名专才估算。','已覆盖人数含草稿，不会调走其他岗位员工或自动安排工作。']),
    group('maintenance','后勤组','先保日常维修，有两名以上勤杂工再分出机器升级专员。',
      '维修加快修理，机械学负责升级。只有一名勤杂工时优先维修。',
      ['维修和升级各建议一位专员。接待按识别到的接待室数估算，有助理时至少一位。','已覆盖人数含草稿，实际排班请在游戏内调整。']),
  ]
}
