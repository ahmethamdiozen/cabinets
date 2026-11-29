import { expect, test } from 'vitest'
import { DEFAULT_SETTINGS as s } from '../settings'
import type { Wall } from '../types'
import { wallElevation } from './elevation'
import { placedCabinets, placeOnWall } from './placement'
import { newWall, wallSegments } from './room'
import { wallRuns } from './runs'
import { mod, pl, project } from './testUtils'

const elev = (p: ReturnType<typeof project>, i: number) => {
  const placed = placedCabinets(p)
  return wallElevation(p.layout!, s, placed, i, wallRuns(p.layout!, placed))
}

test('alt + üst dolap, dolgu ve tezgah duvar görünüşünde', () => {
  const a = mod('kitchenBase')
  const b = mod('kitchenBase')
  const u = mod('kitchenWall')
  const p = project([a, b, u], [pl(a, 0, 0), pl(b, 630, 0), pl(u, 0, 0)])
  const e = elev(p, 0)
  expect(e.length).toBe(3000)
  expect(e.cabinets.map((c) => [c.x0, c.x1, c.y0, c.y1, c.carcassY0])).toEqual([
    [0, 600, 0, 820, 100],
    [630, 1230, 0, 820, 100],
    [0, 600, 1450, 2150, 1450],
  ])
  // Tam bini kapak: gövde altından 1,5 mm yukarıda, 717 boy.
  expect(e.cabinets[0].doors).toEqual([{ kind: 'door', x0: 1.5, x1: 598.5, y0: 101.5, y1: 818.5 }])
  expect(e.fillers).toEqual([{ x0: 600, x1: 630, y0: 0, y1: 820, width: 30 }])
  expect(e.countertops).toEqual([{ x0: 0, x1: 1230, y0: 820, y1: 860 }])
  expect(e.chains).toEqual([
    { row: 'base', ticks: [0, 600, 630, 1230, 3000] },
    { row: 'upper', ticks: [0, 600, 3000] },
  ])
})

test('köşedeki dolap yan duvarda yandan görünür', () => {
  const a = mod('kitchenBase')
  const p = project([a], [pl(a, 2400, 0)])
  const e = elev(p, 1)
  expect(e.cabinets).toEqual([])
  expect(e.sides).toEqual([{ x0: 0, x1: 586, y0: 0, y1: 820 }])
})

test('sola dönen odada görünüş aynalanır: içeriden bakınca duvar başı sağda', () => {
  const walls: Wall[] = [newWall({ length: 3000, turn: 0 }), newWall({ length: 2500, turn: -90 }), newWall({ length: 3000, turn: -90 }), newWall({ length: 2500, turn: -90 })]
  const a = mod('kitchenBase')
  const seg = wallSegments(walls)[0]
  const p = project([a], [{ ...pl(a, 0, 0), ...placeOnWall(seg, 0, 600) }], walls)
  const e = elev(p, 0)
  expect(e.cabinets.map((c) => [c.x0, c.x1])).toEqual([[2400, 3000]])
})

test('kapaksız dolapta raflar görünür', () => {
  const c = mod('custom')
  const e = elev(project([c], [pl(c, 0, 0)]), 0)
  expect(e.cabinets[0].doors).toEqual([])
  expect(e.cabinets[0].parts.length).toBeGreaterThan(3)
})
