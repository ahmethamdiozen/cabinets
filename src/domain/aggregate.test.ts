import { expect, test } from 'vitest'
import { aggregateParts, buildCutJobs } from './aggregate'
import { generateModuleParts } from './generate'
import { createModule } from './modules/presets'
import { DEFAULT_SETTINGS as s } from './settings'
import type { Part } from './types'

const part = (over: Partial<Part>): Part => ({
  moduleId: 'm', moduleName: 'Alt dolap 1', name: 'Yan', length: 720, width: 560, qty: 1, materialId: 'govde', grainLocked: false, ...over,
})

test('kilitsiz 564×560 ve 560×564 aynı satırda birleşir', () => {
  const rows = aggregateParts([part({ name: 'Taban', length: 564, width: 560 }), part({ name: 'Raf', length: 560, width: 564, qty: 2 })])
  expect(rows).toHaveLength(1)
  expect(rows[0]).toMatchObject({ length: 564, width: 560, qty: 3, names: ['Alt dolap 1 – Taban', 'Alt dolap 1 – Raf'] })
})

test('kilitli 720×560 ve 560×720 ayrı satır', () => {
  const rows = aggregateParts([part({ grainLocked: true }), part({ grainLocked: true, length: 560, width: 720 })])
  expect(rows).toHaveLength(2)
})

test('aynı isimler tekrarlanmaz', () => {
  const rows = aggregateParts([part({}), part({})])
  expect(rows[0].names).toEqual(['Alt dolap 1 – Yan'])
  expect(rows[0].qty).toBe(2)
})

test('malzemeler ayrı satır, no sıralı ve benzersiz', () => {
  const rows = aggregateParts([part({ materialId: 'kapak' }), part({}), part({ length: 100, width: 50 })])
  expect(rows.map((r) => r.materialId)).toEqual(['govde', 'govde', 'kapak'])
  expect(rows.map((r) => r.no)).toEqual([1, 2, 3])
  expect(rows[0].length).toBe(720) // alan ↓
})

test('buildCutJobs: alt dolap → malzeme başına iş', () => {
  const { parts } = generateModuleParts(createModule('kitchenBase'), s)
  const jobs = buildCutJobs(aggregateParts(parts), s)
  expect(jobs.map((j) => j.material.id)).toEqual(['arkalik', 'govde', 'kapak'])
  const govde = jobs[1].input
  expect(govde.pieces).toHaveLength(6)
  expect(govde).toMatchObject({ kerf: 3.2, trim: 10, sheetLength: 2800, sheetWidth: 2100, grained: false })
  expect(jobs[0].input.pieces).toHaveLength(1)
  expect(jobs[2].input.pieces).toHaveLength(1)
  const ids = govde.pieces.map((p) => p.id)
  expect(new Set(ids).size).toBe(6)
  expect(govde.pieces[0].label).toMatch(/^\d+$/)
})

test('kertikli ve kertiksiz aynı ölçü ayrı satır; notlar toplanır', () => {
  const n = { u0: 464, u1: 564, v0: 212, v1: 320, text: 'sağ arka köşeden 100 × 108 kertik' }
  const rows = aggregateParts([part({ length: 564, width: 320 }), part({ length: 564, width: 320, notches: [n], note: 'dikkat' })])
  expect(rows).toHaveLength(2)
  const notched = rows.find((r) => r.notches.length > 0)!
  expect(notched.notes).toEqual(['dikkat'])
  expect(rows.find((r) => r.notches.length === 0)!.notes).toEqual([])
})

test('kertikli kilitsiz parça döndürülerek normalize edilince kertik de döner', () => {
  const n = { u0: 212, u1: 320, v0: 464, v1: 564, text: 't' }
  const [r] = aggregateParts([part({ length: 320, width: 564, notches: [n] })])
  expect([r.length, r.width]).toEqual([564, 320])
  expect(r.notches[0]).toMatchObject({ u0: 464, u1: 564, v0: 212, v1: 320 })
})

test('buildCutJobs kertikleri taşır', () => {
  const n = { u0: 464, u1: 564, v0: 212, v1: 320, text: 't' }
  const jobs = buildCutJobs(aggregateParts([part({ length: 564, width: 320, notches: [n] })]), s)
  expect(jobs[0].input.pieces[0].notches).toEqual([{ u0: 464, u1: 564, v0: 212, v1: 320 }])
})
