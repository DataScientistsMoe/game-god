export interface Course {
  id: string
  name: string
  effect: string
  roles: string[] // Chinese role labels, e.g. 医生 / 护士 / 助理 / 勤杂工
  requires: string[] // prerequisite course IDs
  locked: string // reason if unavailable
}
export interface Employee {
  id: string
  name: string
  role: string
  rank: number // displayed stars
  department: string
  status: string
  blocked: string // busy or unsafe reason
  skills: string[] // completed qualification IDs
  free: number
  capacity: number
  eligible: string[] // course IDs allowed by the game right now
}
export interface Ward {
  type?: string
  name: string
  count: number
  roles: string[]
  course: string // qualification id (empty if none)
}
export interface Training { staff: string; course: string }
export interface ProgressRow {
  id: string
  kind: 'room' | 'machine' | 'rank'
  name: string
  detail: string
  current: number
  max: number
  blocked: string
}
export interface HospitalDraft {
  kudosh?:number
  assists?: string[]
  training: Training[] // one new course per employee per submission
  balance?: number // 0..99999999
  progress?: string[] // enabled IDs from this snapshot, always targeting the native cap
}
export interface HospitalSnapshot {
  kudosh?:number
  treatmentHooks?:boolean
  assists?: string[]
  token: string
  hospital: string
  slot: string
  mode: string
  balance: number
  reputation: number // percent
  paused: boolean
  blocked: string // any write prohibition
  staff: Employee[]
  courses: Course[]
  wards: Ward[]
  progress?: ProgressRow[]
}
export interface HospitalBackup { id: string; save: string; created: string; reason: string; revision: string }
export interface HospitalState {
  run: string
  starting: boolean
  canLaunch: boolean
  message: string
  backups: HospitalBackup[]
  snapshot?: HospitalSnapshot
}
export type HospitalRequest =
  | {op:'read'|'launch'}
  | {op:'apply';token:string;draft:HospitalDraft}
  | {op:'restore';id:string;revision:string}
