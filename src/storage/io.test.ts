import { expect, test } from 'vitest'
import { createModule } from '../domain/modules/presets'
import { DEFAULT_SETTINGS } from '../domain/settings'
import type { Project } from '../domain/types'
import { exportProject, parseProjectFile } from './io'

const project: Project = {
  schemaVersion: 1, id: 'p1', name: 'Mutfak', customer: 'Ahmet Bey', notes: '', createdAt: 1, updatedAt: 2,
  settings: DEFAULT_SETTINGS, modules: [createModule('kitchenBase'), createModule('wardrobe')],
}

test('dışa aktar → içe aktar: modüller aynı, id yeni, ad işaretli', () => {
  const r = parseProjectFile(exportProject(project))
  if (!r.ok) throw new Error(r.error)
  expect(r.project.modules).toEqual(project.modules)
  expect(r.project.id).not.toBe('p1')
  expect(r.project.name).toBe('Mutfak (içe aktarıldı)')
})

test('JSON değil', () => {
  expect(parseProjectFile('not json')).toEqual({ ok: false, error: 'Dosya okunamadı: geçerli bir JSON değil' })
})
test('başka uygulamanın dosyası', () => {
  expect(parseProjectFile('{"app":"baska"}')).toEqual({ ok: false, error: 'Bu dosya bir Dolap Hesap projesi değil' })
  expect(parseProjectFile('null')).toEqual({ ok: false, error: 'Bu dosya bir Dolap Hesap projesi değil' })
})
test('daha yeni sürüm', () => {
  const text = JSON.stringify({ app: 'dolap-hesap', schemaVersion: 2, project })
  expect(parseProjectFile(text)).toEqual({ ok: false, error: 'Bu dosya daha yeni bir sürümden, uygulamayı güncelleyin' })
})
test('bozuk proje', () => {
  const broken = { error: 'Proje dosyası bozuk', ok: false }
  const wrap = (p: unknown) => JSON.stringify({ app: 'dolap-hesap', schemaVersion: 1, project: p })
  expect(parseProjectFile(wrap({ ...project, modules: 'x' }))).toEqual(broken)
  const { width: _w, ...noWidth } = project.modules[0]
  expect(parseProjectFile(wrap({ ...project, modules: [noWidth] }))).toEqual(broken)
  expect(parseProjectFile(wrap({ ...project, settings: { ...DEFAULT_SETTINGS, materials: [{ id: 'x' }] } }))).toEqual(broken)
  expect(parseProjectFile(wrap({ ...project, name: 5 }))).toEqual(broken)
})

test('kertik/ek parça alanı olmayan eski dosya açılır ve aynı parçaları verir', async () => {
  const { generateProjectParts } = await import('../domain/generate')
  const r = parseProjectFile(exportProject(project))
  if (!r.ok) throw new Error(r.error)
  expect(r.project.modules.every((m) => m.notches === undefined && m.extraParts === undefined)).toBe(true)
  expect(generateProjectParts(r.project).parts.map(({ moduleId: _m, ...p }) => p)).toEqual(generateProjectParts(project).parts.map(({ moduleId: _m, ...p }) => p))
})

test('bozuk kertik veya ek parça reddedilir', () => {
  const broken = { error: 'Proje dosyası bozuk', ok: false }
  const wrap = (mod: object) => JSON.stringify({ app: 'dolap-hesap', schemaVersion: 1, project: { ...project, modules: [{ ...project.modules[0], ...mod }] } })
  expect(parseProjectFile(wrap({ notches: [{ x: 'a' }] }))).toEqual(broken)
  expect(parseProjectFile(wrap({ extraParts: [{ id: 'e', name: 'B', length: 1, width: 1, qty: 1, materialId: 'yok', note: '' }] }))).toEqual(broken)
  const ok = parseProjectFile(wrap({ notches: [{ id: 'n', x: 0, width: 100, y: 0, height: 100, depth: 50 }], extraParts: [{ id: 'e', name: 'B', length: 1, width: 1, qty: 1, materialId: 'govde', note: '' }] }))
  expect(ok.ok).toBe(true)
})

test('yerleşim dışa/içe aktarılır; olmayan modülün yerleşimi düşer; bozuk yerleşim reddedilir', async () => {
  const { defaultLayout } = await import('../domain/layout/room')
  const m = project.modules[0]
  const layout = defaultLayout()
  layout.walls[0].openings.push({ id: 'o', kind: 'window', offset: 100, width: 1000, height: 1200, sill: 950 })
  layout.placements = [
    { id: 'a', moduleId: m.id, instance: 0, x: 0, y: 0, rotation: 0, elevation: 0 },
    { id: 'b', moduleId: 'yok', instance: 0, x: 0, y: 0, rotation: 0, elevation: 0 },
  ]
  const withLayout: Project = { ...project, modules: [{ ...m, colors: { door: 'ceviz' } }, project.modules[1]], layout }
  const r = parseProjectFile(exportProject(withLayout))
  if (!r.ok) throw new Error(r.error)
  expect(r.project.layout?.walls).toEqual(layout.walls)
  expect(r.project.layout?.placements.map((p) => p.id)).toEqual(['a'])
  expect(r.project.modules[0].colors).toEqual({ door: 'ceviz' })
  const wrap = (p: unknown) => JSON.stringify({ app: 'dolap-hesap', schemaVersion: 1, project: p })
  expect(parseProjectFile(wrap({ ...withLayout, layout: { ...layout, walls: [{ id: 'w' }] } })).ok).toBe(false)
  expect(parseProjectFile(wrap({ ...withLayout, layout: { ...layout, placements: [{ id: 'x' }] } })).ok).toBe(false)
  expect(parseProjectFile(wrap({ ...withLayout, layout: { ...layout, appliances: [{ id: 'a', kind: 'uzay gemisi' }] } })).ok).toBe(false)
  const app = { id: 'a', kind: 'sink', x: 0, y: 0, rotation: 0, elevation: 860, width: 800, depth: 600, height: 10 }
  const r2 = parseProjectFile(wrap({ ...withLayout, layout: { ...layout, appliances: [app], fillers: { toParts: true, materialId: 'kapak' } } }))
  if (!r2.ok) throw new Error(r2.error)
  expect(r2.project.layout?.appliances).toEqual([app])
})

test('ön katları ve çekmece ayarı taşınır; bozuk kat reddedilir', () => {
  const m = { ...createModule('kitchenBase'), fronts: [{ id: 'a', kind: 'drawer' as const, height: 110 }, { id: 'b', kind: 'oven' as const }] }
  const p = { ...project, settings: { ...DEFAULT_SETTINGS, drawer: { ...DEFAULT_SETTINGS.drawer!, system: 'metal' as const } }, modules: [m] }
  const r = parseProjectFile(exportProject(p))
  if (!r.ok) throw new Error(r.error)
  expect(r.project.modules[0].fronts).toEqual(m.fronts)
  expect(r.project.settings.drawer?.system).toBe('metal')
  const bad = { ...p, modules: [{ ...m, fronts: [{ id: 'x', kind: 'dolap' }] }] }
  expect(parseProjectFile(exportProject(bad as never)).ok).toBe(false)
  // Çekmece ayarı olmayan eski dosya da açılır
  const { drawer: _drawer, ...old } = DEFAULT_SETTINGS
  expect(parseProjectFile(exportProject({ ...project, settings: old })).ok).toBe(true)
})
