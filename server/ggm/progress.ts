import type { Diff, GuildProgress } from '../../shared/ggm'
import { builds } from './builds'

// Steam 23600457: UniversalGuildBuildingUI.SetUpLevelMax, GuildManager and Stats.
// Keep campaign-specific recruitment pools: only 26 of the 27 presets are
// offered in a normal campaign. Max_number_of_gladiators is a historical stat.
const facilities = [
  ['Unit Storage', 9, '名册扩至 36 人', 4],
  ['Item Storage', 12, '物品仓库扩至 36 格', 3],
  ['Trait Crucible', 2, '特质升级上限提高至 3 级', 0],
  ['Item Workshop', 2, '通用物品可升级至史诗品质', 0],
  ['Altar Of Respec', 2, '属性重置费用降至每级 10 金币', 0],
  ['Reviving Temple', 5, '复活速度较 1 级提升 400%', 0],
] as const
const flags = [
  ['unlockAllGladiatorsAtStart', '开放全部招募建筑', '在游戏下次刷新公会时开放可建列表，仍需建造。'],
  ['unlockAllQuirksAtStart', '开放全部特质候选', '解除竞技场进度对特质候选的限制，保留个人等级与职业要求。'],
] as const
const pools = ['guildBuildingsAvailable', 'guildBuildingsDamageDealers', 'guildBuildingsSupports', 'guildBuildingsTanks'] as const
export type Buildings = {
  specialGuildBuildings: string
  guildBuildingsOwned: string
} & Partial<Record<typeof pools[number], string> & Record<typeof flags[number][0], number>>

function levels(raw: string) {
  const entries = new Map<string, number>()
  for (const part of raw.split('/').filter(Boolean)) {
    const match = /^([^,]+),(\d+)$/.exec(part)
    if (!match || entries.has(match[1]) || !Number.isSafeInteger(+match[2])) return
    entries.set(match[1], +match[2])
  }
  return entries
}

export function progress(root: Buildings, labels: Record<string,string>): GuildProgress[] {
  const options: GuildProgress[] = []
  for (const [id, name, detail] of flags) {
    const value = root[id]
    if (value === 1 || value === 2)
      options.push({ id, name, group:'战役规则', detail, before:value === 2 ? '已开放' : '按进度开放',
        after:'已开放', done:value === 2 })
  }
  const special = levels(root.specialGuildBuildings)
  for (const [id, max, detail, multiplier] of facilities) {
    const level = special?.get(id)
    if (level == null) continue
    const display = (n:number) => n === 0 ? '未建造' : n + ' 级' + (multiplier ? ' · ' + n*multiplier + ' 格' : '')
    options.push({ id, name:labels[id] || id, group:'公会设施', detail, before:display(level),
      after:display(max), done:level >= max })
  }
  const owned = levels(root.guildBuildingsOwned)
  if (!owned) return options
  const all = new Set(owned.keys())
  const available = new Set<string>()
  // Unlock only names actually present in this slot. Ambiguous or incomplete
  // candidate lists allow existing buildings to be upgraded, never added.
  const valid = pools.every(key => {
    const raw = root[key]
    if (typeof raw !== 'string') return false
    for (const name of raw.split('/').filter(Boolean)) {
      if (all.has(name) || !builds.some(b=>b.building===name)) return false
      all.add(name)
      if (key === 'guildBuildingsAvailable') available.add(name)
    }
    return true
  }) && all.size <= 26
  for (const [id, job] of new Map(builds.map(b=>[b.building,b.job]))) {
    const level = owned.get(id)
    if (level == null && !(valid && all.has(id))) continue
    options.push({ id, name:labels[id] || id, group:'招募建筑', detail:'招募 · ' + (labels[job] || job) + ' · 经验 +50%',
      before:level ? level+' 级' : available.has(id) ? '可建造' : '未建造',
      after:'3 级', done:(level ?? 0) >= 3 })
  }
  return options
}

function setLevel(raw: string, id: string, value: number) {
  const parts = raw.split('/')
  const i = parts.findIndex(x=>x.split(',')[0] === id)
  const entry = id + ',' + value
  if (i >= 0) parts[i] = entry
  else if (!parts.at(-1)) parts.splice(parts.length-1, 0, entry)
  else parts.push(entry)
  return parts.join('/')
}

export function applyProgress(root: Buildings, ids: string[], labels: Record<string,string>): Diff[] {
  const choices = progress(root, labels)
  if (new Set(ids).size !== ids.length) throw Error('进度项目重复，请重新选择。')
  const selected = ids.map(id=>{
    const option = choices.find(o=>o.id===id)
    if (!option || option.done) throw Error('进度项目已完成或不属于当前战役，请刷新后重新选择。')
    return option
  })
  return selected.map(({id, group, name, detail, before, after})=>{
    const flag = flags.find(([key])=>key===id)
    const facility = facilities.find(([key])=>key===id)
    if (flag) root[flag[0]] = 2
    else if (facility) root.specialGuildBuildings = setLevel(root.specialGuildBuildings, id, facility[1])
    else {
      root.guildBuildingsOwned = setLevel(root.guildBuildingsOwned, id, 3)
      // Remove exactly the claimed building from the available/random lists.
      // The engine concatenates future candidates with a trailing slash.
      for (const key of pools) {
        const raw = root[key]
        if (typeof raw !== 'string' || !raw.split('/').includes(id)) continue
        root[key] = raw.split('/').filter(x=>x && x!==id).map(x=>x+'/').join('')
      }
    }
    return {label:group+' · '+name, before, after, warning:detail}
  })
}
