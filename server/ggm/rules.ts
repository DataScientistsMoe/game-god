import type { Build, Diff, Fighter, Guild, GuildChange, Item, Stat } from '../../shared/ggm'
import { progress, type Buildings } from './progress'
import { builds, squads, type Recipe } from './builds'
import { gearCatalog, listTraits, makeLoadout, makeTraits, maxGear, maxTraits, parseGear, parseTraits, traitAllowed, traitTier } from './items'

type Labels = Record<string, string>
type Player = Buildings & {
  inventoryUnits: string
  inventoryGlyphs: string
  totalDays: number
}
type Unit = { fields: string[]; name: string; job: string; level: number; slot: number }
type Gear = { data: string; slot: number; key: string }

// MenuHelpFunctions.GetVirtualUnitString, macOS Steam build 23600457.
// Keep shop, injury, targeting, and battle history fields untouched when editing.
const F = {
  identity: 0, level: 1, stats: 2, slot: 3, gear: 6, wage: 9, recruited: 14,
  dead: 17, reviving: 18, position: 21, points: 24, traits: 46,
}
const statKeys = ['strength', 'agility', 'magic', 'health', 'stamina', 'movement']
const statNames = ['力量', '敏捷', '智力', '生命', '耐力', '移速']
const limits = [2000, 2000, 2000, 150000, 20000, 120]
// 31 is the balancing reference in UnitCreator. Do not cap existing higher-level fighters.
const presetLevel = 31
const xp = [0, 0, 600, 1500, 2500, 4000, 8050, 11500, 16300, 22900, 31900, 44000, 60200, 81600, 109700,
  146100, 192850, 252250, 326950, 419800, 533950, 672800, 839650, 1037800, 1270250, 1539550,
  1847450, 2194800, 2581100, 3004400, 3461050, 3945600]
const gearCount = (level: number) => Math.min(maxGear, 2 + Math.floor(level / 5))
const traitCount = (level: number) => Math.min(maxTraits, 1 + Math.floor(level / 6))
const tokens = (raw: string, separator: string) => raw.split(separator).filter(Boolean)
const jobLabel = (labels: Labels, id: string) => labels[id] || id
const pieceId = (g: Gear) => g.slot + ':' + g.key
const fighterId = (u: Unit) => 'slot-' + u.slot
const blocked = (u: Unit) => u.fields[F.reviving] !== '0' ? '正在复活' : u.fields[F.dead] !== '0' ? '已阵亡' : undefined

function requireRule(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message)
}
function buildingLevel(raw: string, building: string) {
  const entry = tokens(raw, '/').map(x => x.split(',')).find(([name]) => name === building)
  return entry && /^\d+$/.test(entry[1]) ? Number(entry[1]) : 0
}

function parseUnit(raw: string): Unit {
  const fields = raw.split(',')
  const identity = fields[0].split('*')
  const [name, job, type] = (identity[1] || '').split('.')
  const [level, experience] = (fields[1] || '').split('.')
  requireRule(fields.length === 47 && identity.length === 2 && name && job && type &&
    /^\d+$/.test(fields[F.slot]) && /^\d+$/.test(level) && /^\d+$/.test(experience) &&
    /^\d+(\.\d+){5}$/.test(fields[F.stats]) && /^\d+$/.test(fields[F.points]), '遇到不兼容的角斗士格式，已停止修改。')
  return { fields, name, job, level: Number(level), slot: Number(fields[F.slot]) }
}

function pieces(raw: string) {
  if (raw==='none') return []
  return tokens(raw, '-').map(data => {
    const [key, slot] = data.split('_')
    requireRule(key && /^\d+$/.test(slot), '装备记录不完整，已停止修改。')
    return { data, key, slot: Number(slot) }
  })
}
function slotsUnique(entries: { slot: number }[], size: number) {
  return entries.every(e => e.slot >= 0 && e.slot < size) && new Set(entries.map(e => e.slot)).size === entries.length
}
function read(root: Player) {
  const capacity = buildingLevel(root.specialGuildBuildings, 'Unit Storage') * 4
  const bagSize = buildingLevel(root.specialGuildBuildings, 'Item Storage') * 3
  const units = tokens(root.inventoryUnits, '|').map(parseUnit).sort((a,b) => a.slot - b.slot)
  const bag = pieces(root.inventoryGlyphs)
  requireRule(capacity > 0 && capacity <= 128 && slotsUnique(units, capacity), '角斗士名册与宿舍容量不符，请在游戏中整理后重新保存。')
  requireRule(bagSize > 0 && bagSize <= 256 && slotsUnique(bag, bagSize), '物品仓库容量异常，请在游戏中整理后重新保存。')
  return { units, bag, capacity, bagSize }
}

function statList(u: Unit): Stat[] {
  const values = u.fields[F.stats].split('.').map(Number)
  const stats = statKeys.map((id,i) => ({ id, name: statNames[i], value: values[i], min: 1, max: Math.max(limits[i], values[i]) }))
  if (u.level < presetLevel)
    stats.unshift({id: 'level', name: '等级（提升）', value: u.level, min: u.level, max: presetLevel})
  stats.push({id: 'points', name: '可用属性点', value: Number(u.fields[F.points]), min: 0, max: 5000})
  return stats
}

function slotted(items: Item[], count: number): Item[] {
  return Array.from({length: count}, (_, slot) => items.find(i=>i.slot===slot) || {id:'', slot, name:'空槽', detail:''})
}
// Only offer automatic top-ups for an unambiguous preset. A different
// item, rarity or trait in any occupied slot belongs to the player's build.
function growth(u: Unit, labels: Labels, candidates: Recipe[]): Fighter['growth'] {
  if (blocked(u) || !candidates.length) return
  const gear = pieces(u.fields[F.gear]).filter(g => g.slot !== maxGear)
  const traits = parseTraits(u.fields[F.traits],labels)
  if (!slotsUnique(gear,maxGear) || new Set(traits.map(t=>t.slot)).size !== traits.length ||
      (gear.length < 3 && traits.length < 2)) return
  const matches = candidates.filter(p => {
    const expected = pieces(makeLoadout(p.gear,labels))
    return gear.every(g => {
      const target = expected[g.slot]
      return target.key === g.key && (target.data.split('_')[5] || 'Ordinary') === (g.data.split('_')[5] || 'Ordinary')
    }) && traits.every(t => p.traits[t.slot!] === t.id)
  })
  if (matches.length !== 1) return
  const [p] = matches
  const stats = u.fields[F.stats].split('.').map(Number)
  const low = stats.filter((n,i) => n < p.stats[i]).length
  const missing = maxTraits - traits.length + tokens(u.fields[F.traits],'-').filter(v=>v!=='none' && !v.endsWith('.3')).length
  const detail = [
    u.level < presetLevel && '等级升至 ' + presetLevel,
    low && '补强 ' + low + ' 项属性',
    gear.length < maxGear && '补 ' + (maxGear-gear.length) + ' 件装备',
    missing && '完善 ' + missing + ' 项特质',
  ].filter(Boolean).join(' · ')
  if (detail) return { build:p.id,detail }
}

function fighter(u: Unit, labels: Labels, selectable: Item[] = []): Fighter {
  const matching = builds.filter(b => b.job === u.job)
  const gear = slotted(parseGear(u.fields[F.gear], labels), gearCount(u.level))
  const loadout = matching.find(b => b.gear.length === gear.length && gear.every(item=>b.gear.includes(item.id)))
  return {
    id: fighterId(u), name: u.name, level: u.level, job: jobLabel(labels, u.job), slot: u.slot,
    growth: growth(u,labels,matching), role: loadout?.role || matching[0]?.role || '其他', blocked: blocked(u), builds: matching.map(p=>p.id),
    stats: statList(u),
    gear,
    traits: slotted(parseTraits(u.fields[F.traits], labels), traitCount(u.level)),
    allowedTraits: selectable.filter(t=>traitTier(t.id)<=traitCount(u.level) && traitAllowed(t.id,u.job)).map(t=>t.id),
    position: u.fields[F.position] === '0_0' ? '未定位' : u.fields[F.position].split('_').map(x=>Number(x).toFixed(1)).join(' / '),
  }
}

function missing(root: Player, recipe: Recipe, labels: Labels) {
  const unlocked = buildingLevel(root.guildBuildingsOwned, recipe.building)
  return unlocked ? undefined : '需先建造' + jobLabel(labels, recipe.building)
}
function profile(p: Recipe, root: Player, free: number, labels: Labels): Build {
  const reason = missing(root,p,labels) || (free < 1 ? '宿舍已满' : undefined)
  return {
    id: p.id, job: jobLabel(labels,p.job), role: p.role, name: p.name,
    description: p.description, tradeoff: p.tradeoff,
    gear: p.gear.map(x=>jobLabel(labels,x)).join('、'),
    traits: '三级 · ' + p.traits.map(x=>jobLabel(labels,x)).join('、'),
    stats: '等级 ' + presetLevel + ' · ' + statNames.map((s,i)=>s+' '+p.stats[i]).join(' · '),
    canAdd: !reason, reason,
  }
}
function recipeFor(id: string) {
  const p = builds.find(b=>b.id===id)
  requireRule(p,'流派不存在，请刷新。')
  return p
}

function unitFor(p: Recipe, slot: number, root: Player, labels: Labels) {
  const row = Array<string>(47).fill('0')
  row[0] = 'Default*' + p.name + '.' + p.job + '.Normal'
  row[1] = presetLevel+'.'+xp[presetLevel]
  row[2] = p.stats.join('.')
  row[3] = String(slot)
  row[4] = '1600'
  row[5] = '1.0.0.0.0.0'
  row[6] = makeLoadout(p.gear, labels)
  row[7] = row[8] = '50'
  row[9] = '80'
  row[11] = ['Rhino','Worg'].includes(p.job) ? 'ABBeast.0.0' : ''
  row[F.recruited] = String(root.totalDays || 0)
  row[F.position] = '0_0'
  // Native targeting defaults. Support units can assist all three allied types.
  const support = ['support','hybrid'].includes(p.kit)
  row.splice(25,12,'1','1','1',...Array(3).fill(support?'1':'-1'),'0','0.25','1','0','1',support?'1':'-1')
  row[37] = ''
  row[F.traits] = makeTraits(p.traits,labels)
  return parseUnit(row.join(','))
}

// Campaign saves only retain the unit's last coordinates, not the live arena's
// participation flags. The separate Friendly code loads the whole simulated team.
function coordinate(i: number, count: number) {
  const rows = Math.ceil(count / 3)
  const column = Math.floor(i / rows)
  const inColumn = Math.min(rows, count - rows * column)
  return (0.1 - 1.65 * column).toFixed(2) + '_' + (2.5 + (i % rows - (inColumn - 1)/2) * 1.45).toFixed(2)
}

function squadPlan(id: string, units: Unit[], root: Player, labels: Labels, free: number, allNew = false) {
  const team = squads.find(t => t.id===id)
  requireRule(team,'请重新选择阵容。')
  const plans = team.ids.map(recipeFor)
  const members = plans.map(p => allNew ? undefined : units.filter(u => u.job === p.job && !blocked(u))
    .sort((a,b)=>b.level-a.level || a.slot-b.slot)[0])
  const recruits = plans.filter((_,i)=>!members[i])
  const reason = recruits.map(p=>missing(root,p,labels)).find(Boolean) ||
    (recruits.length > free ? '还缺 '+(recruits.length-free)+' 个宿舍空位' : undefined)
  return { team, members, plans, recruits, reason }
}

export function describe(root: Player, labels: Labels): Guild {
  const { units, bag, capacity, bagSize } = read(root)
  const traits = listTraits(labels)
  const free = capacity - units.length
  const inventory = parseGear(root.inventoryGlyphs,labels)
    .filter(item=>!bag.find(g=>g.slot===item.slot)?.data.endsWith('_Consumable'))
    .map(item=>({...item,id:item.slot+':'+item.id}))
  return {
    freeSlots: bagSize-bag.length,
    stock: gearCatalog(labels).map(item=>({...item, owned:inventory.filter(g=>
      g.id.split(':')[1]===item.id && g.quality===item.quality).length})),
    progress: progress(root, labels),
    fighters: units.map(u=>fighter(u,labels,traits)), capacity, inventory, traits,
    builds: builds.map(p=>profile(p,root,free,labels)),
    squads: squads.map(({id})=>{
      const {team, members, plans, recruits, reason} = squadPlan(id,units,root,labels,free)
      const allNewBlocked = squadPlan(id, units, root, labels, free, true).reason
      const code = 'Graveyard!Friendly!' + plans.map((p,i)=>{
        const unit = unitFor(p,i,root,labels)
        unit.fields[F.position] = coordinate(i,plans.length)
        return unit.fields.join(',')
      }).join('|')
      return {
        id, name:team.name, description:team.description, code,
        members: plans.map((p,i)=>jobLabel(labels,p.job)+' · '+(members[i]?.name||'新招'+p.name)),
        allNewBlocked, newMembers:plans.map(p=>jobLabel(labels,p.job)+' · '+p.name),
        detail:'沿用 '+(plans.length-recruits.length)+' 人，补招 '+recruits.length+' 人。排列到名册前列并写入参考站位，首战需手动布阵。',
        blocked:reason,
      }
    }),
  }
}
function setLevel(u: Unit, value: number) {
  if (value <= u.level) return
  u.fields[F.level] = value + '.' + xp[value]
  u.level = value
}
function edit(u: Unit, change: Extract<GuildChange,{kind:'edit'}>, diff: Diff[]) {
  const prefix = '#' + (u.slot+1) + ' ' + u.name
  if (change.name !== undefined) {
    requireRule(typeof change.name==='string' && change.name.trim().length > 0 &&
      change.name.length <= 24 && !/[.,*|!:;<>\p{Cc}]/u.test(change.name),'名字需为 1–24 个字符，请去掉分隔符或控制字符。')
    const name = change.name.trim()
    if (name !== u.name) {
      diff.push({label:prefix+' · 姓名', before:u.name, after:name})
      const identity = u.fields[0]
      const start = identity.indexOf('*')+1
      u.fields[0] = identity.slice(0,start)+name+identity.slice(identity.indexOf('.',start))
      u.name = name
    }
  }
  if (change.stats === undefined) return
  const stats = statList(u)
  const values = u.fields[F.stats].split('.')
  for (const [id, value] of Object.entries(change.stats)) {
    const s = stats.find(k=>k.id===id)
    requireRule(s, '属性不匹配，请刷新后重试。')
    requireRule(Number.isInteger(value) && value>=s.min && value<=s.max, s.name+'需为 '+s.min+'–'+s.max+' 的整数。')
    if (value===s.value) continue
    diff.push({label:prefix+' · '+s.name, before:String(s.value), after:String(value)})
    if(id==='level') setLevel(u,value)
    else if(id==='points') u.fields[F.points]=String(value)
    else values[statKeys.indexOf(id)]=String(value)
  }
  u.fields[F.stats] = values.join('.')
}

function move(piece:Gear, slot:number): Gear {
  const parts = piece.data.split('_')
  parts[1] = String(slot)
  return {...piece, slot, data: parts.join('_')}
}

function writePieces(items: Gear[]) {
  return items.slice().sort((a,b)=>a.slot-b.slot).map(x=>x.data).join('-')
}

function arrange(units: Unit[], members: Unit[], diff: Diff[]) {
  const selected = new Set(members)
  const occupied = units.filter(u=>!selected.has(u) && u.slot<members.length)
  const order = members.map(u=>'#'+(u.slot+1)+' '+u.name)
  const vacancies = new Set(members.map(u=>u.slot).filter(slot=>slot>=members.length))
  for (const entry of occupied) {
    let slot = vacancies.values().next().value
    if (slot===undefined) {
      slot = members.length
      while(units.some(u=>u.slot===slot)) slot++
    }
    vacancies.delete(slot)
    diff.push({label:'保留 '+entry.name,before:'第 '+(entry.slot+1)+' 格',after:'第 '+(slot+1)+' 格'})
    entry.slot = slot
    entry.fields[F.slot] = String(slot)
  }
  members.forEach((unit,i)=>{
    const pos = coordinate(i,members.length)
    diff.push({ label:'编队 · '+unit.name, before:order[i]+' · '+unit.fields[F.position],
      after:'#'+(i+1)+' · '+pos.replace('_',' / '), warning:i===0?'仅调整名册顺序与参考站位，战役首战仍需按关卡限制摆放。':undefined })
    unit.slot = i
    unit.fields[F.slot] = String(i)
    unit.fields[F.position] = pos
  })
}

// Work on detached strings and arrays. No player field is committed until the whole plan fits.
export function mutate(root: Player, changes: GuildChange[], labels: Labels): Diff[] {
  if (!changes.length) return []
  const {units,bag,capacity,bagSize} = read(root)
  const diff:Diff[] = []
  const seen = new Set<string>()
  const returned: Gear[] = []
  const allocated = new Set<string>()
  const original = new Map(units.map(u=>[fighterId(u),u]))
  const manual = new Set(changes.flatMap(c=>c.kind!=='stock' && 'id' in c ? [c.id] : []))
  const changedGear = new Set<Unit>()
  const changedTraits = new Set<Unit>()
  const find = (id:string)=>{
    const u = original.get(id)
    requireRule(u, '角斗士已变更，请重新读取。')
    requireRule(!blocked(u), u.name+' · '+blocked(u)+'，无法调整。')
    return u
  }
  const once = (id:string)=>{
    requireRule(!seen.has(id), '同一目标不能重复修改。')
    seen.add(id)
  }
  const add = (p:Recipe)=>{
    const reason = missing(root,p,labels)
    requireRule(!reason, p.name+' · '+reason)
    requireRule(units.length<capacity,'宿舍空位不足，请减少新增人数。')
    let slot=0
    while(units.some(u=>u.slot===slot))slot++
    const u = unitFor(p,slot,root,labels)
    units.push(u)
    diff.push({label:'新增 · '+p.name,before:'第 '+(slot+1)+' 格空位',
      after:jobLabel(labels,p.job)+' · 等级 '+u.level+' · 6 件装备 · 4 项三级特质',
      warning:'直接生成装备与特质，新增工资 '+u.fields[F.wage]+'，保留现有成员。'})
    return u
  }

  for(const c of changes) {
    if (c.kind==='stock'||c.kind==='refine') continue
    if (c.kind==='squad') {
      requireRule(changes.length===1,'请将编队与其他角斗士修改分开应用。')
      requireRule(c.allNew===undefined || typeof c.allNew==='boolean','请重新选择招募方式。')
      let members:Unit[]
      if(c.squad==='custom'){
        requireRule(!c.allNew,'自选编队只能选择已有成员。')
        requireRule(Array.isArray(c.members) && c.members.length>0 && c.members.length<=10 &&
          new Set(c.members).size===c.members.length,'自选编队需选择 1–10 名不同的成员。')
        members = c.members.map(find)
      } else {
        const plan = squadPlan(c.squad, units, root, labels, capacity-units.length, c.allNew)
        requireRule(!plan.reason,plan.reason || '')
        members=plan.plans.map((p,i)=>plan.members[i]||add(p))
      }
      arrange(units,members,diff)
    } else if (c.kind==='build') {
      const p = recipeFor(c.build)
      if (c.target===undefined) {
        once('recruit/'+p.id)
        add(p)
        continue
      }
      const u = find(c.target)
      once('upgrade/'+c.target)
      requireRule(!manual.has(c.target),'请将 '+u.name+' 的流派强化与手动修改分开应用。')
      requireRule(p.job===u.job,'只能对相同职业的角斗士应用该流派。')
      const old = fighter(u,labels)
      const before = old.gear.filter(g=>g.id).map(g=>g.name).join('、')||'空'
      const prior = pieces(u.fields[F.gear])
      const target = pieces(makeLoadout(p.gear,labels))
      // Reuse equal gear, including its original instance fields. Stash every displaced piece.
      for(const gear of prior){
        if(gear.slot===maxGear){target.push(gear);continue}
        // Older saves can leave the ordinary quality field empty.
        const quality = gear.data.split('_')[5] || 'Ordinary'
        const i=target.findIndex(t=>t.key===gear.key && t.data.split('_')[5]===quality)
        if(i<0)returned.push(gear)
        else target[i]=move(gear,target[i].slot)
      }
      u.fields[F.gear]=writePieces(target)
      u.fields[F.traits]=makeTraits(p.traits,labels)
      setLevel(u,presetLevel)
      const current = u.fields[F.stats].split('.').map(Number)
      const next = current.map((n,i)=>Math.max(n,p.stats[i]))
      u.fields[F.stats]=next.join('.')
      const prefix = '#'+(u.slot+1)+' '+u.name
      diff.push({label:prefix+' · '+p.name,before:'等级 '+old.level+' · '+current.join(' / '),
        after:'等级 '+u.level+' · '+next.join(' / '),warning:'依次为力量、敏捷、智力、生命、耐力、移速，只补足不足项。'})
      diff.push({label:prefix+' · 装备',before,after:p.gear.map(id=>jobLabel(labels,id)).join('、'),
        warning:'同品质同款优先沿用被强化者自己的装备，替换下来的物品退回仓库。'})
      diff.push({label:prefix+' · 特质',before:old.traits.filter(t=>t.id).map(t=>t.name+' '+t.quality).join('、')||'空',
        after:'三级 · '+p.traits.map(id=>jobLabel(labels,id)).join('、'),warning:'替换可培养特质，天生特质与战斗履历保留。'})
    } else if(c.kind==='edit') {
      once('edit/'+c.id)
      edit(find(c.id),c,diff)
    } else if(c.kind==='equip'){
      const u=find(c.id)
      once('gear/'+c.id+'/'+c.slot)
      requireRule(Number.isInteger(c.slot)&&c.slot>=0&&c.slot<gearCount(u.level),'装备槽未解锁。')
      const equipped=pieces(u.fields[F.gear])
      const previous=equipped.find(x=>x.slot===c.slot)
      const next=bag.find(x=>pieceId(x)===c.item)
      requireRule(c.item==='' || (next && !next.data.endsWith('_Consumable')),'仓库内找不到这件装备。')
      if(next){
        requireRule(!allocated.has(c.item),'同一件装备不能分配给多人或多个槽位。')
        allocated.add(c.item)
      }
      if(previous)returned.push(previous)
      const updated=equipped.filter(g=>g!==previous)
      if(next)updated.push(move(next,c.slot))
      u.fields[F.gear]=writePieces(updated)
      changedGear.add(u)
      diff.push({label:'#'+(u.slot+1)+' '+u.name+' · 装备 '+(c.slot+1),
        before:previous?jobLabel(labels,previous.key):'空',after:next?jobLabel(labels,next.key):'空',
        warning:previous?'原装备退回仓库。':undefined})
    } else if(c.kind==='trait'){
      const u=find(c.id)
      once('trait/'+c.id+'/'+c.slot)
      requireRule(Number.isInteger(c.slot)&&c.slot>=0&&c.slot<traitCount(u.level),'特质槽未解锁。')
      const traits=parseTraits(u.fields[F.traits],labels)
      const prev=traits.find(t=>t.slot===c.slot)
      const rest=tokens(u.fields[F.traits],'-').filter(record=>record!=='none' && Number(record.split('.')[1])!==c.slot)
      if(c.trait!==''){
        requireRule(typeof c.trait==='string' && traitTier(c.trait)>0 && traitTier(c.trait)<=traitCount(u.level),'当前角色等级未解锁该阶特质。')
        requireRule(traitAllowed(c.trait,u.job),'职业不具备该特质所需的格挡或闪避技能。')
        rest.push(c.trait+'.'+c.slot+'.3')
      }
      u.fields[F.traits]=rest.map(record=>record+'-').join('')
      changedTraits.add(u)
      diff.push({label:'#'+(u.slot+1)+' '+u.name+' · 特质 '+(c.slot+1),
        before:prev?prev.name+' '+prev.quality:'空',after:c.trait?jobLabel(labels,c.trait)+' · 3 级':'空',
        warning:prev?'将替换原特质。':undefined})
    } else throw Error('不支持此公会操作。')
  }
  for(const u of changedGear){
    const ids=pieces(u.fields[F.gear]).filter(g=>g.slot<maxGear).map(g=>g.key)
    requireRule(new Set(ids).size===ids.length,'同一名角斗士不能装备两件同名物品。')
  }
  for(const u of changedTraits){
    const ids=parseTraits(u.fields[F.traits],labels).map(t=>t.id)
    requireRule(new Set(ids).size===ids.length,'同一名角斗士不能重复学习相同特质。')
  }
  const inventory=bag.filter(g=>!allocated.has(pieceId(g)))
  for(const c of changes){
    if(c.kind!=='refine')continue
    once('refine/'+c.id)
    const held=inventory.find(g=>pieceId(g)===c.id)
    requireRule(held,'需要升品的装备已移出仓库，请刷新或取消对应换装。')
    const fields=held.data.split('_')
    const before=parseGear(held.data,labels)[0]
    requireRule(fields.length===6 && ['Universal Basic','Universal Rare'].includes(fields[5]) &&
      makeLoadout([held.key],labels).endsWith('_Universal Epic'),'只可将仓库的基础或稀有通用装备升至史诗。')
    fields[5]='Universal Epic'
    held.data=fields.join('_')
    diff.push({label:'仓库 #'+(held.slot+1)+' · '+before.name,before:before.quality!,after:'通用 · 史诗'})
  }
  // Count after swaps, including gear that will return to the warehouse.
  const additions: Gear[]=[]
  for(const change of changes){
    if(change.kind!=='stock')continue
    const {id,target}=change
    requireRule(typeof id==='string' && Number.isInteger(target) && target>=1 && target<=bagSize,'装备目标数量无效。')
    once('stock/'+id)
    const gear=pieces(makeLoadout([id],labels))[0]
    const item=parseGear(gear.data,labels)[0]
    const have=[...inventory,...returned].filter(g=>g.key===id &&
      (g.data.split('_')[5]||'Ordinary')===gear.data.split('_')[5]).length
    if(have>=target)continue
    for(let i=have;i<target;i++)additions.push(gear)
    diff.push({label:'仓库 · '+item.name+' · '+item.quality,before:have+' 件',after:target+' 件'})
  }
  const deficit=inventory.length+returned.length+additions.length-bagSize
  requireRule(deficit<=0,'装备入库还缺 '+deficit+' 个空位。请先整理或减少替换。')
  for(const piece of [...returned,...additions]){
    let slot=0
    while(inventory.some(g=>g.slot===slot))slot++
    inventory.push(move(piece,slot))
  }
  requireRule(slotsUnique(units,capacity),'编队与现有名册冲突。')
  const nextUnits=changes.every(c=>c.kind==='stock'||c.kind==='refine')?root.inventoryUnits:units.sort((a,b)=>a.slot-b.slot).map(u=>u.fields.join(',')+'|').join('')
  const nextGear=allocated.size||returned.length||additions.length||changes.some(c=>c.kind==='refine') ? writePieces(inventory) : root.inventoryGlyphs
  if(nextUnits===root.inventoryUnits && nextGear===root.inventoryGlyphs)return []
  root.inventoryUnits=nextUnits
  root.inventoryGlyphs=nextGear
  return diff
}
