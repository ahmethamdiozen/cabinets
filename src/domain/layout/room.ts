import type { Layout, Wall, WallOpening } from '../types'
import { add, angleDiff, cross, deg, dirOf, dist, dot, len, mul, normAngle, rightOf, sub, v, type Vec } from './vec'

/** Bir duvarın plandaki yeri: a başlangıç, b bitiş (iç yüz), normal odanın içine bakar. */
export interface WallSegment {
  index: number
  wall: Wall
  a: Vec
  b: Vec
  dir: Vec
  normal: Vec
  heading: number
  length: number
}

/** Kapanışı bu kadar mm'den küçük oda kapalı sayılır. */
export const CLOSE_TOL = 1

export const DEFAULT_WALL_THICKNESS = 200

export function newWall(over: Partial<Wall> = {}): Wall {
  return { id: crypto.randomUUID(), length: 1000, turn: 90, thickness: DEFAULT_WALL_THICKNESS, openings: [], ...over }
}

export function newOpening(kind: WallOpening['kind'], wall: Wall): WallOpening {
  const width = kind === 'door' ? 900 : 1200
  const offset = Math.max(0, Math.round((wall.length - width) / 2))
  return kind === 'door'
    ? { id: crypto.randomUUID(), kind, offset, width, height: 2100, sill: 0 }
    : { id: crypto.randomUUID(), kind, offset, width, height: 1200, sill: 950 }
}

export function defaultLayout(): Layout {
  return {
    roomHeight: 2600,
    walls: [newWall({ length: 3000, turn: 0 }), newWall({ length: 2500 }), newWall({ length: 3000 }), newWall({ length: 2500 })],
    placements: [],
    wallCabinetElevation: 1450,
    countertop: { thickness: 40, overhang: 20, color: 'granit' },
    colors: { carcass: 'beyaz', door: 'beyaz' },
  }
}

/** Duvar yönleri: ilk duvarın turn'ü doğudan (sağa) başlangıç yönüdür, sonrakiler bir öncekine göre. */
export function headings(walls: Wall[]): number[] {
  let h = 0
  return walls.map((w) => (h = normAngle(h + w.turn)))
}

/** Köşe noktaları: n duvar için n + 1 nokta, ilki (0,0). */
export function cornerPoints(walls: Wall[]): Vec[] {
  const pts: Vec[] = [v(0, 0)]
  headings(walls).forEach((h, i) => pts.push(add(pts[i], mul(dirOf(h), walls[i].length))))
  return pts
}

/** Odanın son noktası başlangıca ne kadar uzak (ölçü hatası göstergesi). */
export function closureGap(walls: Wall[]): number {
  if (walls.length === 0) return 0
  const pts = cornerPoints(walls)
  return len(pts[pts.length - 1])
}

export const isClosed = (walls: Wall[]) => walls.length >= 3 && closureGap(walls) < CLOSE_TOL

/** Çokgenin işaretli alanı; y aşağı koordinatta saat yönü (sağa dönüşler) pozitif. */
function signedArea(pts: Vec[]): number {
  let a = 0
  for (let i = 0; i < pts.length; i++) a += cross(pts[i], pts[(i + 1) % pts.length])
  return a / 2
}

/** İç taraf: +1 yürüyüş yönünün sağı, -1 solu. */
export function interiorSide(walls: Wall[]): 1 | -1 {
  const area = signedArea(cornerPoints(walls))
  if (Math.abs(area) > 1) return area > 0 ? 1 : -1
  const turns = walls.slice(1).reduce((a, w) => a + w.turn, 0)
  return turns < 0 ? -1 : 1
}

export function wallSegments(walls: Wall[]): WallSegment[] {
  const pts = cornerPoints(walls)
  const hs = headings(walls)
  const side = interiorSide(walls)
  return walls.map((wall, index) => {
    const dir = dirOf(hs[index])
    return { index, wall, a: pts[index], b: pts[index + 1], dir, normal: mul(rightOf(dir), side), heading: hs[index], length: wall.length }
  })
}

function lineIntersect(p: Vec, d: Vec, q: Vec, e: Vec): Vec | null {
  const c = cross(d, e)
  if (Math.abs(c) < 1e-9) return null
  return add(p, mul(d, cross(sub(q, p), e) / c))
}

/** Duvar kalınlığı dışa doğru, köşelerde gönyeli: her duvar için [a, b, b dış, a dış]. */
export function wallOutlines(walls: Wall[]): Vec[][] {
  const segs = wallSegments(walls)
  const closed = isClosed(walls)
  const outer = (s: WallSegment) => sub(s.a, mul(s.normal, s.wall.thickness))
  const joint = (prev: WallSegment | undefined, s: WallSegment, fallback: Vec) =>
    prev ? (lineIntersect(outer(prev), prev.dir, outer(s), s.dir) ?? fallback) : fallback
  return segs.map((s, i) => {
    const prev = i > 0 ? segs[i - 1] : closed ? segs[segs.length - 1] : undefined
    const next = i < segs.length - 1 ? segs[i + 1] : closed ? segs[0] : undefined
    const aOut = joint(prev, s, outer(s))
    const bOut = next ? joint(s, next, add(outer(s), mul(s.dir, s.length))) : add(outer(s), mul(s.dir, s.length))
    return [s.a, s.b, bOut, aOut]
  })
}

/** Duvarı siler; kalan duvarların yönü değişmez (sonraki duvarın dönüşü silinenin dönüşünü de alır). */
export function removeWall(walls: Wall[], id: string): Wall[] {
  const hs = headings(walls)
  const keep = walls.map((w, i) => ({ w, h: hs[i] })).filter((x) => x.w.id !== id)
  return keep.map((x, i) => ({ ...x.w, turn: i === 0 ? x.h : normAngle(x.h - keep[i - 1].h) }))
}

/** Son noktadan başlangıca kapanış duvarı ekler. */
export function closeRoom(walls: Wall[]): Wall[] {
  if (walls.length < 2) return walls
  const pts = cornerPoints(walls)
  const last = pts[pts.length - 1]
  const gap = len(last)
  if (gap < CLOSE_TOL) return walls
  const hs = headings(walls)
  const h = deg(Math.atan2(-last.y, -last.x))
  const turn = Math.round(normAngle(h - hs[hs.length - 1]) * 100) / 100
  return [...walls, newWall({ length: Math.round(gap * 10) / 10, turn, thickness: walls[walls.length - 1].thickness })]
}

/** Yön açısını yuvarlar: 90'ın katına 2°'den yakınsa ona, değilse 0,5°'ye. */
function roundHeading(h: number): number {
  const q = Math.round(h / 90) * 90
  return angleDiff(h, q) <= 2 ? normAngle(q) : normAngle(Math.round(h * 2) / 2)
}

/** i. köşeyi (1..n) p noktasına taşır: ona değen iki duvarın uzunluğu ve yönü yeniden çıkar, diğer köşeler yerinde kalır. */
export function moveCorner(walls: Wall[], i: number, p: Vec): Wall[] {
  if (i < 1 || i > walls.length) return walls
  const pts = cornerPoints(walls)
  pts[i] = p
  const hs = headings(walls)
  let cur = pts[0]
  let prevH = 0
  return walls.map((w, k) => {
    let h = hs[k]
    let length = w.length
    if (k === i - 1 || k === i) {
      // Yön yuvarlanınca köşe tam p'ye düşmeyebilir; sonraki duvar gerçek bitişten ölçülür.
      const delta = sub(pts[k + 1], cur)
      const raw = deg(Math.atan2(delta.y, delta.x))
      if (k === i - 1) {
        h = roundHeading(raw)
        length = Math.max(1, Math.round(dot(delta, dirOf(h))))
      } else {
        // Sonraki köşe sabit: bu duvar ona tam varsın (yön yuvarlanmaz).
        h = angleDiff(raw, Math.round(raw / 90) * 90) < 0.01 ? normAngle(Math.round(raw / 90) * 90) : normAngle(raw)
        length = Math.max(1, Math.round(len(delta) * 10) / 10)
      }
    }
    const turn = k === 0 ? h : normAngle(h - prevH)
    cur = add(cur, mul(dirOf(h), length))
    prevH = h
    return { ...w, length, turn }
  })
}

/** Noktanın doğru parçasına uzaklığı. */
export function distToSegment(p: Vec, a: Vec, b: Vec): number {
  const ab = sub(b, a)
  const l2 = dot(ab, ab)
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2))
  return dist(p, add(a, mul(ab, t)))
}

/** Nokta çokgenin içinde mi (sınıra tol mm yakınsa içeride sayılır). */
export function insidePolygon(p: Vec, poly: Vec[], tol = 1): boolean {
  for (let i = 0; i < poly.length; i++) if (distToSegment(p, poly[i], poly[(i + 1) % poly.length]) <= tol) return true
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}
