import { doorRects } from '../doors'
import type { Box3 } from '../geometry/box3'
import { buildModuleGeometry, pieceBoxes } from '../modules/geometry'
import { getMaterial } from '../settings'
import type { Project, Settings } from '../types'
import { colorOf, resolveColors } from './colors'
import type { Placed } from './placement'
import { cornerPoints, isClosed, wallOutlines, wallSegments } from './room'
import type { Countertop } from './runs'
import { tierOf } from './runs'
import { add, dirOf, dot, mul, rightOf, sub, type Vec } from './vec'

export type PrismKind = 'carcass' | 'door' | 'plinth' | 'handle' | 'countertop' | 'wall' | 'floor'

/** Dik prizma: plandaki dışbükey çokgen (mm, x sağa, y aşağı) ve yerden y0..y1. */
export interface Prism {
  poly: Vec[]
  y0: number
  y1: number
  kind: PrismKind
  color: string
  grain?: boolean
  /** Duvar: kamera dış taraftaysa gizlemek için iç yüz noktası ve odaya bakan normal */
  wall?: { a: Vec; normal: Vec }
}

const PLINTH_SETBACK = 50
const HANDLE = { length: 140, size: 12, standoff: 25 }

/** Dolap koordinatındaki kutuyu (x soldan, y gövde altından, z önden arkaya) plana taşır. */
function placeBox(p: Placed, b: Box3, yBase: number): { poly: Vec[]; y0: number; y1: number } {
  const o = { x: p.placement.x, y: p.placement.y }
  const d = dirOf(p.placement.rotation)
  const f = rightOf(d)
  const back = p.dims.carcassDepth
  const at = (x: number, z: number) => add(o, add(mul(d, x), mul(f, back - z)))
  return { poly: [at(b.x0, b.z0), at(b.x1, b.z0), at(b.x1, b.z1), at(b.x0, b.z1)], y0: yBase + b.y0, y1: yBase + b.y1 }
}

function cabinetPrisms(p: Placed, s: Settings, layout: NonNullable<Project['layout']>): Prism[] {
  const m = p.module
  const { carcass, door } = resolveColors(m, layout)
  const yBase = p.placement.elevation + m.plinthHeight
  const out: Prism[] = []
  for (const gp of buildModuleGeometry(m, s).parts)
    for (const boxes of pieceBoxes(gp)) for (const b of boxes) out.push({ ...placeBox(p, b, yBase), kind: 'carcass', color: carcass.hex, grain: carcass.grain })
  if (m.plinthHeight > 0)
    out.push({
      ...placeBox(p, { x0: 0, x1: m.width, y0: -m.plinthHeight, y1: 0, z0: PLINTH_SETBACK, z1: m.depth }, yBase),
      kind: 'plinth',
      color: '#3e4246',
    })
  const tDoor = getMaterial(s, s.doorMaterialId).thickness
  const tier = tierOf(m, p.placement)
  for (const r of doorRects(m, s)) {
    const [z0, z1] = m.door.kind === 'sliding' ? (r.layer === 1 ? [0, tDoor] : [tDoor + 2, 2 * tDoor + 2]) : m.door.kind === 'inset' ? [0, tDoor] : [-tDoor, 0]
    out.push({ ...placeBox(p, { x0: r.x0, x1: r.x1, y0: r.y0, y1: r.y1, z0, z1 }, yBase), kind: 'door', color: door.hex, grain: door.grain })
    // Kulp: üst dolapta kapağın altında, diğerlerinde üstünde.
    const hy = tier === 'upper' ? r.y0 + 60 : r.y1 - 60
    const cx = (r.x0 + r.x1) / 2
    out.push({
      ...placeBox(p, { x0: cx - HANDLE.length / 2, x1: cx + HANDLE.length / 2, y0: hy - HANDLE.size / 2, y1: hy + HANDLE.size / 2, z0: z0 - HANDLE.standoff, z1: z0 }, yBase),
      kind: 'handle',
      color: '#8b8f93',
    })
  }
  return out
}

/** Sutherland–Hodgman: dışbükey çokgeni u0 ≤ (p − a)·dir ≤ u1 bandına kırpar. */
function clipBand(poly: Vec[], a: Vec, dir: Vec, u0: number, u1: number): Vec[] {
  const clip = (pts: Vec[], keep: (u: number) => boolean, edge: number) => {
    const out: Vec[] = []
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]
      const q = pts[(i + 1) % pts.length]
      const up = dot(sub(p, a), dir)
      const uq = dot(sub(q, a), dir)
      if (keep(up)) out.push(p)
      if (keep(up) !== keep(uq)) out.push(add(p, mul(sub(q, p), (edge - up) / (uq - up))))
    }
    return out
  }
  return clip(clip(poly, (u) => u >= u0 - 1e-9, u0), (u) => u <= u1 + 1e-9, u1)
}

/** Duvarlar: gönyeli dış hat, pencere/kapı boşlukları kesilmiş dilimler hâlinde. */
function wallPrisms(layout: NonNullable<Project['layout']>): Prism[] {
  const segs = wallSegments(layout.walls)
  const outlines = wallOutlines(layout.walls)
  const H = layout.roomHeight
  const out: Prism[] = []
  segs.forEach((seg, i) => {
    const poly = outlines[i]
    const us = poly.map((p) => dot(sub(p, seg.a), seg.dir))
    const lo = Math.min(...us)
    const hi = Math.max(...us)
    const ops = seg.wall.openings.map((o) => ({ u0: Math.max(lo, o.offset), u1: Math.min(hi, o.offset + o.width), y0: Math.max(0, o.sill), y1: Math.min(H, o.sill + o.height) }))
    const cuts = [...new Set([lo, hi, ...ops.flatMap((o) => [o.u0, o.u1])])].filter((u) => u >= lo && u <= hi).sort((a, b) => a - b)
    for (let k = 0; k + 1 < cuts.length; k++) {
      const [u0, u1] = [cuts[k], cuts[k + 1]]
      if (u1 - u0 < 0.5) continue
      const slice = clipBand(poly, seg.a, seg.dir, u0, u1)
      if (slice.length < 3) continue
      // Bu dilimdeki boşlukların dışında kalan yükseklikler dolu.
      const holes = ops.filter((o) => o.u0 < u1 - 0.1 && o.u1 > u0 + 0.1).sort((a, b) => a.y0 - b.y0)
      let y = 0
      for (const h of [...holes, { y0: H, y1: H }]) {
        if (h.y0 - y > 0.5) out.push({ poly: slice, y0: y, y1: h.y0, kind: 'wall', color: '#e8e6e1', wall: { a: seg.a, normal: seg.normal } })
        y = Math.max(y, h.y1)
      }
    }
  })
  return out
}

function countertopPrisms(layout: NonNullable<Project['layout']>, countertops: Countertop[]): Prism[] {
  const segs = wallSegments(layout.walls)
  const c = colorOf(layout.countertop.color)
  return countertops.map((t) => {
    const s = segs[t.wallIndex]
    const a = add(s.a, mul(s.dir, t.u0))
    const b = add(s.a, mul(s.dir, t.u1))
    return { poly: [a, b, add(b, mul(s.normal, t.depth)), add(a, mul(s.normal, t.depth))], y0: t.bottom, y1: t.bottom + t.thickness, kind: 'countertop', color: c.hex, grain: c.grain }
  })
}

function floorPrism(layout: NonNullable<Project['layout']>, placed: Placed[]): Prism {
  const closed = isClosed(layout.walls)
  const pts = closed ? cornerPoints(layout.walls).slice(0, -1) : [...wallOutlines(layout.walls).flat(), ...placed.flatMap((p) => p.corners)]
  let poly = pts
  if (!closed || pts.length < 3) {
    const xs = pts.map((p) => p.x)
    const ys = pts.map((p) => p.y)
    const [x0, x1, y0, y1] = pts.length ? [Math.min(...xs) - 500, Math.max(...xs) + 500, Math.min(...ys) - 500, Math.max(...ys) + 500] : [-2000, 2000, -2000, 2000]
    poly = [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }]
  }
  return { poly, y0: -20, y1: 0, kind: 'floor', color: '#d9d2c5' }
}

/** 3B sahnenin bütün parçaları. Zemin çokgeni içbükey olabilir (L oda); diğerleri dışbükey. */
export function buildScene(project: Project, placed: Placed[], countertops: Countertop[]): Prism[] {
  const layout = project.layout
  if (!layout) return []
  return [
    floorPrism(layout, placed),
    ...wallPrisms(layout),
    ...placed.flatMap((p) => cabinetPrisms(p, project.settings, layout)),
    ...countertopPrisms(layout, countertops),
  ]
}
