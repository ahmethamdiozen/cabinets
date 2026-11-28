import type { ColumnLayout, Layout, OptimizeInput, Piece, Placement, Rect, SheetLayout, Strategy, StripLayout, Unplaced } from './types'

/**
 * Üç aşamalı şerit yerleşimi (daire testereye uygun giyotin kesim).
 *
 * Yerel eksenler: u = şerit boyunca, v = şeritler arası (along: u=x, v=y; across: u=y, v=x).
 * 1. aşama: plaka v yönünde şeritlere bölünür (her şerit uçtan uca kesim).
 * 2. aşama: şerit u yönünde sütunlara bölünür.
 * 3. aşama: sütundaki üst üste parçalar ayrılır (gerekirse parça eni ayrıca kırpılır).
 */

const MIN_OFFCUT = 50

interface Orientation {
  u: number
  v: number
  rotated: boolean
}

interface Item {
  piece: Piece
  o: Orientation
  v0: number
}

interface Column {
  u0: number
  width: number
  items: Item[]
}

interface Strip {
  v0: number
  height: number
  columns: Column[]
}

interface Sheet {
  strips: Strip[]
}

const sortKey: Record<Strategy['sort'], (p: Piece) => [number, number]> = {
  longSide: (p) => [Math.max(p.length, p.width), Math.min(p.length, p.width)],
  area: (p) => [p.length * p.width, Math.max(p.length, p.width)],
  shortSide: (p) => [Math.min(p.length, p.width), Math.max(p.length, p.width)],
}

const stackTop = (c: Column, kerf: number) => {
  const last = c.items[c.items.length - 1]
  return last.v0 + last.o.v + kerf
}
const nextColumnU = (s: Strip, kerf: number) => {
  const last = s.columns[s.columns.length - 1]
  return last.u0 + last.width + kerf
}
const nextStripV = (sh: Sheet, kerf: number) => {
  const last = sh.strips[sh.strips.length - 1]
  return last ? last.v0 + last.height + kerf : 0
}

export function packStrips(input: OptimizeInput, strategy: Strategy): Layout {
  const { sheetLength: L, sheetWidth: W, kerf, trim, grained } = input
  const along = strategy.direction === 'along'
  const U = (along ? L : W) - 2 * trim
  const V = (along ? W : L) - 2 * trim

  /** Parçanın izinli yönleri, yerel (u, v) ölçüleriyle. */
  const orientations = (p: Piece): Orientation[] => {
    const xy: { x: number; y: number; rotated: boolean }[] = [{ x: p.length, y: p.width, rotated: false }]
    if (!(grained && p.grainLocked) && p.length !== p.width) xy.push({ x: p.width, y: p.length, rotated: true })
    return xy.map((o) => (along ? { u: o.x, v: o.y, rotated: o.rotated } : { u: o.y, v: o.x, rotated: o.rotated }))
  }

  const unplaced: Unplaced[] = []
  const toPlace: Piece[] = []
  for (const p of input.pieces) {
    if (orientations(p).some((o) => o.u <= U && o.v <= V)) toPlace.push(p)
    else {
      const rotatedFits = (p.width <= L - 2 * trim && p.length <= W - 2 * trim)
      unplaced.push({ piece: p, reason: grained && p.grainLocked && rotatedFits ? 'grain' : 'tooLarge' })
    }
  }

  const key = sortKey[strategy.sort]
  toPlace.sort((a, b) => {
    const [a1, a2] = key(a)
    const [b1, b2] = key(b)
    return b1 - a1 || b2 - a2
  })

  const sheets: Sheet[] = []
  const pick = <T,>(cands: { c: T; waste: number }[]): T | undefined => {
    if (cands.length === 0) return undefined
    if (strategy.fit === 'first') return cands[0].c
    return cands.reduce((best, x) => (x.waste < best.waste ? x : best)).c
  }

  for (const piece of toPlace) {
    // Şerit yüksekliğini en iyi dolduran yön önce denensin.
    const os = orientations(piece).sort((a, b) => b.v - a.v)

    // 1) Var olan sütunun üstüne koy.
    const stackCands: { c: () => void; waste: number }[] = []
    for (const sh of sheets)
      for (const st of sh.strips)
        for (const col of st.columns) {
          const top = stackTop(col, kerf)
          for (const o of os)
            if (o.u <= col.width && top + o.v <= st.height)
              stackCands.push({ c: () => col.items.push({ piece, o, v0: top }), waste: st.height - top - o.v })
        }
    const stack = pick(stackCands)
    if (stack) {
      stack()
      continue
    }

    // 2) Var olan şeride yeni sütun aç.
    const colCands: { c: () => void; waste: number }[] = []
    for (const sh of sheets)
      for (const st of sh.strips) {
        const u0 = nextColumnU(st, kerf)
        for (const o of os)
          if (o.v <= st.height && u0 + o.u <= U)
            colCands.push({ c: () => st.columns.push({ u0, width: o.u, items: [{ piece, o, v0: 0 }] }), waste: st.height - o.v })
      }
    const col = pick(colCands)
    if (col) {
      col()
      continue
    }

    // 3) Yeni şerit (açık plakalarda yer varsa), 4) yoksa yeni plaka.
    const byPref = [...os].sort((a, b) => (strategy.stripOrient === 'min' ? a.v - b.v : b.v - a.v))
    const openStrip = (sh: Sheet): boolean => {
      const v0 = nextStripV(sh, kerf)
      const o = byPref.find((x) => v0 + x.v <= V && x.u <= U)
      if (!o) return false
      sh.strips.push({ v0, height: o.v, columns: [{ u0: 0, width: o.u, items: [{ piece, o, v0: 0 }] }] })
      return true
    }
    if (sheets.some(openStrip)) continue
    const sh: Sheet = { strips: [] }
    sheets.push(sh)
    openStrip(sh)
  }

  // Yerel koordinatlardan plaka koordinatlarına (tıraş payı dahil).
  const rect = (u: number, v: number, du: number, dv: number): Rect =>
    along ? { x: trim + u, y: trim + v, w: du, h: dv } : { x: trim + v, y: trim + u, w: dv, h: du }

  let cutCount = 0
  const layoutSheets: SheetLayout[] = sheets.map((sh) => {
    const offcuts: Rect[] = []
    const keep = (u: number, v: number, du: number, dv: number) => {
      if (du >= MIN_OFFCUT && dv >= MIN_OFFCUT) offcuts.push(rect(u, v, du, dv))
    }
    const strips: StripLayout[] = sh.strips.map((st) => {
      cutCount += 1
      const columns: ColumnLayout[] = st.columns.map((c) => {
        cutCount += 1
        const placements: Placement[] = c.items.map((it) => {
          cutCount += 1 + (it.o.u < c.width ? 1 : 0)
          return { ...rect(c.u0, st.v0 + it.v0, it.o.u, it.o.v), pieceId: it.piece.id, label: it.piece.label, rotated: it.o.rotated }
        })
        const top = stackTop(c, kerf)
        keep(c.u0, st.v0 + top, c.width, st.height - top)
        return { rect: rect(c.u0, st.v0, c.width, st.height), placements }
      })
      const end = nextColumnU(st, kerf)
      keep(end, st.v0, U - end, st.height)
      return { rect: rect(0, st.v0, U, st.height), columns }
    })
    const bottom = nextStripV(sh, kerf)
    keep(0, bottom, U, V - bottom)
    return { strips, offcuts }
  })

  const placedArea = toPlace.reduce((a, p) => a + p.length * p.width, 0)
  const last = layoutSheets[layoutSheets.length - 1]
  return {
    strategy,
    sheets: layoutSheets,
    unplaced,
    stats: {
      sheetCount: layoutSheets.length,
      wastePct: layoutSheets.length === 0 ? 0 : 1 - placedArea / (layoutSheets.length * L * W),
      cutCount,
      largestOffcutArea: last ? Math.max(0, ...last.offcuts.map((r) => r.w * r.h)) : 0,
    },
  }
}

export function sheetPlacements(sheet: SheetLayout): Placement[] {
  return sheet.strips.flatMap((s) => s.columns.flatMap((c) => c.placements))
}
