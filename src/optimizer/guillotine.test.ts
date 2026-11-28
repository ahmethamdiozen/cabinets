import { describe, expect, test } from 'vitest'
import { packStrips, sheetPlacements } from './guillotine'
import { assertValidLayout, seededRandom } from './testUtils'
import type { OptimizeInput, Piece, Strategy } from './types'

const sheet = { sheetLength: 2800, sheetWidth: 2100, kerf: 3.2, trim: 10 }
const pieces = (n: number, length: number, width: number, grainLocked = false): Piece[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, label: String(i + 1), length, width, grainLocked }))
const input = (ps: Piece[], grained = false): OptimizeInput => ({ ...sheet, grained, pieces: ps })

const STRATEGIES: Strategy[] = (['along', 'across'] as const).flatMap((direction) =>
  (['longSide', 'area', 'shortSide'] as const).flatMap((sort) =>
    (['first', 'best'] as const).flatMap((fit) => (['min', 'max'] as const).map((stripOrient) => ({ direction, sort, fit, stripOrient }))),
  ),
)

describe('packStrips', () => {
  test('11 adet 720×560, max şerit → tek plaka', () => {
    const inp = input(pieces(11, 720, 560))
    const l = packStrips(inp, { direction: 'along', sort: 'area', fit: 'first', stripOrient: 'max' })
    expect(l.unplaced).toHaveLength(0)
    expect(l.stats.sheetCount).toBe(1)
    assertValidLayout(l, inp)
  })
  test('aynı girdi min şerit → iki plaka', () => {
    const inp = input(pieces(11, 720, 560))
    const l = packStrips(inp, { direction: 'along', sort: 'area', fit: 'first', stripOrient: 'min' })
    expect(l.stats.sheetCount).toBe(2)
    assertValidLayout(l, inp)
  })
  test('damarlı plakada kilitli 2500×300 döndürülmeden yerleşir', () => {
    const inp = input(pieces(1, 2500, 300, true), true)
    for (const st of STRATEGIES) {
      const [p] = sheetPlacements(packStrips(inp, st).sheets[0])
      expect(p.rotated).toBe(false)
      expect(p.w).toBe(2500)
    }
  })
  test('damarlı plakada kilitli 300×2500 → damar yönü nedeniyle yerleşmez', () => {
    const inp = input(pieces(1, 300, 2500, true), true)
    const l = packStrips(inp, STRATEGIES[0])
    expect(l.unplaced).toHaveLength(1)
    expect(l.unplaced[0].reason).toBe('grain')
    expect(l.sheets).toHaveLength(0)
  })
  test('plakadan büyük parça listelenir, diğerleri yine yerleşir', () => {
    const inp = input([...pieces(2, 720, 560), { id: 'big', label: '9', length: 2900, width: 560, grainLocked: false }])
    const l = packStrips(inp, STRATEGIES[0])
    expect(l.unplaced).toEqual([{ piece: inp.pieces[2], reason: 'tooLarge' }])
    expect(sheetPlacements(l.sheets[0])).toHaveLength(2)
  })
  test('parça yoksa plaka da yok', () => {
    const l = packStrips(input([]), STRATEGIES[0])
    expect(l.sheets).toEqual([])
    expect(l.stats).toMatchObject({ sheetCount: 0, wastePct: 0 })
  })
  test('artık parçalar ve fire hesaplanır', () => {
    const inp = input(pieces(1, 720, 560))
    const l = packStrips(inp, { direction: 'along', sort: 'area', fit: 'first', stripOrient: 'min' })
    expect(l.stats.wastePct).toBeCloseTo(1 - (720 * 560) / (2800 * 2100), 6)
    expect(l.sheets[0].offcuts.length).toBeGreaterThan(0)
    expect(l.stats.largestOffcutArea).toBeGreaterThan(0)
  })

  test('rastgele girdilerde bütün stratejiler geçerli giyotin yerleşim üretir', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const rnd = seededRandom(seed)
      const n = 5 + Math.floor(rnd() * 56)
      const grained = seed % 2 === 0
      const ps: Piece[] = Array.from({ length: n }, (_, i) => ({
        id: `r${i}`,
        label: String(i + 1),
        length: 50 + Math.round(rnd() * 1450),
        width: 50 + Math.round(rnd() * 1450),
        grainLocked: rnd() < 0.3,
      }))
      const inp = input(ps, grained)
      for (const st of STRATEGIES) assertValidLayout(packStrips(inp, st), inp)
    }
  })
})

test('isGuillotine fırıldak dizilimi reddeder, düz ızgarayı kabul eder', async () => {
  const { isGuillotine } = await import('./testUtils')
  const region = { x: 0, y: 0, w: 30, h: 30 }
  const pinwheel = [
    { x: 0, y: 0, w: 20, h: 10 },
    { x: 20, y: 0, w: 10, h: 20 },
    { x: 10, y: 20, w: 20, h: 10 },
    { x: 0, y: 10, w: 10, h: 20 },
  ]
  expect(isGuillotine(pinwheel, region, 0)).toBe(false)
  const grid = [
    { x: 0, y: 0, w: 15, h: 15 },
    { x: 15, y: 0, w: 15, h: 15 },
    { x: 0, y: 15, w: 30, h: 15 },
  ]
  expect(isGuillotine(grid, region, 0)).toBe(true)
})
