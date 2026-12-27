import assert from 'node:assert/strict'
import test from 'node:test'
import type { FarmDraft, FarmSnapshot, Order, Product, Season, Slot } from '../shared/farm'
import { hints, kits, rodUpgrade, preview, qualityLabel } from '../shared/farmRules'

const seeds = '(O)472', potato = '(O)192', bobber = '(O)694'
const product = (id: string, name: string, maxStack = 999, quality = false): Product => ({
  id, name, quality, maxStack, category: '', source: '', description: '', seasons: [],
})
function farm(...slots: Slot[]): FarmSnapshot {
  return {
    farm: '绿野', player: '小星', token: 'a', day: 2, year: 1, season: 'spring',
    capacity: 12, money: 500, health: 80, maxHealth: 100, stamina: 40, maxStamina: 270, slots,
    skills: [{name:'采矿', level:1}],
    catalog: [product(seeds,'防风草种子'), product(potato, '土豆', 999, true), product(bobber, '陷阱浮标', 1)],
  }
}
const slot = (index: number, id: string, count: number, quality = 0, room = 999 - count): Slot =>
  ({ index, id, name: id, count, quality, room })
const order = (id: string, count: number, quality = 0, mode: Order['mode'] = 'target'): Order =>
  ({ id, count, quality, mode })

test('seed targets only top up the selected backpack and repeated previews do not mutate it', () => {
  const a = farm(slot(4, seeds, 12))
  const target = kits(a)[0].items.find(i => i.order.id === seeds)!.order
  const draft = { orders: [target] }
  const before = structuredClone(a)
  for (let i = 0; i < 2; i++) {
    const plan = preview(a, draft)
    assert.equal(plan.error, '')
    assert.equal(plan.lines[0].owned, 12)
    assert.equal(plan.delta, 18)
    assert.equal(plan.lines[0].merge, 18)
    assert.equal(plan.slots, 0)
  }
  assert.deepEqual(a, before)
  const b = { ...farm(), farm: '绿野', token: 'b' }
  assert.equal(preview(b, draft).delta, 30)
  for (const count of [30, 36]) {
    const done = preview(farm(slot(4, seeds, count)), draft)
    assert.equal(done.delta, 0)
    assert.equal(done.changed, false)
    assert.equal(done.error, '')
  }
})

test('different qualities and non-mergeable stacks are counted independently', () => {
  const a = farm(slot(1, potato, 998, 2), slot(2, potato, 112, 2, 0), slot(3, potato, 3, 4))
  const plan = preview(a, { orders: [order(potato, 1113, 2), order(potato, 2, 4, 'add'), order(potato, 5)] })
  assert.equal(plan.error, '')
  assert.deepEqual(plan.lines.map(l => [l.owned, l.delta, l.merge, l.slots]), [
    [1110, 3, 1, 1], [3, 2, 2, 0], [0, 5, 0, 1],
  ])
  assert.equal(plan.delta, 10)
  assert.equal(plan.slots, 2)
  assert.equal(qualityLabel(4), '铱星')
})

test('capacity is shared by the entire order including overflow and non-stackable equipment', () => {
  const a = farm(slot(0, seeds, 998))
  a.capacity = 3
  assert.equal(preview(a, { orders: [order(seeds, 1999, 0, 'add')] }).error, '')
  const plan = preview(a, { orders: [order(seeds, 1000), order(bobber, 2)] })
  assert.equal(plan.free, 2)
  assert.equal(plan.slots, 3)
  assert.match(plan.error, /陷阱浮标.*缺 1 格/)
  a.capacity = 1
  assert.equal(preview(a, { orders: [order(seeds, 999)] }).error, '')
  assert.match(preview(a, { orders: [order(seeds, 1000)] }).error, /缺 1 格/)
})

test('draft validation rejects ambiguous, unsupported and out-of-range entries before submitting', () => {
  const a = farm()
  for (const orders of [
    [order(seeds, 1), order(seeds, 2, 0, 'add')],
    [order(seeds, 8, 2)], [order(potato, 5, 3)], [order('(O)unknown', 1)],
    [order(seeds, 0)], [order(seeds, 1.5)], [order(seeds, 10000)], [order(seeds, NaN)],
    Array.from({length:37}, () => order(seeds, 3)),
  ]) assert.ok(preview(a, { orders }).error)
  for (const money of [-1, NaN, 2.7, 100000000]) assert.ok(preview(a, { orders: [], money }).error)
  for (const money of [0, 99999999]) {
    const plan = preview(a, { orders: [], money })
    assert.equal(plan.error, '')
    assert.equal(plan.money, money)
    assert.equal(plan.changed, true)
  }
  assert.equal(preview(a, { orders: [], money: a.money }).changed, false)
  const restore: FarmDraft = { orders: [], heal: true, energy: true }
  assert.equal(preview(a, restore).changed, true)
  assert.equal(preview({ ...a, stamina: a.maxStamina, health: a.maxHealth }, restore).changed, false)
})

test('seed kits rotate at season boundaries and allow only crops with harvest time remaining', () => {
  function crops(season: Season, day: number) {
    return kits({ ...farm(), season, day })[0].items.map(i => i.order.id)
  }
  assert.deepEqual(crops('spring', 24), [seeds])
  assert.deepEqual(crops('spring', 25), crops('summer', 1))
  assert.match(kits({ ...farm(), day: 28 })[0].stage, /夏季再种/)
  assert.deepEqual(crops('summer', 28), ['(O)483'])
  assert.match(kits({ ...farm(), season:'summer', day:28 })[0].items[0].note, /秋 4 日/)
  assert.deepEqual(crops('fall', 24), ['(O)491'])
  assert.deepEqual(crops('winter', 21), ['(O)PowdermelonSeeds', '(O)498'])
  assert.deepEqual(crops('winter', 22), crops('spring', 1))
})

test('outings check skill, progression and actual rod compatibility without replacing tools', () => {
  const early = farm(slot(0, '(T)BambooPole', 1))
  assert.match(kits(early)[1].stage, /春 5 日/)
  const deep = { ...farm(), day: 6, skills: [{name:'采矿',level:5}] }
  assert.ok(kits(deep)[1].items.some(i => i.order.id === '(O)287'))
  assert.equal(hints(deep).length, 5)
  for (const [id, bait, tackle] of [
    ['BambooPole', false, false], ['FiberglassRod', true, false], ['IridiumRod', true, true], ['AdvancedIridiumRod', true, true],
  ] as const) {
    const trip = kits(farm(slot(0, '(T)' + id, 1)))[2]
    assert.equal(trip.items.some(i => i.order.id === '(O)685'), bait)
    assert.equal(trip.items.some(i => i.order.id === bobber), tackle)
    assert.ok(trip.items.every(i => i.order.mode === 'target' && !i.order.id.startsWith('(T)') && i.alternative))
  }
})

test('optional fishing rod plans match bait and tackle without replacing or duplicating owned rods', () => {
  const rod = '(T)IridiumRod'
  const state = farm(slot(0, '(T)TrainingRod', 1))
  state.catalog.push({ ...product(rod, '铱金鱼竿', 1), source: '鱼竿' })
  const items = kits(state, rod)[2].items
  assert.deepEqual(items[0].order, order(rod, 1))
  assert.ok(items.some(i => i.order.id === '(O)685'))
  assert.ok(items.some(i => i.order.id === bobber))
  const draft = { orders: [items[0].order] }
  assert.equal(preview(state, draft).slots, 1)
  state.slots.push(slot(1, rod, 1, 0, 0))
  assert.equal(preview(state, draft).delta, 0)
  assert.ok(kits(state, seeds)[2].items.every(i => i.order.id !== seeds))
})

test('progress combines skill, instant construction, overnight work and access with ordinary edits', () => {
  const state = farm()
  state.progress = [
    {id:'skill:3', group:'skill', name:'采矿', detail:'', current:1, max:10, blocked:''},
    {id:'building:1:4:Coop:Coop', group:'building', name:'鸡舍', detail:'', current:3, max:0, blocked:''},
    {id:'overnight:house', group:'building', name:'住宅', detail:'', current:2, max:1, blocked:''},
    {id:'unlock:town', group:'unlock', name:'城镇钥匙', detail:'', current:0, max:1, blocked:''},
  ]
  const progress = state.progress.map(({id,max:target}) => ({id,target}))
  const before = structuredClone(state)
  const plan = preview(state,{orders:[],progress})
  assert.equal(plan.error,'')
  assert.equal(plan.changed,true)
  assert.equal(plan.slots,0)
  assert.deepEqual(plan.progress.map(r => r.target),[10,0,1,1])
  assert.equal(preview(state,{orders:[order(seeds,6)],heal:true,progress}).delta,6)
  assert.equal(preview(state,{orders:[],progress:[{id:'skill:3',target:5}]}).error,'')
  assert.deepEqual(state,before)
  state.progress[0].blocked = '技能异常'
  assert.equal(preview(state,{orders:[],progress}).error,'技能异常')
  for (const x of state.progress) { x.blocked=''; x.current=x.max }
  for (const item of progress) assert.ok(preview(state,{orders:[],progress:[item]}).error)
})

test('progress rejects unknown, repeated, stale, downgrade and invalid targets before writing', () => {
  const state = farm()
  const x = {id:'skill:3',target:10}
  assert.ok(preview(state,{orders:[],progress:[x]}).error)
  state.progress = [{id:x.id,group:'skill',name:'采矿',detail:'',current:2,max:10,blocked:''}]
  for (const progress of [[x,x],Array(65).fill(x),[{...x,id:'event:123'}],
    ...[0,1,2,3.5,11,NaN,Infinity].map(target => [{...x,target}])]) {
    assert.ok(preview(state,{orders:[order(seeds,1)],progress}).error)
  }
  assert.equal(preview(state,{orders:[],progress:[]}).changed,false)
})

test('fishing loadout tracks level, existing rods, manual orders and capacity', () => {
  const glass = '(T)FiberglassRod', iridium = '(T)IridiumRod'
  const s = farm()
  s.catalog.push(...[glass,iridium].map(id=>({...product(id,id,1),source:'鱼竿'})))
  const draft = {orders:[order(seeds,4)]}
  assert.equal(rodUpgrade(s,draft),undefined)
  s.skills = [{name:'fishing',level:2}]
  assert.equal(rodUpgrade(s,draft)?.rod.id,glass)
  s.slots.push(slot(0,glass,1,0,0))
  assert.equal(rodUpgrade(s,draft),undefined)
  s.skills[0].level=6
  const upgrade = rodUpgrade(s,draft)!
  assert.equal(upgrade.rod.id,iridium)
  assert.deepEqual(upgrade.next.orders,[...draft.orders,order(iridium,1),order(bobber,1)])
  assert.equal(rodUpgrade(s,upgrade.next),undefined)
  assert.equal(rodUpgrade(s,{orders:[order(glass,1)]}),undefined)
  assert.ok(rodUpgrade({...s,capacity:1},draft)?.error)
  s.slots.push(slot(1,iridium,1,0,0))
  assert.equal(rodUpgrade(s,draft),undefined)
})

test('farm session options can be switched off without affecting supplies, and reject unsupported bridges',()=>{
  const s={...farm(),assists:['clock','health']}
  const orders:Order[]=[]
  const off=preview(s,{orders,assists:[]})
  assert.ok(off.changed && !off.error)
  assert.deepEqual(off.assists.map(x=>x.on),[false,false])
  assert.equal(preview(s,{orders,assists:['health','clock']}).changed,false)
  assert.equal(preview(s,{orders,assists:['water'],money:800}).assists.length,3)
  assert.ok(preview(farm(),{orders,assists:['health']}).error)
  for(const assists of [['morale'],['water','water'],['constructor']])assert.ok(preview(s,{orders,assists}).error)
})

test('assist changes can be removed individually without losing an existing active option',async()=>{
  const {toggleAssist}=await import('../shared/assists')
  const active=['health']
  const plus=toggleAssist(active,undefined,'clock')
  assert.deepEqual(plus,['health','clock'])
  assert.equal(toggleAssist(active,plus,'clock'),undefined)
  assert.deepEqual(toggleAssist(active,undefined,'health'),[])
  assert.deepEqual(active,['health'])
})

test('daily tools validate forecast exclusivity, friendship cap, isolated travel and version',()=>{
  const step={name:'test',detail:'',current:0,max:1,blocked:''}
  const state:FarmSnapshot={...farm(),farmTools:true,assists:[],progress:[
    {...step,id:'friend:A',group:'friend',current:2,max:8},
    {...step,id:'weather:Sun',group:'weather'},{...step,id:'weather:Rain',group:'weather'},
    {...step,id:'weather:Storm',group:'weather',blocked:'节日'},{...step,id:'warp:Town',group:'warp'}]}
  const travel={orders:[],progress:[{id:'warp:Town',target:1}]}
  assert.ok(!preview(state,travel).error)
  assert.ok(preview(state,{...travel,assists:[]}).error)
  assert.ok(preview(state,{...travel,money:1000}).error)
  const apply=(...ids:string[])=>preview(state,{orders:[],progress:ids.map(id=>({id,target:1}))})
  assert.ok(apply('warp:Town','weather:Sun').error)
  assert.ok(apply('weather:Sun','weather:Rain').error)
  assert.ok(apply('weather:Storm').error)
  assert.ok(apply('warp:Farm','warp:Town').error)
  const daily={orders:[],assists:['fishing','animals','machines'],progress:[{id:'friend:A',target:7},{id:'weather:Rain',target:1}]}
  assert.equal(preview(state,daily).error,'')
  assert.ok(preview({...state,farmTools:false},daily).error)
  daily.progress[0].target=9
  assert.ok(preview(state,daily).error)
})

test('quick actions are single-request only with bounded inputs and stack replacement',()=>{
  const state:FarmSnapshot={...farm(),workshopTools:true,assists:[],progress:[
    {id:'action:hair',name:'Hair',group:'action',current:0,max:5,detail:'',blocked:''},
    {id:'pack:1:472',group:'stack',name:'Seeds',current:24,max:999,detail:'',blocked:''},
    {id:'action:cat',group:'action',name:'Cat',current:0,max:1,detail:'',blocked:'outside'},
  ]}
  const hair={id:'action:hair',target:4}
  const stack={id:'pack:1:472',target:2}
  const draft={orders:[],progress:[hair]}
  assert.equal(preview(state,draft).error,'')
  assert.equal(preview(state,{orders:[],progress:[stack]}).error,'')
  for (const bad of [0,6,1.1,-1])
    assert.ok(preview(state,{orders:[],progress:[{...hair,target:bad}]}).error)
  assert.ok(preview(state,{...draft,progress:[stack,hair]}).error)
  assert.ok(preview(state,{...draft,money:1234}).error)
  assert.ok(preview(state,{...draft,progress:[{id:'action:cat',target:1}]}).error)
})
