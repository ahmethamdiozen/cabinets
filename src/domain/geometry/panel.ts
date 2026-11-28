import { formatMm } from '../number'
import { EPS, type Axis } from './box3'

/** Panel düzleminde dikdörtgen: u = boy ekseni, v = en ekseni (dolap koordinatında mutlak). */
export interface Rect2 {
  u0: number
  u1: number
  v0: number
  v1: number
}

/** Kesildikten sonra kalan bir parça; split: ortadan bölündüyse 1 / 2. */
export interface PanelPiece {
  rect: Rect2
  notches: Rect2[]
  split?: number
}

function intersectRect(a: Rect2, b: Rect2): Rect2 | null {
  const r = { u0: Math.max(a.u0, b.u0), u1: Math.min(a.u1, b.u1), v0: Math.max(a.v0, b.v0), v1: Math.min(a.v1, b.v1) }
  return r.u1 - r.u0 > EPS && r.v1 - r.v0 > EPS ? r : null
}

function withRect(p: PanelPiece, rect: Rect2, split?: number): PanelPiece {
  const notches = p.notches.map((n) => intersectRect(n, rect)).filter((n): n is Rect2 => n !== null)
  return split === undefined ? { rect, notches } : { rect, notches, split }
}

/** Parçaları bir kesim bölgesiyle keser: kısaltır, böler, düşürür ya da kertik ekler. */
export function applyCut(pieces: PanelPiece[], cut: Rect2): PanelPiece[] {
  const out: PanelPiece[] = []
  for (const p of pieces) {
    const r = p.rect
    const i = intersectRect(r, cut)
    if (!i) {
      out.push(p)
      continue
    }
    const fullU = i.u0 <= r.u0 + EPS && i.u1 >= r.u1 - EPS
    const fullV = i.v0 <= r.v0 + EPS && i.v1 >= r.v1 - EPS
    if (fullU && fullV) continue
    if (fullU || fullV) {
      // Boydan boya bant: kenara yaslıysa kısalt, ortadaysa ikiye böl.
      const [a0, a1, c0, c1] = fullU ? [r.v0, r.v1, i.v0, i.v1] : [r.u0, r.u1, i.u0, i.u1]
      const make = (lo: number, hi: number): Rect2 => (fullU ? { ...r, v0: lo, v1: hi } : { ...r, u0: lo, u1: hi })
      if (c0 <= a0 + EPS) out.push(withRect(p, make(c1, a1), p.split))
      else if (c1 >= a1 - EPS) out.push(withRect(p, make(a0, c0), p.split))
      else out.push(withRect(p, make(a0, c0), 1), withRect(p, make(c1, a1), 2))
      continue
    }
    out.push({ ...p, notches: [...p.notches, i] })
  }
  return out
}

/** Dikdörtgenden delikleri çıkarır; kalan alanı örtüşmeyen dikdörtgenlere böler (çizim için). */
export function rectMinus(r: Rect2, holes: Rect2[]): Rect2[] {
  let rects = [r]
  for (const h of holes) {
    const next: Rect2[] = []
    for (const a of rects) {
      const i = intersectRect(a, h)
      if (!i) {
        next.push(a)
        continue
      }
      const add = (x: Rect2) => x.u1 - x.u0 > EPS && x.v1 - x.v0 > EPS && next.push(x)
      add({ u0: a.u0, u1: i.u0, v0: a.v0, v1: a.v1 })
      add({ u0: i.u1, u1: a.u1, v0: a.v0, v1: a.v1 })
      add({ u0: i.u0, u1: i.u1, v0: a.v0, v1: i.v0 })
      add({ u0: i.u0, u1: i.u1, v0: i.v1, v1: a.v1 })
    }
    rects = next
  }
  return rects
}

const EDGES: Record<Axis, [string, string]> = { x: ['sol', 'sağ'], y: ['alt', 'üst'], z: ['ön', 'arka'] }
const FROM: Record<string, string> = { sol: 'soldan', sağ: 'sağdan', alt: 'alttan', üst: 'üstten', ön: 'önden', arka: 'arkadan' }

/** Kertiğin parçadaki yerini Türkçe tarif eder; ölçüler (boy yönü × en yönü). */
export function notchText(piece: Rect2, notch: Rect2, uAxis: Axis, vAxis: Axis): string {
  const f = (x: number) => formatMm(Math.round(x * 1e6) / 1e6)
  const du = f(notch.u1 - notch.u0)
  const dv = f(notch.v1 - notch.v0)
  const edge = (lo: number, hi: number, plo: number, phi: number, axis: Axis): string | null =>
    hi >= phi - EPS ? EDGES[axis][1] : lo <= plo + EPS ? EDGES[axis][0] : null
  const eu = edge(notch.u0, notch.u1, piece.u0, piece.u1, uAxis)
  const ev = edge(notch.v0, notch.v1, piece.v0, piece.v1, vAxis)
  const fromU = `${FROM[EDGES[uAxis][0]]} ${f(notch.u0 - piece.u0)} mm`
  const fromV = `${FROM[EDGES[vAxis][0]]} ${f(notch.v0 - piece.v0)} mm`
  if (eu && ev) return `${eu} ${ev} köşeden ${du} × ${dv} kertik`
  if (ev) return `${ev} kenardan, ${fromU} içeride, ${du} × ${dv} kertik`
  if (eu) return `${eu} kenardan, ${fromV} içeride, ${du} × ${dv} kertik`
  return `${fromU}, ${fromV} içeride, ${du} × ${dv} delik`
}
