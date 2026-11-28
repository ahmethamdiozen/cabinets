import { describe, expect, test } from 'vitest'
import { validateModule } from '../generate'
import { DEFAULT_SETTINGS as s } from '../settings'
import type { CabinetModule, Notch, Part } from '../types'
import { carcassParts } from './box'
import { NOTCH_PRESETS } from './notches'
import { createModule } from './presets'

const notch = (x: number, width: number, y: number, height: number, depth: number): Notch => ({ id: crypto.randomUUID(), x, width, y, height, depth })
const wall = (over: Partial<CabinetModule> = {}): CabinetModule => ({ ...createModule('kitchenWall'), width: 600, height: 700, depth: 320, ...over })

function part(parts: Part[], name: string): Part {
  const p = parts.find((x) => x.name === name)
  if (!p) throw new Error(`parça yok: ${name} — var olanlar: ${parts.map((x) => x.name).join(', ')}`)
  return p
}
const dims = (p: Part) => [p.length, p.width, p.qty]
const texts = (p: Part) => (p.notches ?? []).map((n) => n.text)

describe('Örnek 1: sağ arka köşede boydan boya kolon', () => {
  const parts = carcassParts(wall({ notches: [notch(500, 100, 0, 700, 100)] }), s)
  test('yanlar', () => {
    expect(dims(part(parts, 'Yan (sağ)'))).toEqual([700, 212, 1])
    expect(texts(part(parts, 'Yan (sağ)'))).toEqual([])
    expect(dims(part(parts, 'Yan (sol)'))).toEqual([700, 320, 1])
  })
  test('taban, tavan, raf kertikli', () => {
    for (const n of ['Taban', 'Tavan']) {
      expect(dims(part(parts, n))).toEqual([564, 320, 1])
      expect(texts(part(parts, n))).toEqual(['sağ arka köşeden 100 × 108 kertik'])
    }
    expect(dims(part(parts, 'Raf'))).toEqual([563, 300, 2])
    expect(texts(part(parts, 'Raf'))).toEqual(['sağ arka köşeden 99,5 × 108 kertik'])
  })
  test('kapama ve arkalıklar', () => {
    expect(dims(part(parts, 'Kertik kapama (dikey)'))).toEqual([700, 100, 1])
    const kb = part(parts, 'Kertik arkalığı')
    expect(dims(kb)).toEqual([696, 114, 1])
    expect(kb.materialId).toBe('arkalik')
    expect(dims(part(parts, 'Arkalık'))).toEqual([696, 498, 1])
  })
})

describe('Örnek 2: üstte boydan boya kiriş', () => {
  const parts = carcassParts(wall({ notches: [notch(0, 600, 550, 150, 100)] }), s)
  test('parçalar', () => {
    expect(dims(part(parts, 'Yan'))).toEqual([700, 320, 2])
    expect(texts(part(parts, 'Yan'))).toEqual(['üst arka köşeden 168 × 108 kertik'])
    expect(dims(part(parts, 'Tavan'))).toEqual([564, 212, 1])
    expect(dims(part(parts, 'Kertik kapama (yatay)'))).toEqual([600, 100, 1])
    expect(dims(part(parts, 'Kertik arkalığı'))).toEqual([164, 596, 1])
    expect(dims(part(parts, 'Arkalık'))).toEqual([548, 596, 1])
  })
})

test('kertiğe değen raf kertilmez, 1 mm kesen kertilir', () => {
  const touching = carcassParts(wall({ shelves: 1, notches: [notch(500, 100, 377, 323, 100)] }), s)
  expect(dims(part(touching, 'Raf'))).toEqual([563, 300, 1])
  expect(texts(part(touching, 'Raf'))).toEqual([])
  const cutting = carcassParts(wall({ shelves: 1, notches: [notch(500, 100, 376, 324, 100)] }), s)
  expect(texts(part(cutting, 'Raf'))).toHaveLength(1)
})

test('kuşaklı alt dolapta kiriş: arka kuşak düşer, eksi ölçü yok', () => {
  const m = { ...createModule('kitchenBase'), notches: [notch(0, 600, 620, 100, 150)] }
  expect(validateModule(m, s)).toEqual([])
  const parts = carcassParts(m, s)
  expect(dims(part(parts, 'Kuşak'))).toEqual([564, 100, 1])
  for (const p of parts) expect(p.length > 0 && p.width > 0).toBe(true)
})

describe('kertik doğrulaması', () => {
  test('derinlik dolap kadar', () => {
    expect(validateModule(wall({ notches: [notch(500, 100, 0, 700, 320)] }), s)).toContain('Kertik ölçüleri sıfırdan büyük, derinlik dolap derinliğinden küçük olmalı')
  })
  test('dışarı taşıyor', () => {
    expect(validateModule(wall({ notches: [notch(550, 100, 0, 700, 100)] }), s)).toContain('Kertik dolabın dışına taşıyor')
  })
  test('komşu kertikler', () => {
    expect(validateModule(wall({ notches: [notch(400, 100, 0, 700, 100), notch(500, 100, 0, 700, 100)] }), s)).toContain('Kertikler birbirine değmemeli')
  })
})

test('hızlı başlangıç: sağ arka kolon', () => {
  const m = wall()
  const n = NOTCH_PRESETS.find((p) => p.key === 'colRight')!.make(m, s)
  expect([n.x, n.width, n.y, n.height, n.depth]).toEqual([500, 100, 0, 700, 100])
  expect(NOTCH_PRESETS.map((p) => p.label)).toEqual(['Sağ arka köşede kolon', 'Sol arka köşede kolon', 'Üstte kiriş', 'Altta boru'])
})

test('iki kolonla üç parçaya bölünen arkalık soldan sağa numaralanır', () => {
  const parts = carcassParts(wall({ width: 1200, notches: [notch(300, 100, 0, 700, 100), notch(700, 100, 0, 700, 100)] }), s)
  const backs = parts.filter((p) => p.name.startsWith('Arkalık'))
  expect(backs.map((p) => [p.name, p.length, p.width])).toEqual([
    ['Arkalık (1)', 696, 298],
    ['Arkalık (2)', 696, 300],
    ['Arkalık (3)', 696, 398],
  ])
})

describe('kenara çok yakın veya çok derin kertik', () => {
  const near = 'Kertik kenara çok yakın: kenara yaslayın ya da en az 18 mm boşluk bırakın'
  test('soldan 10 mm', () => {
    expect(validateModule(wall({ notches: [notch(10, 100, 0, 700, 100)] }), s)).toContain(near)
  })
  test('üstten 5 mm boşluk bırakan kiriş', () => {
    expect(validateModule(wall({ notches: [notch(0, 600, 545, 150, 100)] }), s)).toContain(near)
  })
  test('tam 18 mm boşluk geçerli', () => {
    expect(validateModule(wall({ notches: [notch(18, 100, 0, 700, 100)] }), s)).toEqual([])
  })
  test('kertik arkalığı dolabın önüne taşacak kadar derin', () => {
    expect(validateModule(wall({ notches: [notch(500, 100, 0, 700, 315)] }), s)).toContain('Kertik ölçüleri sıfırdan büyük, derinlik dolap derinliğinden küçük olmalı')
  })
})
