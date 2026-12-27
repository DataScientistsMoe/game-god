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
}

export interface Game {
  id: string
  title: string
  name: string
  installed: boolean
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
    options: { label: string; value: string }[]
  }[]
}

export interface Row {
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
