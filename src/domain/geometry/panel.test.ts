import { describe, expect, test } from 'vitest'
import { applyCut, notchText, rectMinus, type PanelPiece, type Rect2 } from './panel'

const R = (u0: number, u1: number, v0: number, v1: number): Rect2 => ({ u0, u1, v0, v1 })
const panel = (): PanelPiece[] => [{ rect: R(0, 564, 0, 320), notches: [] }]
const area = (r: Rect2) => (r.u1 - r.u0) * (r.v1 - r.v0)

describe('applyCut', () => {
  test('köşe kesiği → kertik', () => {
    expect(applyCut(panel(), R(464, 564, 212, 320))).toEqual([{ rect: R(0, 564, 0, 320), notches: [R(464, 564, 212, 320)] }])
  })
  test('boydan boya kenarda → kısalır', () => {
    expect(applyCut(panel(), R(0, 564, 212, 320))).toEqual([{ rect: R(0, 564, 0, 212), notches: [] }])
  })
  test('boydan boya ortada → ikiye bölünür', () => {
    expect(applyCut(panel(), R(200, 300, 0, 320))).toEqual([
      { rect: R(0, 200, 0, 320), notches: [], split: 1 },
      { rect: R(300, 564, 0, 320), notches: [], split: 2 },
    ])
  })
  test('tamamını kaplıyor → düşer', () => {
    expect(applyCut(panel(), R(-10, 600, -10, 400))).toEqual([])
  })
  test('yalnız değiyor → aynen', () => {
    expect(applyCut(panel(), R(0, 564, 320, 330))).toEqual(panel())
  })
  test('kertik parçanın içine kırpılır', () => {
    expect(applyCut(panel(), R(464, 700, 212, 400))[0].notches).toEqual([R(464, 564, 212, 320)])
  })
})

describe('notchText', () => {
  test('yatay parça, sağ arka köşe', () => {
    expect(notchText(R(0, 564, 0, 320), R(464, 564, 212, 320), 'x', 'z')).toBe('sağ arka köşeden 100 × 108 kertik')
  })
  test('yan parça, üst arka köşe', () => {
    expect(notchText(R(0, 700, 0, 320), R(532, 700, 212, 320), 'y', 'z')).toBe('üst arka köşeden 168 × 108 kertik')
  })
  test('tek kenar', () => {
    expect(notchText(R(0, 564, 0, 320), R(200, 300, 212, 320), 'x', 'z')).toBe('arka kenardan, soldan 200 mm içeride, 100 × 108 kertik')
  })
  test('ondalık virgülle', () => {
    expect(notchText(R(18.5, 581.5, 20, 320), R(482, 581.5, 212, 320), 'x', 'z')).toBe('sağ arka köşeden 99,5 × 108 kertik')
  })
})

test('rectMinus: alan korunur, parçalar örtüşmez', () => {
  const r = R(0, 564, 0, 320)
  const holes = [R(464, 564, 212, 320), R(100, 200, 250, 320)]
  const parts = rectMinus(r, holes)
  const total = parts.reduce((a, p) => a + area(p), 0)
  expect(total).toBeCloseTo(area(r) - holes.reduce((a, h) => a + area(h), 0), 6)
  for (let i = 0; i < parts.length; i++)
    for (let j = i + 1; j < parts.length; j++) {
      const a = parts[i]
      const b = parts[j]
      const overlap = Math.min(a.u1, b.u1) - Math.max(a.u0, b.u0) > 1e-9 && Math.min(a.v1, b.v1) - Math.max(a.v0, b.v0) > 1e-9
      expect(overlap).toBe(false)
    }
})
