import Dexie, { type Table } from 'dexie'
import type { CutList, Project } from '../domain/types'

export class DolapDB extends Dexie {
  projects!: Table<Project, string>
  meta!: Table<{ key: string; value: unknown }, string>
  cutLists!: Table<CutList, string>

  constructor() {
    super('dolap-hesap')
    this.version(1).stores({ projects: 'id, updatedAt', meta: 'key' })
    this.version(2).stores({ projects: 'id, updatedAt', meta: 'key', cutLists: 'id, updatedAt' })
  }
}

export const db = new DolapDB()
