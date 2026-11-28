import { describe, expect, test } from 'vitest'
import { DEFAULT_SETTINGS } from '../settings'
import type { CabinetModule, Part, Settings } from '../types'
import { carcassParts } from './box'
import { createModule } from './presets'

const s = DEFAULT_SETTINGS

function find(parts: Part[], name: string): Part {
  const p = parts.find((x) => x.name === name)
  if (!p) throw new Error(`parça yok: ${name} — var olanlar: ${parts.map((x) => x.name).join(', ')}`)
  return p
}
const dims = (p: Part) => [p.length, p.width, p.qty]

function mod(kind: Parameters<typeof createModule>[0], over: Partial<CabinetModule> = {}): CabinetModule {
  return { ...createModule(kind), ...over }
}

describe('alt dolap 600×820×560 (ayak 100)', () => {
  test('yanlar boydan', () => {
    const parts = carcassParts(mod('kitchenBase'), s)
    expect(dims(find(parts, 'Yan'))).toEqual([720, 560, 2])
    expect(dims(find(parts, 'Taban'))).toEqual([564, 560, 1])
    expect(dims(find(parts, 'Kuşak'))).toEqual([564, 100, 2])
    expect(dims(find(parts, 'Raf'))).toEqual([563, 540, 1])
    const back = find(parts, 'Arkalık')
    expect(dims(back)).toEqual([716, 596, 1])
    expect(back.materialId).toBe('arkalik')
    expect(parts.find((p) => p.name === 'Tavan')).toBeUndefined()
  })
  test('taban/tavan boydan', () => {
    const parts = carcassParts(mod('kitchenBase', { join: 'topBottomFull' }), s)
    expect(dims(find(parts, 'Taban'))).toEqual([600, 560, 1])
    expect(dims(find(parts, 'Yan'))).toEqual([702, 560, 2])
    expect(dims(find(parts, 'Kuşak'))).toEqual([564, 100, 2])
  })
})

describe('üst dolap 800×700×320', () => {
  const base = { width: 800 }
  test('yanlar boydan', () => {
    const parts = carcassParts(mod('kitchenWall', base), s)
    expect(dims(find(parts, 'Yan'))).toEqual([700, 320, 2])
    expect(dims(find(parts, 'Taban'))).toEqual([764, 320, 1])
    expect(dims(find(parts, 'Tavan'))).toEqual([764, 320, 1])
    expect(dims(find(parts, 'Raf'))).toEqual([763, 300, 2])
    expect(dims(find(parts, 'Arkalık'))).toEqual([696, 796, 1])
  })
  test('taban/tavan boydan', () => {
    const parts = carcassParts(mod('kitchenWall', { ...base, join: 'topBottomFull' }), s)
    expect(dims(find(parts, 'Taban'))).toEqual([800, 320, 1])
    expect(dims(find(parts, 'Tavan'))).toEqual([800, 320, 1])
    expect(dims(find(parts, 'Yan'))).toEqual([664, 320, 2])
  })
})

test('gardırop 1200×2400×580, 1 dikme, 3 raf/bölme', () => {
  const parts = carcassParts(mod('wardrobe'), s)
  expect(dims(find(parts, 'Orta dikme'))).toEqual([2364, 580, 1])
  expect(dims(find(parts, 'Raf'))).toEqual([572, 560, 6])
})

test('damarlı gövde malzemesinde gövde parçaları kilitli, arkalık değil', () => {
  const grained: Settings = {
    ...s,
    materials: s.materials.map((m) => (m.id === 'govde' ? { ...m, grained: true } : m)),
  }
  const parts = carcassParts(mod('kitchenWall'), grained)
  for (const p of parts) expect(p.grainLocked).toBe(p.name !== 'Arkalık')
})

test('createModule ön ayarları ve isim', () => {
  const m = createModule('kitchenBase', 3)
  expect(m.name).toBe('Alt dolap 3')
  expect([m.width, m.height, m.depth, m.plinthHeight]).toEqual([600, 820, 560, 100])
  expect(m.hasTop).toBe(false)
  expect(m.topRails).toBe(true)
  const w = createModule('wardrobe')
  expect(w.door).toEqual({ kind: 'sliding', count: 2 })
  expect(createModule('custom').door.kind).toBe('none')
})

test('kuşaklı alt dolapta orta dikme kuşak altında biter (1000×820×560, 1 dikme)', () => {
  const parts = carcassParts(mod('kitchenBase', { width: 1000, dividers: 1 }), s)
  expect(dims(find(parts, 'Orta dikme'))).toEqual([684, 560, 1])
})

test('ondalıklı ölçülerde raflar bölmelere göre ayrışmaz ve Aşama 1 ölçüsünü verir', () => {
  const st: Settings = { ...s, shelfSideClearance: 0.3 }
  expect(dims(find(carcassParts(mod('wardrobe', { width: 301, dividers: 3 }), st), 'Raf'))).toEqual([52.5, 560, 12])
  for (let W = 300; W <= 700; W++) {
    const parts = carcassParts(mod('wardrobe', { width: W, dividers: 3 }), st).filter((p) => p.name.startsWith('Raf'))
    expect(parts.map((p) => p.name), `W=${W}`).toEqual(['Raf'])
  }
})
