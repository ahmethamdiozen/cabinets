import { describe, expect, test } from 'vitest'
import { placedCabinets } from './placement'
import { tierOf, wallRuns } from './runs'
import { newAppliance } from './appliances'
import { mod, pl, project } from './testUtils'

const runs = (p: ReturnType<typeof project>) => wallRuns(p.layout!, placedCabinets(p))

describe('dolgu ve tezgah', () => {
  test('3 alt dolap, 35 mm ara: dolgu 35, sonra boşluk; tezgah dolgunun üstünden geçer', () => {
    const ms = [mod('kitchenBase'), mod('kitchenBase'), mod('kitchenBase')]
    const p = project(ms, [pl(ms[0], 0, 0), pl(ms[1], 600, 0), pl(ms[2], 1235, 0)])
    const r = runs(p)
    expect(r.gaps.map((g) => [g.wallIndex, g.row, g.u0, g.width, g.height, g.kind])).toEqual([
      [0, 'base', 1200, 35, 720, 'filler'],
      [0, 'base', 1835, 1165, 720, 'space'],
    ])
    expect(r.countertops).toEqual([{ wallIndex: 0, u0: 0, u1: 1835, length: 1835, depth: 606, bottom: 820, thickness: 40 }])
  })

  test('duvar ucuna 100 mm kalınca tezgah duvara kadar uzar', () => {
    const m = mod('kitchenBase')
    const r = runs(project([m], [pl(m, 2300, 0)]))
    expect(r.countertops[0]).toMatchObject({ u0: 2300, u1: 3000, length: 700 })
    expect(r.gaps.find((g) => g.u0 === 2900)).toMatchObject({ width: 100, kind: 'filler' })
  })

  test('L köşe: köşedeki dolabın tezgahı köşeye girer, diğeri onun önünden başlar', () => {
    const a = mod('kitchenBase')
    const b = mod('kitchenBase')
    // a, duvar 1'in sonunda köşede; b, duvar 2'de a'nın önüne (586 mm) dayalı.
    const r = runs(project([a, b], [pl(a, 2400, 0), pl(b, 3000, 586, 90)]))
    expect(r.countertops).toEqual([
      { wallIndex: 0, u0: 2400, u1: 3000, length: 600, depth: 606, bottom: 820, thickness: 40 },
      { wallIndex: 1, u0: 606, u1: 1186, length: 580, depth: 606, bottom: 820, thickness: 40 },
    ])
    // Köşe dolabı duvar 2'de dolgu sayılmaz; b ile duvar ucu arası boşluk.
    expect(r.gaps.filter((g) => g.wallIndex === 1).map((g) => [g.u0, g.kind])).toEqual([[1186, 'space']])
  })

  test('boy dolabı tezgahı böler', () => {
    const a = mod('kitchenBase')
    const t = mod('tall')
    const b = mod('kitchenBase')
    const r = runs(project([a, t, b], [pl(a, 0, 0), pl(t, 600, 0), pl(b, 1200, 0)]))
    expect(r.countertops.map((c) => [c.u0, c.u1])).toEqual([
      [0, 600],
      [1200, 1800],
    ])
  })

  test('üst dolaplar arası dolgu, pencere sınır olur', () => {
    const u1 = mod('kitchenWall')
    const u2 = mod('kitchenWall')
    const p = project([u1, u2], [pl(u1, 0, 0), pl(u2, 640, 0)])
    p.layout!.walls[0].openings.push({ id: 'w', kind: 'window', offset: 1400, width: 1000, height: 1200, sill: 950 })
    const r = runs(p)
    expect(r.countertops).toEqual([])
    expect(r.gaps.map((g) => [g.row, g.u0, g.width, g.kind])).toEqual([
      ['upper', 600, 40, 'filler'],
      ['upper', 1240, 160, 'space'],
    ])
  })

  test('serbest kutu yüksekliğine göre sıraya girer', () => {
    const c = mod('custom', { height: 800 })
    expect(tierOf(c, pl(c, 0, 0))).toBe('base')
    expect(tierOf(c, pl(c, 0, 0, 0, { elevation: 1500 }))).toBe('upper')
    expect(tierOf(mod('custom', { height: 2000 }), pl(c, 0, 0))).toBe('tall')
  })
})

describe('cihazlarla sıra', () => {
  test('bulaşık makinesinin üstünden tezgah geçer, solo fırın tezgahı böler, eviye sırayı bölmez', () => {
    const a = mod('kitchenBase')
    const b = mod('kitchenBase')
    const c = mod('kitchenBase')
    const p = project([a, b, c], [pl(a, 0, 0), pl(b, 1200, 0), pl(c, 2400, 0)])
    p.layout!.appliances = [
      newAppliance('dishwasher', p.layout!, { x: 600, y: 0, rotation: 0 }, 'dw'),
      newAppliance('cooker', p.layout!, { x: 1800, y: 0, rotation: 0 }, 'ck'),
      newAppliance('sink', p.layout!, { x: 0, y: 0, rotation: 0 }, 'sk'),
    ]
    const r = runs(p)
    expect(r.countertops.map((t) => [t.u0, t.u1])).toEqual([
      [0, 1800],
      [2400, 3000],
    ])
    expect(r.gaps).toEqual([])
  })
})

test('dolgular istenirse parça listesine ve kesime girer', async () => {
  const { generateProjectParts } = await import('../generate')
  const ms = [mod('kitchenBase'), mod('kitchenBase')]
  const p = project(ms, [pl(ms[0], 0, 0), pl(ms[1], 635, 0), pl(ms[1], 1300, 0, 0, { instance: 1 })])
  p.modules[1] = { ...ms[1], quantity: 2 }
  const before = generateProjectParts(p).parts.length
  p.layout!.fillers = { toParts: true, materialId: 'kapak' }
  const fillers = generateProjectParts(p).parts.filter((x) => x.name === 'Dolgu')
  expect(generateProjectParts(p).parts.length).toBe(before + 2)
  expect(fillers.map((f) => [f.length, f.width, f.materialId, f.note])).toEqual([
    [720, 35, 'kapak', 'Duvar 1, alt sıra'],
    [720, 65, 'kapak', 'Duvar 1, alt sıra'],
  ])
})

test('boy dolabının yanındaki dolgu iki sırada değil, bir kez ve boyunca sayılır', () => {
  const base = mod('kitchenBase', { width: 600 })
  const up = mod('kitchenWall', { width: 600 })
  const tall = mod('tall', { width: 565, height: 2100 })
  const p = project([base, up, tall], [pl(base, 0, 0), pl(up, 0, 0), pl(tall, 2400, 0)])
  const { gaps } = wallRuns(p.layout!, placedCabinets(p))
  const end = gaps.filter((g) => g.u0 === 2965)
  expect(end).toHaveLength(1)
  expect(end[0]).toMatchObject({ width: 35, kind: 'filler', y0: 0, y1: 2100 })
})
