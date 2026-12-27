export interface TownUpgrade {
  id: number
  name: string
  locked: boolean
  chapter: number
  lord: number
  level: number
  max: number
  requiredStage: number
  active: number
  total: number
  features: string[]
}
export interface AdventureGoal {
  key: 'probe' | 'tower' | 'outlands' | 'doom'
  name: string
  current: number
  max: number
  chapter: number
  block: string
  complete: boolean
  highest: number
  normalFloors: number
}

export interface OutlandSlot {
  index: number
  quality: string
  type: string
  locked: boolean
  filled: boolean
  choices: number
  candidates: number[]
}

export function runeSupply(slots: OutlandSlot[], target: number, clearing: boolean) {
  const gaps = slots.filter(s => !s.filled && (clearing || !s.locked) && s.choices < target)
  const count = gaps.reduce((n,s) => n + target - s.choices, 0)
  const valid = (target === 1 || target === 3) && count > 0 &&
    gaps.every(s => s.candidates.length >= target - s.choices)
  return { count, valid }
}

export interface ProgressView {
  runeSlots?: OutlandSlot[]
  adventures?: AdventureGoal[]
  chapters: number
  names: string[]
  stages: number
  stageCap: number
  tasks: number
  taskCap: number
  lord: number
  currentCap: number
  lordCap: number
  capacity: number
  houses: TownUpgrade[]
}

export type Targets = Record<string, number>
export function progressPlan(view: ProgressView, targets: Targets) {
  let chapters = targets.chapters || 0
  let stages = targets.stages || 0
  let lord = targets.lord || 0
  const houses: string[] = []
  const fields: Record<string,string> = {}
  const dependencies: string[] = []
  function requireEntrance(h: TownUpgrade) {
    if (!h.locked) return
    if (h.chapter > view.chapters) chapters = Math.max(chapters,h.chapter)
    if (h.lord > view.lord) lord = Math.max(lord,h.lord)
  }
  for (const h of view.houses) {
    const key = 'h'+h.id
    const mode = targets[key] || 0
    fields[key] = String(mode)
    if (mode || targets.open) requireEntrance(h)
    if (!mode) continue
    if (h.requiredStage > view.stages) stages = Math.max(stages,h.requiredStage)
    houses.push(h.name + (mode === 2 ? ' · 改建 ' + h.active + ' → ' + h.total + ' 项' : ' · 等级 ' + h.level + ' → ' + h.max))
  }
  const adventureChanges: string[] = []
  let error = ''
  for (const goal of view.adventures ?? []) {
    const { key, name, current, max, chapter, block, complete } = goal
    fields[key] = '0'
    const target = targets[key] ?? 0
    const clear = key === 'outlands' || key === 'doom'
    if (!target || (clear ? complete : current === target)) continue
    if (block || !Number.isSafeInteger(target) || target < 1 || target > max || (clear && target !== max)) {
      error ||= name + ' · ' + (block || '请检查目标范围')
      continue
    }
    if (chapter > view.chapters) chapters = Math.max(chapters, chapter)
    fields[key] = String(target)
    adventureChanges.push(clear ? name + ' · 完成全部 ' + max + ' 阶' :
      name + (key === 'probe' ? '等级 ' : '层数 ') + current + ' → ' + target)
  }
  if (view.runeSlots) {
    fields.outlandRunes = '0'
    const target = targets.outlandRunes || 0
    if (target) {
      const {count, valid} = runeSupply(view.runeSlots, target, !!Number(fields.outlands))
      if (!valid) error ||= '没有可补齐的符石槽，请重新选择'
      else {
        fields.outlandRunes = String(target)
        adventureChanges.push('异界符文 · 加入背包 ' + count + ' 枚，每个可用空槽至少 ' + target + ' 种可选')
      }
    }
  }
  if (lord > view.currentCap) chapters = view.names.length
  const changes: string[] = []
  function add(key:string,name:string,before:number,after:number) {
    fields[key] = String(after > before ? after : 0)
    if (after <= before) return
    const text = name+' '+before+' → '+after
    changes.push(text)
    if (after > (targets[key] || 0)) dependencies.push(text)
  }
  add('chapters','征程通关',view.chapters,chapters)
  add('lord','崇拜者等级',view.lord,lord)
  add('stages','圣碑阶段',view.stages,stages)
  return {fields,changes:[...changes,...adventureChanges,...houses],dependencies,error}
}

export function maxTown(view: ProgressView, mode: 1|2):Targets {
  return Object.fromEntries(view.houses.map(h => ['h'+h.id, (mode === 1 ? h.level<h.max : h.active<h.total) ? mode : 0]))
}
