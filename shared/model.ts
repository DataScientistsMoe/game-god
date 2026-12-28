export interface Scale {
  id: string
  title: string
  detail: string
  icon: 'speed' | 'loot' | 'damage' | 'xp'
  steps?: number[]
  min: number
  max: number
}

export interface Category {
  id: string
  title: string
  description: string
  scales?: Scale[]
  layout?: 'heroes' | 'items' | 'equipment' | 'perfect' | 'progress'
  gearLink?: string
}

export interface Game {
  id: string
  title: string
  name: string
  installed: boolean
  lastPlayed?: number // Unix milliseconds from the local Steam manifest
  build: string
  art: Partial<Record<'icon' | 'hero' | 'cover', string>>
  trainer?: { version: string; categories: Category[] }
}

export interface Status {
  run: string
  launching: boolean
  error: string
}

export interface Action {
  id: string
  label: string
  fields: {
    id: string
    label: string
    defaultValue: string
    min?: number
    max?: number | null
    options: { label: string; value: string; detail?: string | null }[]
  }[]
}

export interface ItemFilter {
  group: string
  subtype?: string | null
  quality?: string | null
  qualityId?: number
  part?: string | null
  partId?: number | null
  set?: string | null
  grade?: string | null
  gradeId?: number | null
}

export interface FormationSeat {
  build: number
  name: string
  current: string
  currentBuild: string
  match: string
  complete: boolean
  deploy: boolean
  move: boolean
}

export interface Formation {
  team: number
  size: number
  visible: number
  state: string
  guide: string
  seats: FormationSeat[]
  block?: string | null
  returned: number
  bagFree: number
}

export interface Row {
  progress?: import('./progress').ProgressView
  formation?: Formation
  filter?: ItemFilter | null
  parent?: string | null
  busy?: boolean
  profile?: {
    role: string
    description: string
    skills: string
    equipment: string
    runes: string
    jobId: number
  } | null
  id: string
  title: string
  detail: string
  value: string
  actions: Action[]
}

export interface Result {
  token: string
  rows: Row[] | null
  message: string
}

export interface Edit {
  row: string
  action: string
  token: string
  values: Record<string, string>
}

export type Change = Omit<Edit, 'token'>

export interface BatchResult {
  completed: number
  failedIndex?: number
  result: Result | null
  error: string
  uncertain: boolean
}
