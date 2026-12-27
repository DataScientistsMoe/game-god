import type { Edit, Game, Result, Row, Status } from '../shared/model'

export interface Adapter {
  id: string
  title: string
  name: string
  trainer: NonNullable<Game['trainer']>
  status(): Status
  launch(): void
  validate?(edit: Edit, selected: Row, snapshot: Result): void
  rebase?(edit: Edit, snapshot: Result, result: Result): Edit
  checkResult?(edit: Edit, next: Result): void
  request(category: string, edit?: Edit): Promise<Result>
}
