export interface Piece {
  id: string
  label: string
  length: number
  width: number
  grainLocked: boolean
}

export interface OptimizeInput {
  sheetLength: number
  sheetWidth: number
  grained: boolean
  kerf: number
  trim: number
  pieces: Piece[]
}

/** boyuna | enine (ilk kesimler plakanın uzun kenarına paralel | dik) */
export type Direction = 'along' | 'across'

export interface Strategy {
  direction: Direction
  sort: 'longSide' | 'area' | 'shortSide'
  fit: 'first' | 'best'
  stripOrient: 'min' | 'max'
}

/** x = plaka uzunluğu yönü, y = plaka eni yönü */
export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** rotated: piece.length y ekseninde */
export interface Placement extends Rect {
  pieceId: string
  label: string
  rotated: boolean
}

export interface ColumnLayout {
  rect: Rect
  placements: Placement[]
}

export interface StripLayout {
  rect: Rect
  columns: ColumnLayout[]
}

export interface SheetLayout {
  strips: StripLayout[]
  offcuts: Rect[]
}

export interface Unplaced {
  piece: Piece
  reason: 'tooLarge' | 'grain'
}

export interface Layout {
  strategy: Strategy
  sheets: SheetLayout[]
  unplaced: Unplaced[]
  stats: { sheetCount: number; wastePct: number; cutCount: number; largestOffcutArea: number }
}

export interface OptimizeResult {
  best: Layout
  byDirection: Record<Direction, Layout>
}
