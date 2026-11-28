import { describe, expect, test } from 'vitest'
import { generateModuleParts, generateProjectParts, validateModule } from './generate'
import { createModule } from './modules/presets'
import { DEFAULT_SETTINGS as s } from './settings'
import type { CabinetModule, Project } from './types'

const base = (over: Partial<CabinetModule> = {}): CabinetModule => ({ ...createModule('kitchenBase'), ...over })

test('adet 3 olan alt dolapta 6 yan', () => {
  const { parts, errors } = generateModuleParts(base({ quantity: 3 }), s)
  expect(errors).toEqual([])
  expect(parts.find((p) => p.name === 'Yan')!.qty).toBe(6)
  expect(parts.find((p) => p.name === 'Kapak')!.qty).toBe(3)
})

describe('anlamsız ölçüler', () => {
  test('en 30 → hata, parça yok', () => {
    const r = generateModuleParts(base({ width: 30 }), s)
    expect(r.errors).toContain('En, iki yan kalınlığından büyük olmalı')
    expect(r.parts).toEqual([])
  })
  test('derinlik 0', () => {
    expect(validateModule(base({ depth: 0 }), s)[0]).toBe('En, boy ve derinlik sıfırdan büyük olmalı')
  })
  test('eksi raf ve kesirli adet', () => {
    const msg = 'Raf, dikme ve adet sıfır veya pozitif tam sayı olmalı (adet en az 1)'
    expect(validateModule(base({ shelves: -1 }), s)).toContain(msg)
    expect(validateModule(base({ quantity: 1.5 }), s)).toContain(msg)
    expect(validateModule(base({ quantity: 0 }), s)).toContain(msg)
  })
  test('boy ayaktan küçük', () => {
    expect(validateModule(base({ height: 110 }), s)).toContain('Boy, ayak ve taban/tavan kalınlığından büyük olmalı')
  })
  test('10 dikmeli 200 en → raf eksi', () => {
    expect(validateModule(base({ width: 200, dividers: 10 }), s)).toContain('Bu ölçülerle Raf ölçüsü sıfır veya eksi çıkıyor')
  })
  test('NaN değer hata verir', () => {
    expect(validateModule(base({ width: Number.NaN }), s)[0]).toBe('En, boy ve derinlik sıfırdan büyük olmalı')
  })
})

test('generateProjectParts: bozuk modül hatası adıyla gelir, sağlam modül parçaları döner', () => {
  const good = base({ name: 'Alt dolap 1' })
  const bad = base({ name: 'Bozuk', width: 30 })
  const p: Project = { schemaVersion: 1, id: 'p', name: 'x', customer: '', notes: '', createdAt: 0, updatedAt: 0, settings: s, modules: [good, bad] }
  const r = generateProjectParts(p)
  expect(r.errors).toEqual([{ moduleId: bad.id, moduleName: 'Bozuk', message: 'En, iki yan kalınlığından büyük olmalı' }])
  expect(r.parts.length).toBeGreaterThan(0)
  expect(r.parts.every((x) => x.moduleId === good.id)).toBe(true)
})

describe('ek parçalar', () => {
  const extra = (over = {}) => ({ id: 'e1', name: 'Baza', length: 560, width: 100, qty: 2, materialId: 'govde', note: 'arka baza', ...over })
  test('modül adediyle çarpılır, not taşınır', () => {
    const { parts, errors } = generateModuleParts(base({ quantity: 3, extraParts: [extra()] }), s)
    expect(errors).toEqual([])
    const p = parts.find((x) => x.name === 'Baza')!
    expect([p.length, p.width, p.qty, p.note, p.materialId]).toEqual([560, 100, 6, 'arka baza', 'govde'])
  })
  test('geçersiz ek parça', () => {
    expect(validateModule(base({ extraParts: [extra({ length: 0 })] }), s)).toContain('Ek parça ölçüleri ve adedi sıfırdan büyük olmalı')
    expect(validateModule(base({ extraParts: [extra({ qty: 1.5 })] }), s)).toContain('Ek parça ölçüleri ve adedi sıfırdan büyük olmalı')
  })
})

test('ek parçanın malzemesi silinmişse çökmez, hata verir', () => {
  const m = base({ extraParts: [{ id: 'e', name: 'X', length: 100, width: 100, qty: 1, materialId: 'silinmis', note: '' }] })
  expect(() => generateModuleParts(m, s)).not.toThrow()
  expect(generateModuleParts(m, s).errors).toContain('Ek parçanın malzemesi bulunamadı; malzemeyi yeniden seçin')
})
