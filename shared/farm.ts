export type Season = 'spring' | 'summer' | 'fall' | 'winter'
export interface Product {
  id: string
  name: string
  category: string
  source: string
  description: string
  seasons: Season[]
  maxStack: number
  quality: boolean
}
export interface Slot {
  index: number
  id: string
  name: string
  quality: number
  count: number
  room: number
}
export interface Order {
  id: string
  quality: number
  count: number
  mode: 'add' | 'target'
}
export interface FarmMilestone {
  id: string
  group: 'action' | 'stack' | 'farmer' | 'skill' | 'building' | 'unlock' | 'friend' | 'weather' | 'warp'
  name: string
  detail: string
  current: number
  max: number // skill cap, access flag, or remaining nights after acceleration
  blocked: string
}
export interface FarmAdvance { id: string; target: number }
export interface FarmDraft {
  assists?: string[]
  progress?: FarmAdvance[]
  orders: Order[]
  money?: number // absolute, 0 .. 99999999
  heal?: boolean // restore health to current maximum
  energy?: boolean // restore stamina to current maximum
}
export interface FarmSnapshot {
  workshopTools?:boolean
  farmTools?:boolean
  assists?: string[]
  token: string
  farm: string
  player: string
  year: number
  season: Season
  day: number
  capacity: number
  money: number
  health: number
  maxHealth: number
  stamina: number
  maxStamina: number
  skills: {name: string; level: number}[]
  slots: Slot[]
  catalog: Product[]
  progress?: FarmMilestone[] // missing in the 1.0 bridge
}
export interface FarmBackup {
  id: string
  save: string
  created: string // ISO
  reason: string
  revision: string // required for restore
}
export interface FarmState {
  run: string // empty when disconnected
  starting: boolean
  canLaunch: boolean
  message: string
  backups: FarmBackup[]
  snapshot?: FarmSnapshot // only if ready for editing
}
export type FarmRequest =
  | {op:'read'|'launch'}
  | {op:'apply'; token:string; draft:FarmDraft}
  | {op:'restore'; id:string; revision:string}
// POST /api/413150/farm returns FarmState. Errors thrown via api(). Poll GET /api/413150/status, Status.run changes when day/save/availability changes.
