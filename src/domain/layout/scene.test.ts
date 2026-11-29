import { expect, test } from 'vitest'
import { insidePolygon } from './room'
import { placedCabinets } from './placement'
import { wallRuns } from './runs'
import { buildScene } from './scene'
import { newAppliance } from './appliances'
import { mod, pl, project } from './testUtils'

const scene = (p: ReturnType<typeof project>) => {
  const placed = placedCabinets(p)
  return buildScene(p, placed, wallRuns(p.layout!, placed).countertops)
}

test('alt dolap: gövde parçaları, ayak, kapak, kulp ve tezgah; hepsi plan izinde', () => {
  const a = mod('kitchenBase')
  const p = project([a], [pl(a, 600, 0)])
  const s = scene(p)
  const kinds = s.map((x) => x.kind)
  expect(kinds.filter((k) => k === 'door')).toHaveLength(1)
  expect(kinds.filter((k) => k === 'handle')).toHaveLength(1)
  expect(kinds.filter((k) => k === 'plinth')).toHaveLength(1)
  expect(kinds.filter((k) => k === 'countertop')).toHaveLength(1)
  const fp = placedCabinets(p)[0].corners
  for (const x of s.filter((x) => x.kind === 'carcass' || x.kind === 'door' || x.kind === 'plinth')) for (const v of x.poly) expect(insidePolygon(v, fp, 0.01)).toBe(true)
  // Kapak, gövdenin önünde: y = 568..586 bandında; ayak 100 mm.
  const door = s.find((x) => x.kind === 'door')!
  expect(Math.min(...door.poly.map((v) => v.y))).toBeCloseTo(568)
  expect(Math.max(...door.poly.map((v) => v.y))).toBeCloseTo(586)
  expect([door.y0, door.y1]).toEqual([101.5, 818.5])
  const plinth = s.find((x) => x.kind === 'plinth')!
  expect([plinth.y0, plinth.y1]).toEqual([0, 100])
})

test('pencereli duvar dilimlenir: altı ve üstü dolu, boşluk yok', () => {
  const p = project([], [])
  p.layout!.walls[0].openings.push({ id: 'o', kind: 'window', offset: 1000, width: 1200, height: 1200, sill: 950 })
  const walls = scene(p).filter((x) => x.kind === 'wall')
  const w0 = walls.filter((x) => x.poly.every((v) => v.y <= 0.001))
  expect(w0.map((x) => [x.y0, x.y1])).toEqual([
    [0, 2600],
    [0, 950],
    [2150, 2600],
    [0, 2600],
  ])
  // Toplam: 4 duvar + pencere yüzünden 3 ek dilim
  expect(walls).toHaveLength(7)
})

test('yerleşimi olmayan proje boş sahne verir', () => {
  expect(buildScene({ ...project([], []), layout: undefined }, [], [])).toEqual([])
})

test('eviye altındaki tezgahın üstüne oturur; her cihaz türü çizilir', () => {
  const a = mod('kitchenBase')
  const p = project([a], [pl(a, 0, 0)])
  p.layout!.countertop.thickness = 30
  p.layout!.appliances = (['fridge', 'dishwasher', 'washer', 'cooker', 'cooktop', 'hood'] as const).map((k, i) => newAppliance(k, p.layout!, { x: 600 + i * 400, y: 1200, rotation: 0 }))
  p.layout!.appliances.push(newAppliance('sink', p.layout!, { x: 0, y: 0, rotation: 0 }, 'sink'))
  const s = scene(p).filter((x) => ['appliance', 'metal', 'glass'].includes(x.kind))
  expect(s.length).toBeGreaterThan(15)
  const sinkBase = Math.min(...scene(p).filter((x) => x.kind === 'metal' && x.poly.every((v) => v.y <= 600 && v.x <= 800)).map((x) => x.y0))
  expect(sinkBase).toBe(850)
})
