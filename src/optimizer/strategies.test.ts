import { expect, test } from 'vitest'
import { ALL_STRATEGIES, compareLayouts, optimize } from './strategies'
import { seededRandom } from './testUtils'
import type { Layout, OptimizeInput, Piece } from './types'

const sheet = { sheetLength: 2800, sheetWidth: 2100, kerf: 3.2, trim: 10, grained: false }
const same = (n: number): Piece[] => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, label: '1', length: 720, width: 560, grainLocked: false }))

test('24 strateji, hepsi farklı', () => {
  expect(ALL_STRATEGIES).toHaveLength(24)
  expect(new Set(ALL_STRATEGIES.map((s) => JSON.stringify(s))).size).toBe(24)
})

test('optimize 11×(720×560) → tek plaka, iki yön de dolu', () => {
  const r = optimize({ ...sheet, pieces: same(11) })
  expect(r.best.stats.sheetCount).toBe(1)
  expect(r.byDirection.along.strategy.direction).toBe('along')
  expect(r.byDirection.across.strategy.direction).toBe('across')
})

const fake = (unplaced: number, sheetCount: number, largestOffcutArea = 0, cutCount = 0): Layout => ({
  strategy: ALL_STRATEGIES[0],
  sheets: [],
  unplaced: Array.from({ length: unplaced }, () => ({ piece: same(1)[0], reason: 'tooLarge' as const })),
  stats: { sheetCount, wastePct: 0, cutCount, largestOffcutArea },
})

test('compareLayouts sırası: yerleşmeyen, plaka, büyük artık, kesim', () => {
  expect(compareLayouts(fake(0, 5), fake(1, 1))).toBeLessThan(0)
  expect(compareLayouts(fake(0, 1), fake(0, 2))).toBeLessThan(0)
  expect(compareLayouts(fake(0, 1, 500), fake(0, 1, 100))).toBeLessThan(0)
  expect(compareLayouts(fake(0, 1, 100, 5), fake(0, 1, 100, 9))).toBeLessThan(0)
})

test('300 parça 3 saniyenin altında', () => {
  const rnd = seededRandom(7)
  const pieces: Piece[] = Array.from({ length: 300 }, (_, i) => ({
    id: `r${i}`, label: String(i), length: 50 + Math.round(rnd() * 1450), width: 50 + Math.round(rnd() * 1450), grainLocked: rnd() < 0.3,
  }))
  const input: OptimizeInput = { ...sheet, pieces }
  const t0 = performance.now()
  optimize(input)
  expect(performance.now() - t0).toBeLessThan(3000)
})
