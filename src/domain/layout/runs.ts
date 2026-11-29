import type { CabinetModule, Layout, Placement } from '../types'
import { attachedWall, toWall, type Placed } from './placement'
import { wallSegments, type WallSegment } from './room'
import { clean } from './vec'

/** Bu genişliğe kadar boşluk dolgu (pervaz) ile kapatılır; büyüğü cihaz/boş yer sayılır. */
export const FILLER_MAX = 150
const TOUCH = 0.5

export type Tier = 'base' | 'upper' | 'tall'
export type Row = 'base' | 'upper'

/** Alt sıra (tezgah altı), üst sıra (asma) ya da boy (ikisini de keser). */
export function tierOf(m: CabinetModule, pl: Placement): Tier {
  switch (m.kind) {
    case 'kitchenBase':
      return 'base'
    case 'kitchenWall':
      return 'upper'
    case 'tall':
    case 'wardrobe':
      return 'tall'
    case 'custom':
      return pl.elevation >= 1000 ? 'upper' : m.height <= 1000 ? 'base' : 'tall'
  }
}

export interface Gap {
  wallIndex: number
  row: Row
  u0: number
  u1: number
  width: number
  /** Yanındaki dolabın gövde yüksekliği (ayak hariç) */
  height: number
  kind: 'filler' | 'space'
  /** Sıranın yerden yükseklik bandı (çizim için) */
  y0: number
  y1: number
}

export interface Countertop {
  wallIndex: number
  u0: number
  u1: number
  length: number
  depth: number
  /** Tezgahın alt yüzü, yerden */
  bottom: number
  thickness: number
}

interface Item {
  u0: number
  u1: number
  kind: 'own' | 'foreign' | 'opening'
  tier?: Tier
  placed?: Placed
}

const span = (seg: WallSegment, p: Placed) => {
  const ws = p.corners.map((c) => toWall(seg, c))
  return {
    u0: Math.min(...ws.map((x) => x.u)),
    u1: Math.max(...ws.map((x) => x.u)),
    w0: Math.min(...ws.map((x) => x.w)),
    w1: Math.max(...ws.map((x) => x.w)),
  }
}

const vOverlap = (a0: number, a1: number, b0: number, b1: number) => Math.min(a1, b1) - Math.max(a0, b0) > TOUCH
const top = (p: Placed) => p.placement.elevation + p.dims.height
const carcassHeight = (p: Placed) => p.module.height - p.module.plinthHeight

/** Bir duvarın bir sırasında (alt/üst) duvar boyunca dizilen engeller. */
function rowItems(seg: WallSegment, row: Row, placed: Placed[], own: Map<string, number>): { items: Item[]; primary: Placed[]; y0: number; y1: number } | null {
  const inRow = (t: Tier) => t === row || t === 'tall'
  const mine = placed.filter((p) => own.get(p.placement.id) === seg.index && inRow(tierOf(p.module, p.placement)))
  const primary = mine.filter((p) => tierOf(p.module, p.placement) === row)
  if (primary.length === 0) return null
  const y0 = row === 'base' ? 0 : Math.min(...primary.map((p) => p.placement.elevation))
  const y1 = Math.max(...primary.map(top))
  const band = Math.max(...primary.map((p) => p.dims.depth))
  const clip = (it: Item): Item | null => {
    const u0 = Math.max(0, it.u0)
    const u1 = Math.min(seg.length, it.u1)
    return u1 - u0 > TOUCH ? { ...it, u0: clean(u0), u1: clean(u1) } : null
  }
  const items: Item[] = []
  for (const p of placed) {
    if (!vOverlap(p.placement.elevation, top(p), y0, y1)) continue
    const tier = tierOf(p.module, p.placement)
    const s = span(seg, p)
    const isMine = mine.includes(p)
    if (!isMine && (s.w1 <= TOUCH || s.w0 >= band - TOUCH)) continue
    if (!isMine && own.get(p.placement.id) === seg.index) continue
    const it = clip({ u0: s.u0, u1: s.u1, kind: isMine ? 'own' : 'foreign', tier, placed: p })
    if (it) items.push(it)
  }
  for (const o of seg.wall.openings) {
    if (!vOverlap(o.sill, o.sill + o.height, y0, y1)) continue
    const it = clip({ u0: o.offset, u1: o.offset + o.width, kind: 'opening' })
    if (it) items.push(it)
  }
  return { items: items.sort((a, b) => a.u0 - b.u0 || a.u1 - b.u1), primary, y0, y1 }
}

function gapsOf(seg: WallSegment, row: Row, items: Item[], y0: number, y1: number): Gap[] {
  const gaps: Gap[] = []
  const push = (u0: number, u1: number, left: Item | null, right: Item | null) => {
    const owns = [left, right].filter((x): x is Item => !!x && x.kind === 'own')
    if (owns.length === 0 || u1 - u0 <= TOUCH) return
    const width = clean(u1 - u0)
    gaps.push({ wallIndex: seg.index, row, u0: clean(u0), u1: clean(u1), width, height: Math.max(...owns.map((o) => carcassHeight(o.placed!))), kind: width <= FILLER_MAX ? 'filler' : 'space', y0, y1 })
  }
  let cursor = 0
  let prev: Item | null = null
  for (const it of items) {
    if (it.u0 > cursor + TOUCH) push(cursor, it.u0, prev, it)
    if (it.u1 >= cursor) {
      cursor = it.u1
      prev = it
    }
  }
  push(cursor, seg.length, prev, null)
  return gaps
}

function countertopsOf(seg: WallSegment, items: Item[], layout: Layout): Countertop[] {
  const { overhang, thickness } = layout.countertop
  const bases = items.filter((it) => it.kind === 'own' && it.tier === 'base')
  const runs: Item[][] = []
  for (const it of bases) {
    const run = runs[runs.length - 1]
    const last = run?.[run.length - 1]
    const blocked = last && items.some((o) => !bases.includes(o) && o.u1 > last.u1 + TOUCH && o.u0 < it.u0 - TOUCH)
    if (last && !blocked && it.u0 - last.u1 <= FILLER_MAX) run.push(it)
    else runs.push([it])
  }
  return runs.map((run) => {
    const r0 = Math.min(...run.map((x) => x.u0))
    const r1 = Math.max(...run.map((x) => x.u1))
    const others = items.filter((o) => !run.includes(o))
    const before = others.filter((o) => o.u1 <= r0 + TOUCH).sort((a, b) => b.u1 - a.u1)[0]
    const after = others.filter((o) => o.u0 >= r1 - TOUCH).sort((a, b) => a.u0 - b.u0)[0]
    const cornerTop = (o: Item) => o.kind === 'foreign' && o.tier === 'base'
    let u0 = r0
    if (r0 - (before?.u1 ?? 0) <= FILLER_MAX) u0 = !before ? 0 : cornerTop(before) ? Math.max(before.u1 + overhang, 0) : before.u1
    let u1 = r1
    if ((after?.u0 ?? seg.length) - r1 <= FILLER_MAX) u1 = !after ? seg.length : cornerTop(after) ? Math.min(after.u0 - overhang, seg.length) : after.u0
    const ps = run.map((x) => x.placed!)
    return {
      wallIndex: seg.index,
      u0: clean(u0),
      u1: clean(u1),
      length: clean(u1 - u0),
      depth: clean(Math.max(...ps.map((p) => p.dims.depth)) + overhang),
      bottom: Math.max(...ps.map(top)),
      thickness,
    }
  })
}

/** Duvar duvar dolgu/boşluk ve tezgah parçaları. */
export function wallRuns(layout: Layout, placed: Placed[]): { gaps: Gap[]; countertops: Countertop[] } {
  const segs = wallSegments(layout.walls)
  const own = new Map<string, number>()
  for (const p of placed) {
    const at = attachedWall(segs, p.placement, p.dims.width)
    if (at) own.set(p.placement.id, at.seg.index)
  }
  const gaps: Gap[] = []
  const countertops: Countertop[] = []
  for (const seg of segs) {
    for (const row of ['base', 'upper'] as Row[]) {
      const r = rowItems(seg, row, placed, own)
      if (!r) continue
      gaps.push(...gapsOf(seg, row, r.items, r.y0, r.y1))
      if (row === 'base') countertops.push(...countertopsOf(seg, r.items, layout))
    }
  }
  return { gaps, countertops }
}
