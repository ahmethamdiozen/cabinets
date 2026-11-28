import { expect } from 'vitest'
import { sheetPlacements } from './guillotine'
import type { Layout, OptimizeInput, Rect } from './types'

const EPS = 1e-6

/** mulberry32 */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Bölge, hiçbir parçayı kesmeyen uçtan uca düz kesimlerle özyinelemeli olarak bölünebiliyor mu? */
export function isGuillotine(rects: Rect[], region: Rect, kerf: number): boolean {
  if (rects.length <= 1) return true
  for (const axis of ['x', 'y'] as const) {
    const size = axis === 'x' ? 'w' : 'h'
    const cuts = [...new Set(rects.map((r) => r[axis] + r[size]))]
    for (const c of cuts) {
      const a = rects.filter((r) => r[axis] + r[size] <= c + EPS)
      const b = rects.filter((r) => r[axis] >= c + kerf - EPS)
      if (a.length === 0 || b.length === 0 || a.length + b.length !== rects.length) continue
      const ra = { ...region, [size]: c - region[axis] }
      const rb = { ...region, [axis]: c + kerf, [size]: region[axis] + region[size] - c - kerf }
      if (isGuillotine(a, ra, kerf) && isGuillotine(b, rb, kerf)) return true
    }
  }
  return false
}

export function assertValidLayout(layout: Layout, input: OptimizeInput): void {
  const { sheetLength: L, sheetWidth: W, trim, kerf } = input
  const seen = new Map<string, number>()
  for (const u of layout.unplaced) seen.set(u.piece.id, (seen.get(u.piece.id) ?? 0) + 1)
  const byId = new Map(input.pieces.map((p) => [p.id, p]))
  for (const sheet of layout.sheets) {
    const pl = sheetPlacements(sheet)
    for (const p of pl) {
      seen.set(p.pieceId, (seen.get(p.pieceId) ?? 0) + 1)
      const piece = byId.get(p.pieceId)!
      expect(p.x).toBeGreaterThanOrEqual(trim - EPS)
      expect(p.y).toBeGreaterThanOrEqual(trim - EPS)
      expect(p.x + p.w).toBeLessThanOrEqual(L - trim + EPS)
      expect(p.y + p.h).toBeLessThanOrEqual(W - trim + EPS)
      if (p.rotated) expect([p.w, p.h]).toEqual([piece.width, piece.length])
      else expect([p.w, p.h]).toEqual([piece.length, piece.width])
      if (input.grained && piece.grainLocked) expect(p.rotated).toBe(false)
    }
    for (let i = 0; i < pl.length; i++)
      for (let j = i + 1; j < pl.length; j++) {
        const a = pl[i]
        const b = pl[j]
        const apart =
          a.x + a.w + kerf <= b.x + EPS || b.x + b.w + kerf <= a.x + EPS || a.y + a.h + kerf <= b.y + EPS || b.y + b.h + kerf <= a.y + EPS
        expect(apart, `çakışma: ${a.pieceId} / ${b.pieceId}`).toBe(true)
      }
    expect(isGuillotine(pl, { x: trim, y: trim, w: L - 2 * trim, h: W - 2 * trim }, kerf)).toBe(true)
  }
  for (const p of input.pieces) expect(seen.get(p.id), `parça ${p.id}`).toBe(1)
  expect(layout.stats.sheetCount).toBe(layout.sheets.length)
}
