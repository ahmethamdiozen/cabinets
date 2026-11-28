import { DEFAULT_SETTINGS } from '../domain/settings'
import type { Project, Settings } from '../domain/types'
import { db } from './db'

const SETTINGS_KEY = 'defaultSettings'

export async function listProjects(): Promise<Project[]> {
  return db.projects.orderBy('updatedAt').reverse().toArray()
}

export async function getProject(id: string): Promise<Project | undefined> {
  return db.projects.get(id)
}

export async function saveProject(p: Project): Promise<void> {
  await db.projects.put({ ...p, updatedAt: Math.max(Date.now(), p.updatedAt + 1) })
}

export async function deleteProject(id: string): Promise<void> {
  await db.projects.delete(id)
}

export async function getDefaultSettings(): Promise<Settings> {
  const row = await db.meta.get(SETTINGS_KEY)
  return row ? (row.value as Settings) : structuredClone(DEFAULT_SETTINGS)
}

export async function saveDefaultSettings(s: Settings): Promise<void> {
  await db.meta.put({ key: SETTINGS_KEY, value: s })
}

export async function createProject(name: string, customer: string): Promise<Project> {
  const now = Date.now()
  const p: Project = {
    schemaVersion: 1,
    id: crypto.randomUUID(),
    name,
    customer,
    notes: '',
    createdAt: now,
    updatedAt: now,
    settings: await getDefaultSettings(),
    modules: [],
  }
  await db.projects.add(p)
  return p
}

/** Veritabanındaki en güncel hâl üzerinde değişiklik uygular (hızlı ardışık düzenlemelerde kayıp olmaz). */
export async function updateProject(id: string, fn: (p: Project) => Project): Promise<void> {
  await db.transaction('rw', db.projects, async () => {
    const cur = await db.projects.get(id)
    if (!cur) return
    const next = fn(cur)
    await db.projects.put({ ...next, updatedAt: Math.max(Date.now(), cur.updatedAt + 1) })
  })
}
