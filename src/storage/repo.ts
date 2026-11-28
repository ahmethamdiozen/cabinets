import { newCutListRow } from '../domain/cutList'
import { DEFAULT_SETTINGS, getMaterial } from '../domain/settings'
import type { CutList, Project, Settings } from '../domain/types'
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

// ---------- Kesim listeleri ----------

export async function listCutLists(): Promise<CutList[]> {
  return db.cutLists.orderBy('updatedAt').reverse().toArray()
}

export async function getCutList(id: string): Promise<CutList | undefined> {
  return db.cutLists.get(id)
}

export async function createCutList(name: string): Promise<CutList> {
  const s = await getDefaultSettings()
  const now = Date.now()
  const l: CutList = {
    schemaVersion: 1,
    id: crypto.randomUUID(),
    name,
    createdAt: now,
    updatedAt: now,
    material: { ...getMaterial(s, s.carcassMaterialId) },
    kerf: s.kerf,
    trim: s.sheetTrim,
    rows: [newCutListRow()],
  }
  await db.cutLists.add(l)
  return l
}

export async function updateCutList(id: string, fn: (l: CutList) => CutList): Promise<void> {
  await db.transaction('rw', db.cutLists, async () => {
    const cur = await db.cutLists.get(id)
    if (!cur) return
    await db.cutLists.put({ ...fn(cur), updatedAt: Math.max(Date.now(), cur.updatedAt + 1) })
  })
}

export async function deleteCutList(id: string): Promise<void> {
  await db.cutLists.delete(id)
}
