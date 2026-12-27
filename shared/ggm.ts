// Offline campaign editor. All IDs are scoped to the current snapshot.
export type Stat = { id: string; name: string; value: number; min: number; max: number }
export type Item = { id: string; name: string; detail: string; quality?: string; slot?: number }
export type Fighter = {
  id: string; name: string; job: string; role: string; level: number; slot: number
  stats: Stat[]; gear: Item[]; traits: Item[]; position: string
  growth?: { build: string; detail: string }
  blocked?: string; builds: string[]; allowedTraits?: string[]
}
export type Build = {
  id: string; name: string; job: string; role: string; description: string
  gear: string; traits: string; stats: string; tradeoff: string
  canAdd: boolean; reason?: string
}
export type Squad = {
  id: string; name: string; description: string; members: string[]
  detail: string; blocked?: string; code?: string
  allNewBlocked?: string; newMembers?: string[]
}
export type GuildProgress = {
  id: string; name: string; group: '战役规则'|'公会设施'|'招募建筑'; detail: string
  before: string; after: string; done: boolean
}
export type Guild = {
  stock: (Item & { owned:number })[]; freeSlots:number
  progress: GuildProgress[]
  fighters: Fighter[]; capacity: number; inventory: Item[]; traits: Item[]
  builds: Build[]; squads: Squad[]
}
export type GuildChange =
  | { kind: 'refine'; id:string }
  | { kind: 'stock'; id:string; target:number }
  | { kind: 'edit'; id: string; stats?: Record<string,number>; name?: string }
  | { kind: 'equip'; id: string; item: string; slot: number }
  | { kind: 'trait'; id: string; trait: string; slot: number }
  | { kind: 'build'; build: string; target?: string }
  | { kind: 'squad'; squad: string; members?: string[]; allNew?: boolean }
export type Change = GuildChange | { kind: 'progress'; id: string } | { kind: 'resource'; id: string; value: number }
export type Diff = { label: string; before: string; after: string; warning?: string }
export type Slot = { empty?: boolean; legacy?: boolean; id: string; name: string; detail: string; blocked?: string }
export type Backup = { id: string; date: string; detail: string }
export type Snapshot = {
  slots: Slot[]; running: boolean; build: string; blocked?: string
  slot?: string; token: string; guild?: Guild; resources: Stat[]; backups: Backup[]
  changes?: Diff[]; message?: string
}
export type Command = {
  op: 'read'|'preview'|'apply'|'restore'|'import'
  destination?: string
  slot?: string; token?: string; changes?: Change[]; backup?: string
}

// Quick actions are floors. Leave explicitly drafted values and build targets alone.
export function prepareFighters(visible: Fighter[], drafts: Change[], stat: string, target: number): Change[] {
  const result: Change[]=[]
  for (const f of visible) {
    const field=f.stats.find(s=>s.id===stat)
    if (!field || field.value>=target || target>field.max || f.blocked ||
        drafts.some(c=>c.kind==='build' && c.target===f.id)) continue
    const draft=drafts.find(c=>c.kind==='edit' && c.id===f.id)
    const edit=draft?.kind==='edit'?draft:undefined
    if (edit?.stats?.[stat]!==undefined) continue
    result.push({kind:'edit',id:f.id,...edit,stats:{...edit?.stats,[stat]:target}})
  }
  return result
}
