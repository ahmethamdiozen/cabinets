import { frontRects } from '../doors'
import type { Box3 } from '../geometry/box3'
import { buildModuleGeometry, pieceBoxes } from '../modules/geometry'
import { getMaterial } from '../settings'
import type { CabinetModule, Project, Settings } from '../types'
import { APPLIANCES, COUNTER_INSET } from './appliances'
import { colorOf, resolveColors } from './colors'
import { centerOf, type Placed } from './placement'
import { cornerPoints, insidePolygon, isClosed, wallOutlines, wallSegments } from './room'
import { countertopPolygon, type Countertop } from './runs'
import { add, dirOf, dot, mul, rightOf, sub, type Vec } from './vec'

export type PrismKind = 'carcass' | 'door' | 'plinth' | 'handle' | 'countertop' | 'wall' | 'floor' | 'appliance' | 'metal' | 'glass'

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

/** Dolap/cihaz koordinatındaki noktayı (x soldan, z önden arkaya) plana taşır. */
function placePoint(p: Placed, x: number, z: number): Vec {
  const d = dirOf(p.placement.rotation)
  return add({ x: p.placement.x, y: p.placement.y }, add(mul(d, x), mul(rightOf(d), p.dims.carcassDepth - z)))
}

/** Dolap koordinatındaki kutuyu (x soldan, y gövde altından, z önden arkaya) plana taşır. */
function placeBox(p: Placed, b: Box3, yBase: number): { poly: Vec[]; y0: number; y1: number } {
  const at = (x: number, z: number) => placePoint(p, x, z)
  return { poly: [at(b.x0, b.z0), at(b.x1, b.z0), at(b.x1, b.z1), at(b.x0, b.z1)], y0: yBase + b.y0, y1: yBase + b.y1 }
}

/** Yatay daire (sekizgen yaklaşık): ocak gözü, fırın düğmesi gibi. */
function placeDisc(p: Placed, cx: number, cz: number, r: number, y0: number, y1: number): { poly: Vec[]; y0: number; y1: number } {
  const poly = Array.from({ length: 12 }, (_, i) => placePoint(p, cx + r * Math.cos((i * Math.PI) / 6), cz + r * Math.sin((i * Math.PI) / 6)))
  return { poly, y0, y1 }
}

const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Box3 => ({ x0, x1, y0, y1, z0, z1 })

/** Cihazların basit ama tanınır modelleri. yBase: cihazın oturduğu yükseklik. */
function appliancePrisms(p: Placed, yBase: number, roomHeight: number): Prism[] {
  const a = p.appliance!
  const color = APPLIANCES[a.kind].color
  const W = a.width
  const D = a.depth
  const H = a.height
  const out: Prism[] = []
  const part = (b: Box3, kind: PrismKind, c = color) => out.push({ ...placeBox(p, b, yBase), kind, color: c })
  const disc = (cx: number, cz: number, r: number, y0: number, y1: number, kind: PrismKind, c: string) => out.push({ ...placeDisc(p, cx, cz, r, yBase + y0, yBase + y1), kind, color: c })
  const dark = '#3a3e42'
  const steel = '#9aa0a5'
  switch (a.kind) {
    case 'fridge': {
      part(box(0, W, 0, H, 0, D), 'appliance')
      const split = H * 0.36
      part(box(2, W - 2, split - 3, split + 3, -1, 1), 'metal', dark)
      part(box(W - 60, W - 45, split + 80, split + 480, -30, 0), 'metal', steel)
      part(box(W - 60, W - 45, split - 330, split - 80, -30, 0), 'metal', steel)
      break
    }
    case 'dishwasher':
    case 'washer': {
      part(box(0, W, 0, H, 0, D), 'appliance')
      part(box(0, W, H - 110, H, -2, 0), 'metal', a.kind === 'washer' ? '#dfe2e4' : dark)
      if (a.kind === 'washer') part(box(W / 2 - 165, W / 2 + 165, H * 0.22, H * 0.22 + 330, -12, 0), 'glass', '#4a5258')
      else part(box(W / 2 - 150, W / 2 + 150, H - 150, H - 135, -25, 0), 'metal', steel)
      break
    }
    case 'cooker': {
      part(box(0, W, 0, H - 6, 0, D), 'appliance')
      part(box(0, W, H - 6, H, 0, D), 'glass', '#1d1f21')
      part(box(60, W - 60, H * 0.25, H * 0.68, -8, 0), 'glass', '#33383c')
      part(box(70, W - 70, H * 0.72, H * 0.72 + 12, -30, 0), 'metal', steel)
      for (const [x, z] of [[0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]]) disc(W * x, D * z, 80, H, H + 8, 'metal', '#55595d')
      break
    }
    case 'cooktop': {
      const z0 = COUNTER_INSET.front
      const z1 = D - COUNTER_INSET.back
      part(box(0, W, 0, 6, z0, z1), 'glass')
      const zs = [z0 + (z1 - z0) * 0.28, z0 + (z1 - z0) * 0.72]
      for (const x of [W * 0.28, W * 0.72]) for (const z of zs) disc(x, z, Math.min(95, (z1 - z0) / 5), 6, 8, 'metal', '#5f6367')
      break
    }
    case 'sink': {
      const z0 = COUNTER_INSET.front
      const z1 = D - COUNTER_INSET.back
      part(box(0, W, 0, 4, z0, z1), 'metal')
      part(box(40, W * 0.62, 4, 6, z0 + 40, z1 - 40), 'metal', '#7d8388')
      part(box(W * 0.62 - 50, W * 0.62 - 20, 4, 300, z1 - 50, z1 - 20), 'metal', steel)
      part(box(W * 0.62 - 50, W * 0.62 - 20, 270, 300, z1 - 200, z1 - 20), 'metal', steel)
      break
    }
    case 'hood': {
      part(box(0, W, 0, 120, 0, D), 'appliance')
      const top = Math.max(H, roomHeight - p.placement.elevation)
      part(box(W * 0.3, W * 0.7, 120, top, D * 0.55, D), 'appliance')
      break
    }
  }
  return out
}

function cabinetPrisms(p: Placed, s: Settings, layout: NonNullable<Project['layout']>): Prism[] {
  const m = p.module as CabinetModule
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
  const tier = p.tier
  for (const r of frontRects(m, s)) {
    const [z0, z1] = m.door.kind === 'sliding' ? (r.layer === 1 ? [0, tDoor] : [tDoor + 2, 2 * tDoor + 2]) : m.door.kind === 'inset' ? [0, tDoor] : [-tDoor, 0]
    const cx = (r.x0 + r.x1) / 2
    if (r.kind === 'oven') {
      // Ankastre fırın: koyu cam kapak, üstte kumanda şeridi, yatay kulp.
      const H = r.y1 - r.y0
      out.push({ ...placeBox(p, { x0: r.x0, x1: r.x1, y0: r.y0, y1: r.y1, z0, z1 }, yBase), kind: 'glass', color: '#2b2f33' })
      out.push({ ...placeBox(p, { x0: r.x0, x1: r.x1, y0: r.y1 - H * 0.2, y1: r.y1 - H * 0.04, z0: z0 - 1, z1: z0 }, yBase), kind: 'metal', color: '#6b6f73' })
      const hy = r.y1 - H * 0.25
      out.push({ ...placeBox(p, { x0: r.x0 + 70, x1: r.x1 - 70, y0: hy - 8, y1: hy + 8, z0: z0 - 30, z1: z0 }, yBase), kind: 'handle', color: '#b9bdc1' })
      continue
    }
    out.push({ ...placeBox(p, { x0: r.x0, x1: r.x1, y0: r.y0, y1: r.y1, z0, z1 }, yBase), kind: 'door', color: door.hex, grain: door.grain })
    // Kulp: çekmecede önün üst kısmında; kapakta üst dolapta altta, diğerlerinde üstte.
    const hy = r.kind === 'drawer' ? r.y1 - Math.min(40, (r.y1 - r.y0) / 2) : tier === 'upper' ? r.y0 + 60 : r.y1 - 60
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
  return countertops.map((t) => ({ poly: countertopPolygon(segs[t.wallIndex], t), y0: t.bottom, y1: t.bottom + t.thickness, kind: 'countertop', color: c.hex, grain: c.grain }))
}

/** Tezgah üstü cihazın oturacağı yükseklik: altındaki tezgahın üst yüzü, yoksa kendi yüksekliği. */
function counterTop(p: Placed, layout: NonNullable<Project['layout']>, countertops: Countertop[]): number {
  const segs = wallSegments(layout.walls)
  const c = centerOf(p.placement, p.dims)
  const t = countertops.find((t) => insidePolygon(c, countertopPolygon(segs[t.wallIndex], t)))
  return t ? t.bottom + t.thickness : p.placement.elevation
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
    ...placed.flatMap((p) =>
      p.appliance
        ? appliancePrisms(p, p.tier === 'counter' ? counterTop(p, layout, countertops) : p.placement.elevation, layout.roomHeight)
        : cabinetPrisms(p, project.settings, layout),
    ),
    ...countertopPrisms(layout, countertops),
  ]
}
