import Dexie, { type Table } from 'dexie'
import type { Project } from '../domain/types'

export class DolapDB extends Dexie {
  projects!: Table<Project, string>
  meta!: Table<{ key: string; value: unknown }, string>

  constructor() {
    super('dolap-hesap')
    this.version(1).stores({ projects: 'id, updatedAt', meta: 'key' })
  }
}

export const db = new DolapDB()
