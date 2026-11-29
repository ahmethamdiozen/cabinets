import { formatMm } from '../number'
import type { Layout } from '../types'
import { attachedWall, centerOf, type Placed } from './placement'
import { cornerPoints, insidePolygon, isClosed, wallSegments } from './room'
import { countertopPolygon, type Countertop } from './runs'
import { dot, sub, type Vec } from './vec'

/** Bu kadar mm'lik örtüşme "yüz yüze değme" sayılır, çakışma değil. */
const TOUCH = 0.5

export interface Conflict {
  placementIds: string[]
  message: string
}

/** İki dışbükey çokgen (ayrık eksen teoremi) gerçekten örtüşüyor mu. */
export function polygonsOverlap(a: Vec[], b: Vec[]): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const e = sub(poly[(i + 1) % poly.length], poly[i])
      const axis = { x: -e.y, y: e.x }
      const l = Math.hypot(axis.x, axis.y)
      if (l === 0) continue
      const n = { x: axis.x / l, y: axis.y / l }
      const pa = a.map((p) => dot(p, n))
      const pb = b.map((p) => dot(p, n))
      if (Math.max(...pa) <= Math.min(...pb) + TOUCH || Math.max(...pb) <= Math.min(...pa) + TOUCH) return false
    }
  }
  return true
}

const rangesOverlap = (a0: number, a1: number, b0: number, b1: number) => Math.min(a1, b1) - Math.max(a0, b0) > TOUCH

const label = (p: Placed) => p.label

/**
 * Dolap–dolap, dolap–pencere/kapı çakışmaları, odadan ve tavandan taşma; tezgah verilirse
 * ocak/eviye gibi tezgah üstü cihazın bir tezgahın üstünde olup olmadığı.
 */
export function findConflicts(layout: Layout, placed: Placed[], countertops?: Countertop[]): Conflict[] {
  const out: Conflict[] = []
  for (let i = 0; i < placed.length; i++) {
    for (let j = i + 1; j < placed.length; j++) {
      const a = placed[i]
      const b = placed[j]
      // Tezgah üstü cihaz yalnız başka bir tezgah üstü cihazla çakışabilir.
      if ((a.tier === 'counter') !== (b.tier === 'counter')) continue
      const ya = [a.placement.elevation, a.placement.elevation + a.dims.height] as const
      const yb = [b.placement.elevation, b.placement.elevation + b.dims.height] as const
      if (rangesOverlap(ya[0], ya[1], yb[0], yb[1]) && polygonsOverlap(a.corners, b.corners))
        out.push({ placementIds: [a.placement.id, b.placement.id], message: `${label(a)} ile ${label(b)} üst üste biniyor` })
    }
  }
  const segs = wallSegments(layout.walls)
  for (const p of placed) {
    const at = attachedWall(segs, p.placement, p.dims.width)
    if (at) {
      for (const o of at.seg.wall.openings) {
        const hit =
          rangesOverlap(at.u0, at.u1, o.offset, o.offset + o.width) &&
          rangesOverlap(p.placement.elevation, p.placement.elevation + p.dims.height, o.sill, o.sill + o.height)
        if (hit) out.push({ placementIds: [p.placement.id], message: `${label(p)}, ${o.kind === 'door' ? 'kapıyı' : 'pencereyi'} kapatıyor (Duvar ${at.seg.index + 1})` })
      }
      if (at.u0 < -TOUCH || at.u1 > at.seg.length + TOUCH) out.push({ placementIds: [p.placement.id], message: `${label(p)} duvarın ucundan taşıyor (Duvar ${at.seg.index + 1})` })
    }
    if (p.placement.elevation + p.dims.height > layout.roomHeight + TOUCH)
      out.push({ placementIds: [p.placement.id], message: `${label(p)} tavana sığmıyor (${formatMm(p.placement.elevation + p.dims.height)} > ${formatMm(layout.roomHeight)} mm)` })
  }
  if (countertops) {
    const polys = countertops.map((c) => countertopPolygon(segs[c.wallIndex], c))
    for (const p of placed)
      if (p.tier === 'counter' && !polys.some((poly) => insidePolygon(centerOf(p.placement, p.dims), poly)))
        out.push({ placementIds: [p.placement.id], message: `${label(p)} bir tezgahın üstünde değil` })
  }
  if (isClosed(layout.walls)) {
    const poly = cornerPoints(layout.walls).slice(0, -1)
    for (const p of placed)
      if (p.corners.some((c) => !insidePolygon(c, poly)))
        out.push({ placementIds: [p.placement.id], message: `${label(p)} odanın dışına taşıyor` })
  }
  return out
}
