import { getMaterial } from '../settings'
import type { Appliance, CabinetModule, Layout, Placement, Project, Settings } from '../types'
import { APPLIANCES, type Tier } from './appliances'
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

/** Planda yeri olan her şeyin ortak konumu (dolap yerleşimi ya da cihaz). */
export interface Pose {
  id: string
  x: number
  y: number
  rotation: number
  elevation: number
}

/** Yerleşmiş öğe: dolap (module) ya da cihaz (appliance), ölçüleri ve plan köşeleriyle. */
export interface Placed {
  placement: Pose & { instance?: number }
  module?: CabinetModule
  appliance?: Appliance
  dims: CabinetDims
  corners: Vec[]
  label: string
  tier: Tier
  /** Alt sırada üstünden tezgah geçer */
  underCounter: boolean
}

/** Alt (tezgah altı), üst (asma) ya da boy (ikisini de keser). */
export function tierOf(m: CabinetModule, pl: Pick<Placement, 'elevation'>): Exclude<Tier, 'counter'> {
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

export const applianceDims = (a: Appliance): CabinetDims => ({ width: a.width, depth: a.depth, height: a.height, carcassDepth: a.depth, front: 0 })

/** Projedeki bütün yerleşmiş dolaplar ve cihazlar. */
export function placedCabinets(p: Project): Placed[] {
  const mods = new Map(p.modules.map((m) => [m.id, m]))
  const cabinets = livePlacements(p).map((placement): Placed => {
    const module = mods.get(placement.moduleId)!
    const dims = cabinetDims(module, p.settings)
    const tier = tierOf(module, placement)
    const label = module.quantity > 1 ? `${module.name} #${placement.instance + 1}` : module.name
    return { placement, module, dims, corners: footprint(placement, dims), label, tier, underCounter: tier === 'base' }
  })
  const kinds = new Map<string, number>()
  const appliances = (p.layout?.appliances ?? []).map((a): Placed => {
    const spec = APPLIANCES[a.kind]
    const dims = applianceDims(a)
    const n = (kinds.get(a.kind) ?? 0) + 1
    kinds.set(a.kind, n)
    const many = (p.layout?.appliances ?? []).filter((x) => x.kind === a.kind).length > 1
    return { placement: a, appliance: a, dims, corners: footprint(a, dims), label: many ? `${spec.label} ${n}` : spec.label, tier: spec.tier, underCounter: spec.underCounter }
  })
  return [...cabinets, ...appliances]
}

/** Yerleşimde bir öğenin konumunu değiştirir (dolap ya da cihaz listesinde hangisindeyse). */
export function updatePose(l: Layout, id: string, patch: Partial<Pose> & Partial<Pick<Appliance, 'width' | 'depth' | 'height'>>): Layout {
  if (l.placements.some((x) => x.id === id)) {
    const { width: _w, depth: _d, height: _h, ...pose } = patch
    return { ...l, placements: l.placements.map((x) => (x.id === id ? { ...x, ...pose } : x)) }
  }
  return { ...l, appliances: (l.appliances ?? []).map((x) => (x.id === id ? { ...x, ...patch } : x)) }
}

export function removePose(l: Layout, id: string): Layout {
  return { ...l, placements: l.placements.filter((x) => x.id !== id), appliances: (l.appliances ?? []).filter((x) => x.id !== id) }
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

/** Duvarlar değişince yaslı dolapları ve cihazları aynı duvarda aynı yerde tutar. */
export function reanchor(p: Project, newWalls: Layout['walls']): Pick<Layout, 'placements' | 'appliances'> {
  const layout = p.layout
  if (!layout) return { placements: [], appliances: [] }
  const oldSegs = wallSegments(layout.walls)
  const newSegs = wallSegments(newWalls)
  const move = <T extends Pose>(pose: T, width: number | undefined): T => {
    if (width === undefined) return pose
    const at = attachedWall(oldSegs, pose, width)
    const seg = at && newSegs.find((s) => s.wall.id === at.seg.wall.id)
    return at && seg ? { ...pose, ...placeOnWall(seg, at.u0, width) } : pose
  }
  const mods = new Map(p.modules.map((m) => [m.id, m]))
  return {
    placements: layout.placements.map((pl) => move(pl, mods.get(pl.moduleId)?.width)),
    appliances: layout.appliances?.map((a) => move(a, a.width)),
  }
}

/** Yeni öğe için başlangıç yeri: duvarlar boyunca aynı yükseklikteki ilk boş yer, yoksa oda ortası. */
export function firstFreeSpot(p: Project, dims: Pick<CabinetDims, 'width' | 'depth'>, elevation: number, height: number): SnapResult {
  const layout = p.layout!
  const segs = wallSegments(layout.walls)
  const others = placedCabinets(p)
  for (const seg of segs) {
    if (seg.length < dims.width) continue
    const taken = others
      .filter((o) => o.placement.elevation < elevation + height && elevation < o.placement.elevation + o.dims.height)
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

/** Davlumbazın gideceği ocaklar, öncelik sırasıyla: önce ankastre ocak, sonra ocaklı fırın. */
const COOKING: Appliance['kind'][] = ['cooktop', 'cooker']

/**
 * Yeni cihazın ilk yeri. Ankastre ocak fırın dolabının üstüne gelir. Davlumbaz, üstünde henüz davlumbaz olmayan bir ocağın tam üstüne
 * ortalanır (aynı duvar, duvar uçlarına taşmadan); ocak yoksa ilk boş yer.
 */
export function applianceSpot(p: Project, a: Appliance): SnapResult {
  const dims = applianceDims(a)
  if (a.kind === 'hood') {
    const segs = wallSegments(p.layout!.walls)
    const placed = placedCabinets(p)
    const onWall = (x: Placed) => {
      const at = attachedWall(segs, x.placement, x.dims.width)
      return at ? { x, ...at } : null
    }
    const hoods = placed.filter((x) => x.appliance?.kind === 'hood').map(onWall).filter((x) => !!x)
    const cookers = placed
      .filter((x) => x.appliance && COOKING.includes(x.appliance.kind))
      .map(onWall)
      .filter((x) => !!x)
      .sort((x, y) => COOKING.indexOf(x.x.appliance!.kind) - COOKING.indexOf(y.x.appliance!.kind))
    const free = cookers.find((c) => !hoods.some((h) => h.seg.index === c.seg.index && h.u0 < c.u1 - 0.5 && c.u0 < h.u1 - 0.5))
    if (free && free.seg.length >= dims.width) {
      const mid = (free.u0 + free.u1) / 2
      const u0 = Math.min(Math.max(0, mid - dims.width / 2), free.seg.length - dims.width)
      return { ...placeOnWall(free.seg, clean(u0), dims.width), wallIndex: free.seg.index }
    }
  }
  if (a.kind === 'cooktop') {
    // Ankastre ocak, üstünde henüz ocak olmayan fırın dolabının üstüne ortalanır.
    const segs = wallSegments(p.layout!.walls)
    const placed = placedCabinets(p)
    const onWall = (x: Placed) => {
      const at = attachedWall(segs, x.placement, x.dims.width)
      return at ? { x, ...at } : null
    }
    const tops = placed.filter((x) => x.appliance?.kind === 'cooktop').map(onWall).filter((x) => !!x)
    const ovens = placed
      .filter((x) => x.module?.fronts?.some((f) => f.kind === 'oven'))
      .map(onWall)
      .filter((x) => !!x)
    const free = ovens.find((o) => !tops.some((t) => t.seg.index === o.seg.index && t.u0 < o.u1 - 0.5 && o.u0 < t.u1 - 0.5))
    if (free && free.seg.length >= dims.width) {
      const u0 = Math.min(Math.max(0, (free.u0 + free.u1) / 2 - dims.width / 2), free.seg.length - dims.width)
      return { ...placeOnWall(free.seg, clean(u0), dims.width), wallIndex: free.seg.index }
    }
  }
  return firstFreeSpot(p, dims, a.elevation, a.height)
}
