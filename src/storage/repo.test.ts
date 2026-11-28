import 'fake-indexeddb/auto'
import { beforeEach, expect, test } from 'vitest'
import { DEFAULT_SETTINGS } from '../domain/settings'
import { db } from './db'
import { createProject, deleteProject, getDefaultSettings, getProject, listProjects, saveDefaultSettings, saveProject } from './repo'

beforeEach(async () => {
  await db.projects.clear()
  await db.meta.clear()
})

test('oluştur, listele, kaydet, sil', async () => {
  const p = await createProject('Ahmet Bey mutfak', 'Ahmet Bey')
  expect((await listProjects()).map((x) => x.id)).toEqual([p.id])
  expect(p.schemaVersion).toBe(1)
  const before = p.updatedAt
  await new Promise((r) => setTimeout(r, 5))
  await saveProject({ ...p, notes: 'not' })
  const saved = await getProject(p.id)
  expect(saved!.notes).toBe('not')
  expect(saved!.updatedAt).toBeGreaterThan(before)
  await deleteProject(p.id)
  expect(await getProject(p.id)).toBeUndefined()
})

test('liste en son güncellenen önce', async () => {
  const a = await createProject('A', '')
  await new Promise((r) => setTimeout(r, 5))
  const b = await createProject('B', '')
  expect((await listProjects()).map((x) => x.id)).toEqual([b.id, a.id])
})

test('varsayılan ayarlar: ilkinde DEFAULT_SETTINGS, kaydedilince yeni projeye kopyalanır', async () => {
  expect(await getDefaultSettings()).toEqual(DEFAULT_SETTINGS)
  await saveDefaultSettings({ ...DEFAULT_SETTINGS, kerf: 4 })
  const p = await createProject('X', '')
  expect(p.settings.kerf).toBe(4)
})

test('updateProject ardışık güncellemeleri kaybetmez', async () => {
  const { updateProject } = await import('./repo')
  const p = await createProject('X', '')
  await Promise.all([
    updateProject(p.id, (x) => ({ ...x, notes: x.notes + 'a' })),
    updateProject(p.id, (x) => ({ ...x, notes: x.notes + 'b' })),
  ])
  expect((await getProject(p.id))!.notes).toHaveLength(2)
})
