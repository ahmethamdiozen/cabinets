import { expect, test } from 'vitest'
import { cutListJob, isValidRow, newCutListRow } from './cutList'
import { DEFAULT_SETTINGS } from './settings'
import type { CutList, CutListRow } from './types'

const row = (over: Partial<CutListRow>): CutListRow => ({ ...newCutListRow(), ...over })
const list = (rows: CutListRow[], grained = false): CutList => ({
  schemaVersion: 1, id: 'l', name: 'L', createdAt: 0, updatedAt: 0,
  material: { ...DEFAULT_SETTINGS.materials[0], grained }, kerf: 4, trim: 5, rows,
})

test('yeni satır boş ve adedi 1', () => {
  const r = newCutListRow()
  expect([r.length, r.width, r.qty, r.grainLocked, r.name]).toEqual([0, 0, 1, false, ''])
  expect(isValidRow(r)).toBe(false)
})

test('geçersiz satır numara tüketir ama hesaba girmez', () => {
  const { job, legend } = cutListJob(list([row({ length: 720, width: 560, qty: 2, name: 'Yan' }), row({}), row({ length: 400, width: 300 })]))
  expect(job!.input.pieces.map((p) => p.label)).toEqual(['1', '1', '3'])
  expect(legend.map((r) => r.no)).toEqual([1, 3])
  expect(legend[0].names).toEqual(['Yan'])
  expect(legend[1].names).toEqual([])
})

test('hepsi geçersizse iş yok', () => {
  expect(cutListJob(list([row({}), row({ length: 5, width: 5, qty: 0 })]))).toEqual({ job: null, legend: [] })
})

test('damar ve testere/tıraş listeden gelir', () => {
  const { job } = cutListJob(list([row({ length: 720, width: 560, grainLocked: true })], true))
  expect(job!.input).toMatchObject({ grained: true, kerf: 4, trim: 5, sheetLength: 2800, sheetWidth: 2100 })
  expect(job!.input.pieces[0].grainLocked).toBe(true)
  expect(job!.material.name).toBe('Sunta Beyaz 18')
})
