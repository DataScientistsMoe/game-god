import type { Edit, Game, Result, Status } from '../shared/model'

export interface Adapter {
  id: string
  title: string
  name: string
  trainer: NonNullable<Game['trainer']>
  status(): Status
  launch(): void
  request(category: string, edit?: Edit): Promise<Result>
}
