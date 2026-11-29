import { doorRects } from '../doors'
import { carcassGeometry } from '../modules/box'
import { buildModuleGeometry } from '../modules/geometry'
import { projectView } from '../views'
import type { Layout, Settings, WallOpening } from '../types'
import { resolveColors, type ColorPreset } from './colors'
import { attachedWall, placedLabel, toWall, type Placed } from './placement'
import { wallSegments } from './room'
import { tierOf, type Countertop, type Gap, type Row } from './runs'
import { dot, mul, rightOf } from './vec'

/** Görünüşte dikdörtgen: x duvar boyunca (odadan bakınca soldan), y yerden yukarı (mm). */
export interface ERect {
  x0: number
  x1: number
  y0: number
  y1: number
}

export interface ElevCabinet extends ERect {
  placementId: string
  label: string
  /** Ayak üst kenarı (gövde altı) */
  carcassY0: number
  doors: ERect[]
  /** Kapaksız dolapta görünen iç parçalar (raf, dikme…) */
  parts: ERect[]
  carcass: ColorPreset
  door: ColorPreset
  row: Row | 'tall'
}

export interface ElevationModel {
  wallIndex: number
  length: number
  height: number
  openings: (ERect & { kind: WallOpening['kind'] })[]
  cabinets: ElevCabinet[]
  /** Başka duvara yaslı, bu duvardan yandan görünen dolaplar (köşeler) */
  sides: ERect[]
  countertops: ERect[]
  fillers: (ERect & { width: number })[]
  /** Ölçü zinciri: alt ve üst sıra için kenar noktaları */
  chains: { row: Row; ticks: number[] }[]
}

/** Yanı bu duvara değen (köşedeki) başka duvarın dolabı yandan çizilir. */
const SIDE_TOUCH = 1

export function wallElevation(layout: Layout, s: Settings, placed: Placed[], wallIndex: number, runs: { gaps: Gap[]; countertops: Countertop[] }): ElevationModel {
  const seg = wallSegments(layout.walls)[wallIndex]
  const L = seg.length
  // Bakanın sağı: önü bize dönük dolabın en yönü. Duvar yönüyle aynıysa u soldan sağa.
  const right = rightOf(mul(seg.normal, -1))
  const forward = dot(right, seg.dir) > 0
  const span = (u0: number, u1: number): [number, number] => (forward ? [u0, u1] : [L - u1, L - u0])

  const cabinets: ElevCabinet[] = []
  const sides: ERect[] = []
  const ticks: Record<Row, Set<number>> = { base: new Set([0, L]), upper: new Set([0, L]) }
  for (const p of placed) {
    const at = attachedWall([seg], p.placement, p.dims.width)
    const tier = tierOf(p.module, p.placement)
    const rows: Row[] = tier === 'tall' ? ['base', 'upper'] : [tier]
    if (at && at.seg.index === wallIndex) {
      const [x0, x1] = span(at.u0, at.u1)
      const { Hc } = carcassGeometry(p.module, s)
      const cy0 = p.placement.elevation + p.module.plinthHeight
      const doors = doorRects(p.module, s).map((d) => ({ x0: x0 + d.x0, x1: x0 + d.x1, y0: cy0 + d.y0, y1: cy0 + d.y1 }))
      const parts =
        doors.length > 0
          ? []
          : projectView(buildModuleGeometry(p.module, s), p.module, s, 'front')
              .filter((r) => r.kind === 'part')
              .map((r) => ({ x0: x0 + r.x, x1: x0 + r.x + r.w, y0: cy0 + Hc - r.y - r.h, y1: cy0 + Hc - r.y }))
      cabinets.push({
        placementId: p.placement.id,
        label: placedLabel(p),
        x0,
        x1,
        y0: p.placement.elevation,
        y1: p.placement.elevation + p.module.height,
        carcassY0: cy0,
        doors,
        parts,
        ...resolveColors(p.module, layout),
        row: tier,
      })
      for (const r of rows) [x0, x1].forEach((x) => ticks[r].add(x))
      continue
    }
    // Köşede yandan görünen dolap: yan yüzü bu duvara değiyor.
    const ws = p.corners.map((c) => toWall(seg, c))
    const w0 = Math.min(...ws.map((x) => x.w))
    const w1 = Math.max(...ws.map((x) => x.w))
    const u0 = Math.max(0, Math.min(...ws.map((x) => x.u)))
    const u1 = Math.min(L, Math.max(...ws.map((x) => x.u)))
    if (w1 <= 0.5 || w0 > SIDE_TOUCH || u1 - u0 <= 0.5) continue
    const [x0, x1] = span(u0, u1)
    sides.push({ x0, x1, y0: p.placement.elevation, y1: p.placement.elevation + p.module.height })
    for (const r of rows) [x0, x1].forEach((x) => ticks[r].add(x))
  }

  const openings = seg.wall.openings.map((o) => {
    const [x0, x1] = span(o.offset, o.offset + o.width)
    return { kind: o.kind, x0, x1, y0: o.sill, y1: o.sill + o.height }
  })
  const countertops = runs.countertops
    .filter((c) => c.wallIndex === wallIndex)
    .map((c) => {
      const [x0, x1] = span(c.u0, c.u1)
      return { x0, x1, y0: c.bottom, y1: c.bottom + c.thickness }
    })
  const fillers = runs.gaps
    .filter((g) => g.wallIndex === wallIndex && g.kind === 'filler')
    .map((g) => {
      const [x0, x1] = span(g.u0, g.u1)
      return { x0, x1, y0: g.y0, y1: g.y1, width: g.width }
    })
  const chains = (['base', 'upper'] as Row[])
    .filter((r) => ticks[r].size > 2)
    .map((row) => ({ row, ticks: [...ticks[row]].map((x) => Math.round(x * 10) / 10).sort((a, b) => a - b).filter((x, i, a) => i === 0 || x - a[i - 1] > 0.5) }))

  return { wallIndex, length: L, height: layout.roomHeight, openings, cabinets, sides, countertops, fillers, chains }
}
