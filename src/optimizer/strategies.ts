import { packStrips } from './guillotine'
import type { Direction, Layout, OptimizeInput, OptimizeResult, Strategy } from './types'

export const ALL_STRATEGIES: Strategy[] = (['along', 'across'] as const).flatMap((direction) =>
  (['longSide', 'area', 'shortSide'] as const).flatMap((sort) =>
    (['first', 'best'] as const).flatMap((fit) => (['min', 'max'] as const).map((stripOrient) => ({ direction, sort, fit, stripOrient }))),
  ),
)

/** Negatif: a daha iyi. Sıra: yerleşmeyen ↑, plaka ↑, son plakadaki en büyük artık ↓, kesim ↑. */
export function compareLayouts(a: Layout, b: Layout): number {
  return (
    a.unplaced.length - b.unplaced.length ||
    a.stats.sheetCount - b.stats.sheetCount ||
    b.stats.largestOffcutArea - a.stats.largestOffcutArea ||
    a.stats.cutCount - b.stats.cutCount
  )
}

export function optimize(input: OptimizeInput): OptimizeResult {
  const bestOf = (dir: Direction): Layout =>
    ALL_STRATEGIES.filter((s) => s.direction === dir)
      .map((s) => packStrips(input, s))
      .reduce((best, l) => (compareLayouts(l, best) < 0 ? l : best))
  const along = bestOf('along')
  const across = bestOf('across')
  return { best: compareLayouts(across, along) < 0 ? across : along, byDirection: { along, across } }
}
