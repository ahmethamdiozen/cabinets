import { describe, expect, test } from 'vitest'
import type { Wall } from '../types'
import { closeRoom, closureGap, cornerPoints, defaultLayout, insidePolygon, interiorSide, isClosed, moveCorner, newWall, removeWall, wallOutlines, wallSegments } from './room'

const walls = (spec: [number, number][]): Wall[] => spec.map(([length, turn]) => newWall({ length, turn }))
const round = (p: { x: number; y: number }) => ({ x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100 })

describe('oda', () => {
  test('varsayılan oda 3000×2500 kapalı, içi sağda', () => {
    const w = defaultLayout().walls
    expect(closureGap(w)).toBeLessThan(1e-6)
    expect(isClosed(w)).toBe(true)
    expect(interiorSide(w)).toBe(1)
    expect(cornerPoints(w).map(round)).toEqual([
      { x: 0, y: 0 },
      { x: 3000, y: 0 },
      { x: 3000, y: 2500 },
      { x: 0, y: 2500 },
      { x: 0, y: 0 },
    ])
    const segs = wallSegments(w)
    expect(segs[0].normal).toEqual({ x: 0, y: 1 })
    expect(segs[1].normal).toEqual({ x: -1, y: 0 })
  })

  test('ölçü hatası kapanış farkı olarak görünür', () => {
    const w = walls([[3000, 0], [2500, 90], [2990, 90], [2500, 90]])
    expect(closureGap(w)).toBeCloseTo(10)
    expect(isClosed(w)).toBe(false)
  })

  test('sola dönen odada iç taraf solda', () => {
    const w = walls([[3000, 0], [2500, -90], [3000, -90], [2500, -90]])
    expect(interiorSide(w)).toBe(-1)
    const n = wallSegments(w)[0].normal
    expect([n.x + 0, n.y]).toEqual([0, -1])
  })

  test('L oda: içe dönük köşe sola dönüş, iç taraf yine sağda', () => {
    const w = walls([[4000, 0], [1500, 90], [1500, 90], [1500, -90], [2500, 90], [3000, 90]])
    expect(isClosed(w)).toBe(true)
    expect(interiorSide(w)).toBe(1)
  })

  test('odayı kapat: son duvar hesaplanır', () => {
    const closed = closeRoom(walls([[3000, 0], [2500, 90], [3000, 90]]))
    expect(closed).toHaveLength(4)
    expect(closed[3].length).toBe(2500)
    expect(closed[3].turn).toBe(90)
    expect(isClosed(closed)).toBe(true)
  })

  test('köşe sürükleme: 90°ye yakın yön yapışır, diğer köşeler yerinde', () => {
    const w = defaultLayout().walls
    // 2. köşeyi 50 mm sağa: yön 90°ye yapışır, hiçbir şey değişmez.
    const same = moveCorner(w, 2, { x: 3050, y: 2500 })
    expect(same.map((x) => [x.length, x.turn])).toEqual(w.map((x) => [x.length, x.turn]))
    // 2. köşeyi 300 mm aşağı: duvar 2 uzar, duvar 3 eğilir ama 3. köşe aynı yerde.
    const moved = moveCorner(w, 2, { x: 3000, y: 2800 })
    expect(moved[1].length).toBe(2800)
    const pts = cornerPoints(moved).map(round)
    expect(pts[3].x).toBeCloseTo(0, 0)
    expect(pts[3].y).toBeCloseTo(2500, 0)
    expect(moved.map((x) => x.id)).toEqual(w.map((x) => x.id))
  })

  test('duvar kalınlığı dışa, köşede gönyeli', () => {
    const [first] = wallOutlines(defaultLayout().walls)
    expect(first.map(round)).toEqual([
      { x: 0, y: 0 },
      { x: 3000, y: 0 },
      { x: 3200, y: -200 },
      { x: -200, y: -200 },
    ])
  })

  test('çokgen içi: sınır içeride sayılır', () => {
    const poly = cornerPoints(defaultLayout().walls).slice(0, -1)
    expect(insidePolygon({ x: 0, y: 100 }, poly)).toBe(true)
    expect(insidePolygon({ x: 1500, y: 1000 }, poly)).toBe(true)
    expect(insidePolygon({ x: 3300, y: 100 }, poly)).toBe(false)
  })
})

test('duvar silinince kalanların yönü korunur', () => {
  const w = defaultLayout().walls
  const r = removeWall(w, w[1].id)
  expect(r.map((x) => x.turn)).toEqual([0, 180, 90])
  expect(removeWall(w, w[0].id).map((x) => x.turn)).toEqual([90, 90, 90])
})
