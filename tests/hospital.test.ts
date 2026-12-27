import assert from 'node:assert/strict'
import test from 'node:test'
import type { Course, Employee, HospitalSnapshot, Ward } from '../shared/hospital'
import { advancedTraining, eligibility, preview, teams } from '../shared/hospitalRules'

const course = (key: string, name: string, role = '医生', requires: string[] = []): Course => ({
  id:'Qualification/' + key + '_Name', name, roles:[role], requires, locked:'', effect:'',
})
const gp = course('Doctor_GeneralPractice_1','全科')
const gp2 = course('Doctor_GeneralPractice_2','全科 II','医生',[gp.id])
const diagnosis = course('Doctor_Diagnosis_1','诊断')
diagnosis.roles.push('护士')
const treatment = course('Doctor_Treatment_1','治疗')
treatment.roles.push('护士')
const pharmacy = course('Nurse_Pharmacy_1','药房管理','护士')
const surgery = course('Doctor_Surgery_1','外科','医生')
const service = course('Assistant_Service_1','客户服务','助理')
const maintenance = course('Janitor_Maintenance_1','维护','勤杂工')
const mechanic = course('Janitor_Mechanics_1','机械学','勤杂工')
const courses = [gp,gp2,diagnosis,treatment,pharmacy,surgery,service,maintenance,mechanic]

function member(id: string, overrides: Partial<Employee> = {}): Employee {
  const role = overrides.role ?? '医生'
  return {
    id,name:'同名',role,rank:2,capacity:2,free:2,skills:[],department:'',status:'空闲',blocked:'',
    eligible:courses.filter(c => c.roles.includes(role)).map(c => c.id), ...overrides,
  }
}
const ward = (type: string, role: string, count = 1, course = ''): Ward =>
  ({ type,name:type,roles:[role],count,course })
const hospital = (staff: Employee[], wards: Ward[] = []): HospitalSnapshot => ({
  token:'test',hospital:'医院',slot:'1',mode:'测试',balance:200,paused:true,reputation:70,blocked:'',staff,courses,wards,
})
const train = (staff:string, c:Course) => ({staff,course:c.id})

test('mixed cohort preview distinguishes same-name staff and requires an explicit eligible-only selection', () => {
  const s = hospital([
    member('a',{skills:[gp.id],free:1}),
    member('b',{skills:[diagnosis.id,treatment.id],free:0}),
    member('c'),
  ])
  const training = s.staff.map(e=>train(e.id,gp2))
  const before = structuredClone(s)
  const result = preview(s,{training})
  assert.deepEqual(result.lines.map(line=>line.status),['ready','full','prerequisite'])
  assert.match(result.lines[2].reason,/全科/)
  assert.match(result.error,/培训槽/)
  assert.deepEqual(result.ready.map(line=>line.order.staff),['a'])
  const eligible = preview(s,{training:result.ready.map(line=>line.order)})
  assert.equal(eligible.error,'')
  assert(eligible.changed)
  assert.deepEqual(s,before)
})

test('game eligibility and role, activity and unlock locks are authoritative', () => {
  const staff = member('a')
  assert.equal(eligibility(staff,pharmacy).status,'role')
  assert.equal(eligibility({...staff,skills:[gp.id]},gp).status,'owned')
  assert.equal(eligibility({...staff,blocked:'正在培训'},gp).status,'busy')
  assert.equal(eligibility({...staff,eligible:[]},gp).status,'locked')
  assert.equal(eligibility(staff,{...gp,locked:'未解锁'}).status,'locked')
  const alternate = {...gp2,requires:[gp.id,diagnosis.id]}
  assert.equal(eligibility({...staff,skills:[diagnosis.id]},alternate).status,'ready')
  assert.equal(eligibility({...staff,skills:[diagnosis.id],eligible:[]},alternate).status,'locked')
})

test('a stale target, duplicated person, excessive cohort or unpaused level cannot apply', () => {
  const s = hospital(Array.from({length:129},(_,i)=>member(String(i))))
  const all = s.staff.map(e=>train(e.id,gp))
  for (const training of [
    [train('missing',gp)], [{staff:'1',course:'missing'}],
    [train('1',gp),train('1',diagnosis)], [train('1',gp),train('1',gp2)], all,
  ]) assert.ok(preview(s,{training}).error)
  assert.equal(preview(s,{training:all.slice(0,128)}).error,'')
  for (const blocked of [{...s,paused:false},{...s,blocked:'医院切换中'}]) {
    const result = preview(blocked,{ training:[all[0]], balance:999 })
    assert.ok(result.error)
    assert.equal(result.ready.length,0)
  }
  assert.equal(preview(s,{training:[],balance:s.balance}).changed,false)
  for (const balance of [-1,1.5,NaN,100000000]) assert.ok(preview(s,{training:[],balance}).error)
  for (const balance of [0,99999999]) assert.equal(preview(s,{training:[],balance}).error,'')
})

test('diagnosis staffing uses matching departments, current specialists and draft orders once', () => {
  const s = hospital([
    member('a'),member('b',{department:'GPOffice'}),member('c',{skills:[gp.id],free:0}),
    member('d',{role:'护士'}),member('e',{role:'护士',blocked:'培训中'}),
  ],[ward('GPOffice','医生',2),ward('GeneralDiagnosis','护士',2),ward('XRay','医生')])
  const plan = teams(s)[0]
  assert.deepEqual(plan.items.map(i=>[i.covered,i.gap]),[[1,1],[0,2],[0,1]])
  assert.deepEqual(plan.orders,[train('b',gp),train('d',diagnosis),train('a',diagnosis)])
  const pending = teams(s,{training:plan.orders})[0]
  assert.equal(pending.orders.length,0)
  assert.deepEqual(pending.items.map(i=>i.gap),[0,1,0])
  const alternative = teams(s,{training:[train('b',treatment)]})[0]
  assert( alternative.orders.every(o=>o.staff!=='b') )
  assert.equal(new Set(alternative.orders.map(o=>o.staff)).size,alternative.orders.length)
})

test('treatment honors mandatory specializations and never substitutes unverified or locked courses', () => {
  const s = hospital([member('a'),member('b',{role:'护士'}),member('c')],[
    ward('OperatingTheater','医生',1,surgery.id),ward('Pharmacy','护士'),ward('LightHeaded','医生'),
    ward('UnverifiedClinic','医生'),
  ])
  const plan = teams(s)[1]
  assert.deepEqual(plan.orders,[train('a',surgery),train('b',pharmacy),train('c',treatment)])
  const locked = teams({...s,courses:courses.map(c=>c===surgery?{...c,locked:'外科锁定'}:c)})[1]
  assert.equal(locked.items[0].orders.length,0)
  assert.match(locked.items[0].note,/外科锁定/)
  assert.equal(teams({...s,courses:[]})[1].orders.length,0)
  assert.equal(teams({...s,paused:false})[1].orders.length,0)
})

test('maintenance prioritizes repairs, separates upgrades and counts reception specialists', () => {
  const janitor = member('a',{role:'勤杂工'})
  const solo = hospital([janitor])
  assert.deepEqual(teams(solo)[2].orders,[train('a',maintenance)])
  const s = hospital([
    janitor,member('b',{role:'勤杂工'}),member('c',{role:'助理',skills:[service.id]}),member('d',{role:'助理'}),
  ],[ward('Reception','助理',2)])
  assert.deepEqual(teams(s)[2].orders,[train('a',maintenance),train('b',mechanic),train('d',service)])
  const fresh = teams(hospital([]))
  assert(fresh.every(t=>!t.orders.length))
  assert.equal(fresh[2].items[0].gap,1)
})

test('an alternate role is one job and cannot consume the only specialist needed elsewhere', () => {
  const s = hospital([member('a'),member('b',{role:'护士'})],[
    {...ward('GeneralDiagnosis','医生'),roles:['医生','护士']},ward('GPOffice','医生'),
  ])
  const plan = teams(s)[0]
  assert.equal(plan.items.length,2)
  assert.deepEqual(plan.orders,[train('b',diagnosis),train('a',gp)])
  const covered = teams(s,{training:plan.orders})[0]
  assert(covered.items.every(i=>i.gap===0))
  assert.equal(covered.orders.length,0)
})

function career(): HospitalSnapshot {
  return {...hospital([member('a')]),mode:'生涯',progress:[
    {id:'room/Ward',kind:'room',name:'病房',detail:'建造许可',current:0,max:1,blocked:''},
    {id:'machine/Scanner',kind:'machine',name:'扫描仪',detail:'检查室',current:2,max:3,blocked:''},
    {id:'rank/a',kind:'rank',name:'同名',detail:'医生 · #a',current:2,max:5,blocked:''},
    {id:'rank/b',kind:'rank',name:'同名',detail:'医生 · #b',current:4,max:5,blocked:'正在接诊'},
    {id:'room/GP',kind:'room',name:'全科',detail:'建造许可',current:1,max:1,blocked:''},
  ]}
}

test('career progress can be previewed alone or with training and money without mutating the snapshot',()=>{
  const s = career()
  const before = structuredClone(s)
  const progress = ['rank/a','room/Ward','machine/Scanner']
  const p = preview(s,{training:[],progress})
  assert.equal(p.error,'')
  assert(p.changed)
  assert.deepEqual(p.progress.map(r=>[r.id,r.current,r.max]),
    [['rank/a',2,5],['room/Ward',0,1],['machine/Scanner',2,3]])
  const combined = preview(s,{training:[train('a',gp)],progress,balance:400})
  assert.equal(combined.error,'')
  assert.equal(combined.ready.length,1)
  assert.equal(combined.balance,400)
  assert.deepEqual(s,before)
  s.staff[0].free = 0
  assert.match(preview(s,{training:[train('a',gp)],progress}).error,/空余培训槽/)
})

test('progress rejects mixed unavailable entries, duplicate or stale IDs, caps and unsafe sessions',()=>{
  const s = career()
  const check = (progress:string[],snapshot=s) => preview(snapshot,{training:[],balance:500,progress}).error
  assert.match(check(['room/Ward','rank/b']),/正在接诊/)
  assert.match(check(['room/Ward','room/Ward']),/重复/)
  assert.match(check(Array(129).fill('rank/a')),/128/)
  assert.match(check(['room/GP']),/已解锁/)
  assert.match(check(['rank/missing']),/刷新/)
  assert.match(check(['rank/a'],{...s,progress:undefined}),/刷新/)
  assert.match(check(['machine/Scanner'],{...s,paused:false}),/暂停/)
  assert.match(check(['room/Ward'],{...s,mode:'沙盒'}),/仅生涯/)
  assert.equal(check(['rank/a'],{...s,mode:'沙盒'}),'')
  assert.match(check(['rank/a'],{...s,blocked:'保存中'}),/保存中/)
  s.progress![2].max=6
  assert.match(check(['rank/a']),/异常/)
  s.progress!.push({...s.progress![0]})
  assert.match(check(['room/Ward']),/刷新/)
})

test('promotion opens the next specialization, never a second course in one submission', () => {
  const base = {skills:[gp.id],free:1}
  const s = hospital([
    member('ready',base),member('busy',{...base,blocked:'培训中'}),
    member('booked',base),member('full',{...base,capacity:1}),
    member('other',{...base,skills:[diagnosis.id]}),member('locked',{...base,eligible:[]}),
  ])
  const draft = {training:[train('booked',gp2)]}
  assert.deepEqual(advancedTraining(s,draft),[train('ready',gp2)])
  assert.deepEqual(advancedTraining(s,{training:[...draft.training,train('ready',gp2)]}),[])
  assert.deepEqual(advancedTraining({...s,paused:false},draft),[])
  const other = course('Doctor_Diagnosis_2','诊断 II','医生',[diagnosis.id])
  s.courses.push(other)
  s.staff[0] = member('ready',{skills:[gp.id,diagnosis.id],capacity:5,free:3,eligible:[other.id,gp2.id]})
  assert.deepEqual(advancedTraining(s,draft),[])
  s.courses.push(course('Doctor_GeneralPractice_3','全科 III','医生',[gp2.id]))
  s.staff[0].skills.push(gp2.id)
  s.staff[0].eligible.push(s.courses.at(-1)!.id)
  assert.deepEqual(advancedTraining(s,draft),[train('ready',s.courses.at(-1)!)])
})

test('hospital assists require a paused snapshot, support deactivation and reject duplicate or farm options',()=>{
  const s={...hospital([]),assists:['health']}
  const change={training:[],assists:['energy','morale','health','mood','meals','toilet','hygiene']}
  const plan=preview(s,change)
  assert.equal(plan.assists.length,6)
  assert.ok(plan.changed && !plan.error)
  assert.ok(preview({...s,paused:false},change).error)
  assert.ok(preview(hospital([]),change).error)
  assert.ok(preview(s,{training:[],assists:[]}).changed)
  for(const assists of [['energy','energy'],['clock'],['__proto__']])assert.ok(preview(s,{training:[],assists}).error)
})

test('Kudosh is career-only, increase-only and isolated from hospital edits',()=>{
  const s={...hospital([]),mode:'生涯',kudosh:600,treatmentHooks:true,assists:[]}
  const top={training:[],kudosh:1000}
  assert.ok(preview(s,top).changed && !preview(s,top).error)
  for(const kudosh of [600,500,600.5,10000000])assert.ok(preview(s,{...top,kudosh}).error)
  for(const mode of ['沙盒',''])assert.ok(preview({...s,mode},top).error)
  assert.ok(preview(s,{...top,balance:10}).error)
  assert.ok(preview(s,{...top,assists:[]}).error)
  const options={training:[],assists:['cure','diagnosis','maintenance','upgrade']}
  assert.equal(preview(s,options).assists.length,4)
  assert.ok(preview({...s,treatmentHooks:false},options).error)
  assert.ok(preview({...s,treatmentHooks:undefined},options).error)
})
