import { describe, expect, test } from 'vitest'
import { doorParts, doorRects, resolveDoorCount } from './doors'
import { createModule } from './modules/presets'
import { DEFAULT_SETTINGS as s } from './settings'
import type { CabinetModule, DoorConfig } from './types'

function box(width: number, height: number, door: DoorConfig, over: Partial<CabinetModule> = {}): CabinetModule {
  return { ...createModule('custom'), width, height, door, ...over }
}
const sizes = (m: CabinetModule) => doorParts(m, s).map((p) => [p.length, p.width, p.qty])

describe('kapak ölçüleri (boy × en × adet)', () => {
  test('tam bini tek kapak 600×720', () => {
    expect(sizes(box(600, 720, { kind: 'fullOverlay', count: 1 }))).toEqual([[717, 597, 1]])
  })
  test('tam bini 800×700 otomatik iki kapak', () => {
    expect(sizes(box(800, 700, { kind: 'fullOverlay' }))).toEqual([[697, 397, 2]])
  })
  test('çift kapak eşiği: 600 → 1, 601 → 2', () => {
    expect(resolveDoorCount(box(600, 720, { kind: 'fullOverlay' }), s)).toBe(1)
    expect(resolveDoorCount(box(601, 720, { kind: 'fullOverlay' }), s)).toBe(2)
  })
  test('yarım bini 600×720', () => {
    expect(sizes(box(600, 720, { kind: 'halfOverlay' }))).toEqual([[717, 579, 1]])
  })
  test('gömme tek ve çift', () => {
    expect(sizes(box(600, 720, { kind: 'inset' }))).toEqual([[678, 558, 1]])
    expect(sizes(box(600, 720, { kind: 'inset', count: 2 }))).toEqual([[678, 277.5, 2]])
  })
  test('tam bini, sağ kenar yarım bini', () => {
    expect(sizes(box(600, 720, { kind: 'fullOverlay', right: 'half' }))[0][1]).toBe(588)
  })
  test('sürgülü 1800×2400 iki kapak', () => {
    expect(sizes(box(1800, 2400, { kind: 'sliding', count: 2 }))).toEqual([[2324, 897, 2]])
  })
  test('alt dolap 600×820 ayak 100 → 717×597', () => {
    expect(sizes(createModule('kitchenBase'))).toEqual([[717, 597, 1]])
  })
  test('kapaksız modül kapak üretmez', () => {
    expect(doorParts(box(600, 720, { kind: 'none' }), s)).toEqual([])
  })
  test('kapak, kapak malzemesinden ve "Kapak" adıyla', () => {
    const [p] = doorParts(box(600, 720, { kind: 'fullOverlay' }), s)
    expect(p.name).toBe('Kapak')
    expect(p.materialId).toBe('kapak')
  })
})

test('kuşaklı alt dolapta sürgülü kapak boyu kuşağı hesaba katar', () => {
  const m = { ...createModule('kitchenBase'), width: 1200, door: { kind: 'sliding' as const, count: 2 } }
  expect(doorParts(m, s)[0].length).toBe(644)
})

describe('kapak yerleri (önden)', () => {
  test('tam bini tek kapak: kenarlardan yarım derz içeride, ölçüsü parça listesiyle aynı', () => {
    const m = box(600, 720, { kind: 'fullOverlay', count: 1 })
    expect(doorRects(m, s)).toEqual([{ x0: 1.5, x1: 598.5, y0: 1.5, y1: 718.5, layer: 0 }])
  })
  test('çift kapak arası orta derz', () => {
    const [a, b] = doorRects(box(800, 700, { kind: 'fullOverlay' }), s)
    expect(b.x0 - a.x1).toBe(3)
    expect(b.x1).toBe(798.5)
  })
  test('sürgülü kapaklar bindirmeli, sıra sıra iki rayda', () => {
    const [a, b] = doorRects(box(1800, 2400, { kind: 'sliding', count: 2 }), s)
    expect(a.x1 - b.x0).toBe(30)
    expect([a.layer, b.layer]).toEqual([0, 1])
  })
})
