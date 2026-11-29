import { getMaterial } from '../settings'
import type { CabinetModule, Layout, Placement, Project, Settings } from '../types'
import { wallSegments, type WallSegment } from './room'
import { add, angleDiff, clean, deg, dirOf, dot, mul, normAngle, rightOf, sub, v, type Vec } from './vec'

/** Duvara yapışma mesafesi (mm). */
export const SNAP_WALL = 150
/** Komşu dolap kenarına / duvar ucuna yapışma mesafesi (mm). */
export const SNAP_EDGE = 60
const ON_WALL_TOL = 1

/** Planda dolabın kapladığı kutu: en × derinlik (arkalık ve önde duran kapak dahil) × boy (ayak dahil). */
export interface CabinetDims {
  width: number
  depth: number
  height: number
  /** Gövde derinliği + arkalık (kapak hariç) */
  carcassDepth: number
  /** Önde duran kapak kalınlığı (bini kapaklarda) */
  front: number
}

export function cabinetDims(m: CabinetModule, s: Settings): CabinetDims {
  const tb = getMaterial(s, s.backMaterialId).thickness
  const front = m.door.kind === 'fullOverlay' || m.door.kind === 'halfOverlay' ? getMaterial(s, s.doorMaterialId).thickness : 0
  const carcassDepth = m.depth + tb
  return { width: m.width, depth: carcassDepth + front, height: m.height, carcassDepth, front }
}

/** Planda yerleşmiş dolabın çerçevesi: köken arka-sol köşe, d en yönü, f ön yönü. */
export interface Frame {
  origin: Vec
  d: Vec
  f: Vec
}

export function frameOf(pl: Pick<Placement, 'x' | 'y' | 'rotation'>): Frame {
  const d = dirOf(pl.rotation)
  return { origin: v(pl.x, pl.y), d, f: rightOf(d) }
}

/** Plan köşeleri: arka-sol, arka-sağ, ön-sağ, ön-sol. */
export function footprint(pl: Pick<Placement, 'x' | 'y' | 'rotation'>, dims: Pick<CabinetDims, 'width' | 'depth'>): Vec[] {
  const { origin, d, f } = frameOf(pl)
  const r = add(origin, mul(d, dims.width))
  return [origin, r, add(r, mul(f, dims.depth)), add(origin, mul(f, dims.depth))]
}

export const centerOf = (pl: Pick<Placement, 'x' | 'y' | 'rotation'>, dims: Pick<CabinetDims, 'width' | 'depth'>): Vec => {
  const { origin, d, f } = frameOf(pl)
  return add(origin, add(mul(d, dims.width / 2), mul(f, dims.depth / 2)))
}

/** Merkez noktası verilen dolabın kökeni. */
export function originFromCenter(c: Vec, rotation: number, dims: Pick<CabinetDims, 'width' | 'depth'>): Vec {
  const d = dirOf(rotation)
  return sub(sub(c, mul(d, dims.width / 2)), mul(rightOf(d), dims.depth / 2))
}

export const heightRange = (pl: Placement, m: CabinetModule): [number, number] => [pl.elevation, pl.elevation + m.height]

export function defaultElevation(m: CabinetModule, layout: Layout): number {
  return m.kind === 'kitchenWall' ? layout.wallCabinetElevation : 0
}

/** Duvara yaslı dolabın açısı: önü duvarın içine bakar. */
export const wallRotation = (seg: WallSegment) => normAngle(Math.round(deg(Math.atan2(-seg.normal.x, seg.normal.y)) * 1e6) / 1e6) + 0

export interface Instance {
  module: CabinetModule
  instance: number
  placement?: Placement
}

/** Modüllerin her adedi; yerleşmiş olanlar yerleşimiyle. */
export function instancesOf(p: Project): Instance[] {
  const byKey = new Map((p.layout?.placements ?? []).map((pl) => [`${pl.moduleId}#${pl.instance}`, pl]))
  return p.modules.flatMap((module) =>
    Array.from({ length: Math.max(0, Math.floor(module.quantity)) }, (_, instance) => ({ module, instance, placement: byKey.get(`${module.id}#${instance}`) })),
  )
}

/** Silinmiş modüle veya artık olmayan adede ait yerleşimleri atar. */
export function livePlacements(p: Project): Placement[] {
  const mods = new Map(p.modules.map((m) => [m.id, m]))
  const seen = new Set<string>()
  return (p.layout?.placements ?? []).filter((pl) => {
    const m = mods.get(pl.moduleId)
    const key = `${pl.moduleId}#${pl.instance}`
    if (!m || pl.instance >= m.quantity || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/** Yerleşmiş dolap: modül, ölçüler ve plan köşeleriyle. */
export interface Placed {
  placement: Placement
  module: CabinetModule
  dims: CabinetDims
  corners: Vec[]
}

/** Plandaki ad: adetli modülde hangi adet olduğu da yazılır. */
export const placedLabel = (p: Pick<Placed, 'module' | 'placement'>) => (p.module.quantity > 1 ? `${p.module.name} #${p.placement.instance + 1}` : p.module.name)

export function placedCabinets(p: Project): Placed[] {
  const mods = new Map(p.modules.map((m) => [m.id, m]))
  return livePlacements(p).map((placement) => {
    const module = mods.get(placement.moduleId)!
    const dims = cabinetDims(module, p.settings)
    return { placement, module, dims, corners: footprint(placement, dims) }
  })
}

/** Duvar koordinatı: u duvar boyunca (başlangıçtan), w duvardan içeri. */
export const toWall = (seg: WallSegment, p: Vec) => {
  const r = sub(p, seg.a)
  return { u: dot(r, seg.dir), w: dot(r, seg.normal) }
}

/** Sırtı bu duvara yaslı mı; yaslıysa duvar üzerindeki en aralığı. */
export function attachment(seg: WallSegment, pl: Pick<Placement, 'x' | 'y' | 'rotation'>, width: number): { u0: number; u1: number } | null {
  if (angleDiff(pl.rotation, wallRotation(seg)) > 0.5) return null
  const back = [v(pl.x, pl.y), add(v(pl.x, pl.y), mul(dirOf(pl.rotation), width))].map((p) => toWall(seg, p))
  if (back.some((b) => Math.abs(b.w) > ON_WALL_TOL)) return null
  const u0 = Math.min(back[0].u, back[1].u)
  const u1 = Math.max(back[0].u, back[1].u)
  if (u1 <= 0 || u0 >= seg.length) return null
  return { u0: clean(u0), u1: clean(u1) }
}

export function attachedWall(segs: WallSegment[], pl: Pick<Placement, 'x' | 'y' | 'rotation'>, width: number): { seg: WallSegment; u0: number; u1: number } | null {
  for (const seg of segs) {
    const a = attachment(seg, pl, width)
    if (a) return { seg, ...a }
  }
  return null
}

/** Duvar üzerinde u0'dan başlayan, sırtı duvarda dolabın konumu. */
export function placeOnWall(seg: WallSegment, u0: number, width: number): { x: number; y: number; rotation: number } {
  const rotation = wallRotation(seg)
  const forward = dot(dirOf(rotation), seg.dir) > 0
  const o = add(seg.a, mul(seg.dir, forward ? u0 : u0 + width))
  return { x: clean(o.x), y: clean(o.y), rotation: clean(rotation) }
}

/** Duvarın önündeki banda (derinlik + yapışma payı) giren dolapların kenarları (u): yapışma hedefleri. */
function edgesOnWall(seg: WallSegment, others: Placed[], depth: number): number[] {
  const edges: number[] = []
  for (const o of others) {
    const ws = o.corners.map((c) => toWall(seg, c))
    if (Math.min(...ws.map((x) => x.w)) > depth + SNAP_WALL || Math.max(...ws.map((x) => x.w)) < -1) continue
    edges.push(Math.min(...ws.map((x) => x.u)), Math.max(...ws.map((x) => x.u)))
  }
  return edges
}

export interface SnapResult {
  x: number
  y: number
  rotation: number
  wallIndex?: number
}

/**
 * Sürüklenen dolabın merkezi c için yeni konum: en yakın duvara (SNAP_WALL içinde) sırtını yaslar,
 * duvarın ucuna ve komşu dolap kenarlarına SNAP_EDGE içinde yapışır. Duvar yakın değilse serbest bırakır.
 */
export function snapPlacement(c: Vec, rotation: number, dims: Pick<CabinetDims, 'width' | 'depth'>, segs: WallSegment[], others: Placed[]): SnapResult {
  let best: { seg: WallSegment; u: number; err: number } | null = null
  for (const seg of segs) {
    const { u, w } = toWall(seg, c)
    // Merkez duvarın iç tarafında, sırtı duvara yakın ve duvar boyunca taşmıyor.
    const err = Math.abs(w - dims.depth / 2)
    if (w < 0 || err > SNAP_WALL || u < -dims.width / 2 || u > seg.length + dims.width / 2) continue
    if (!best || err < best.err) best = { seg, u, err }
  }
  if (!best) {
    const o = originFromCenter(c, rotation, dims)
    return { x: clean(o.x), y: clean(o.y), rotation }
  }
  const { seg } = best
  const W = dims.width
  let u0 = best.u - W / 2
  if (W <= seg.length) u0 = Math.min(Math.max(u0, 0), seg.length - W)
  // En yakın kenar hedefi: duvar uçları ve diğer dolapların izdüşen kenarları.
  const targets = [0, seg.length, ...edgesOnWall(seg, others, dims.depth)]
  let bestShift = SNAP_EDGE + 1
  for (const t of targets) {
    for (const shift of [t - u0, t - (u0 + W)]) if (Math.abs(shift) < Math.abs(bestShift)) bestShift = shift
  }
  if (Math.abs(bestShift) <= SNAP_EDGE) u0 += bestShift
  return { ...placeOnWall(seg, clean(u0), W), wallIndex: seg.index }
}

/** Duvarlar değişince yaslı dolapları aynı duvarda aynı yerde tutar. */
export function reanchor(p: Project, newWalls: Layout['walls']): Placement[] {
  const layout = p.layout
  if (!layout) return []
  const oldSegs = wallSegments(layout.walls)
  const newSegs = wallSegments(newWalls)
  const mods = new Map(p.modules.map((m) => [m.id, m]))
  return layout.placements.map((pl) => {
    const m = mods.get(pl.moduleId)
    if (!m) return pl
    const at = attachedWall(oldSegs, pl, m.width)
    const seg = at && newSegs.find((s) => s.wall.id === at.seg.wall.id)
    return at && seg ? { ...pl, ...placeOnWall(seg, at.u0, m.width) } : pl
  })
}

/** Yerleşmemiş bir adet için başlangıç yeri: duvarlar boyunca ilk boş yer, yoksa oda ortası. */
export function firstFreeSpot(p: Project, m: CabinetModule, elevation: number): SnapResult {
  const layout = p.layout!
  const segs = wallSegments(layout.walls)
  const dims = cabinetDims(m, p.settings)
  const others = placedCabinets(p)
  for (const seg of segs) {
    if (seg.length < dims.width) continue
    const taken = others
      .filter((o) => o.placement.elevation < elevation + m.height && elevation < o.placement.elevation + o.module.height)
      .map((o) => {
        const ws = o.corners.map((c) => toWall(seg, c))
        return { u0: Math.min(...ws.map((x) => x.u)), u1: Math.max(...ws.map((x) => x.u)), w0: Math.min(...ws.map((x) => x.w)), w1: Math.max(...ws.map((x) => x.w)) }
      })
      .filter((r) => r.w1 > 0.5 && r.w0 < dims.depth - 0.5)
      .sort((a, b) => a.u0 - b.u0)
    let u = 0
    for (const r of taken) {
      if (r.u0 - u >= dims.width - 0.5) break
      u = Math.max(u, r.u1)
    }
    if (u + dims.width <= seg.length + 0.5) return { ...placeOnWall(seg, clean(u), dims.width), wallIndex: seg.index }
  }
  const pts = segs.map((s) => s.a)
  const c = pts.length ? mul(pts.reduce(add, v(0, 0)), 1 / pts.length) : v(0, 0)
  const o = originFromCenter(c, 0, dims)
  return { x: clean(o.x), y: clean(o.y), rotation: 0 }
}
