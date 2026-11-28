import { intersectBox, range, type Axis, type Box3 } from '../geometry/box3'
import { applyCut, notchText, rectMinus, type PanelPiece, type Rect2 } from '../geometry/panel'
import { round1 } from '../number'
import { getMaterial } from '../settings'
import type { CabinetModule, Part, PartNotch, Settings } from '../types'
import { carcassGeometry } from './box'
import { notchBoxes } from './notches'

/** Bir parçanın 3B kutusu; uAxis boy (damar) ekseni, vAxis en ekseni. */
export interface SolidPart {
  name: string
  qualifier?: string
  materialId: string
  box: Box3
  uAxis: Axis
  vAxis: Axis
}

export interface GeoPart {
  solid: SolidPart
  pieces: PanelPiece[]
}

export interface ModuleGeometry {
  parts: GeoPart[]
  /** Kertik kutuları (N) */
  voids: Box3[]
}

const rectOf = (b: Box3, u: Axis, v: Axis): Rect2 => {
  const [u0, u1] = range(b, u)
  const [v0, v1] = range(b, v)
  return { u0, u1, v0, v1 }
}

/** Kertiksiz gövde parçaları (Aşama 1 formüllerinin kutu karşılığı) ve arkalık. */
function carcassSolids(m: CabinetModule, s: Settings): { body: SolidPart[]; back: SolidPart } {
  const { T, Hc, Wi } = carcassGeometry(m, s)
  const W = m.width
  const D = m.depth
  const cm = s.carcassMaterialId
  const tb = getMaterial(s, s.backMaterialId).thickness
  const a = s.backInset
  const innerBottom = m.hasBottom ? T : 0
  const innerTop = Hc - (m.hasTop || m.topRails ? T : 0)
  const sidesFull = m.join === 'sidesFull'
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Box3 => ({ x0, x1, y0, y1, z0, z1 })
  const body: SolidPart[] = []
  const add = (name: string, b: Box3, uAxis: Axis, vAxis: Axis, qualifier?: string) =>
    body.push({ name, qualifier, materialId: cm, box: b, uAxis, vAxis })

  const sy0 = sidesFull ? 0 : innerBottom
  const sy1 = sidesFull ? Hc : Hc - (m.hasTop ? T : 0)
  add('Yan', box(0, T, sy0, sy1, 0, D), 'y', 'z', 'sol')
  add('Yan', box(W - T, W, sy0, sy1, 0, D), 'y', 'z', 'sağ')
  const hx0 = sidesFull ? T : 0
  const hx1 = sidesFull ? W - T : W
  if (m.hasBottom) add('Taban', box(hx0, hx1, 0, T, 0, D), 'x', 'z')
  if (m.hasTop) add('Tavan', box(hx0, hx1, Hc - T, Hc, 0, D), 'x', 'z')
  if (m.topRails) {
    add('Kuşak', box(T, W - T, Hc - T, Hc, 0, s.railWidth), 'x', 'z', 'ön')
    add('Kuşak', box(T, W - T, Hc - T, Hc, D - s.railWidth, D), 'x', 'z', 'arka')
  }
  const compW = (Wi - m.dividers * T) / (m.dividers + 1)
  for (let i = 0; i < m.dividers; i++) {
    const x0 = T + (i + 1) * compW + i * T
    add('Orta dikme', box(x0, x0 + T, innerBottom, innerTop, 0, D), 'y', 'z', `soldan ${i + 1}`)
  }
  const cl = s.shelfSideClearance / 2
  for (let c = 0; c <= m.dividers; c++) {
    const x0 = T + c * (compW + T)
    for (let r = 1; r <= m.shelves; r++) {
      const cy = innerBottom + ((innerTop - innerBottom) * r) / (m.shelves + 1)
      const q = m.dividers > 0 ? `bölme ${c + 1}, alttan ${r}` : `alttan ${r}`
      add('Raf', box(x0 + cl, x0 + compW - cl, cy - T / 2, cy + T / 2, s.shelfFrontSetback, D), 'x', 'z', q)
    }
  }
  const back: SolidPart = { name: 'Arkalık', materialId: s.backMaterialId, box: box(a, W - a, a, Hc - a, D, D + tb), uAxis: 'y', vAxis: 'x' }
  return { body, back }
}

export function buildModuleGeometry(m: CabinetModule, s: Settings): ModuleGeometry {
  const { body, back } = carcassSolids(m, s)
  const notches = (m.notches ?? []).map((n) => notchBoxes(m, s, n))
  const many = notches.length > 1
  const cutSolid = (solid: SolidPart, cuts: Rect2[]): GeoPart => {
    const pieces = cuts.reduce((ps, c) => applyCut(ps, c), [{ rect: rectOf(solid.box, solid.uAxis, solid.vAxis), notches: [] }] as PanelPiece[])
    // Bölünen parçalar bütün kesimlerden sonra soldan/alttan sağa/yukarı tek sırayla numaralanır.
    if (pieces.some((p) => p.split !== undefined)) {
      pieces.sort((a, b) => a.rect.v0 - b.rect.v0 || a.rect.u0 - b.rect.u0)
      pieces.forEach((p, i) => (p.split = i + 1))
    }
    return { solid, pieces }
  }
  const parts: GeoPart[] = body.map((solid) =>
    cutSolid(
      solid,
      notches.flatMap(({ E }) => {
        const i = intersectBox(solid.box, E)
        return i ? [rectOf(i, solid.uAxis, solid.vAxis)] : []
      }),
    ),
  )
  // Ana arkalık gövdenin arkasında durur; kertiğin ön izdüşümü kadar eksik kesilir.
  parts.push(cutSolid(back, notches.map(({ N }) => ({ u0: N.y0, u1: N.y1, v0: N.x0, v1: N.x1 }))))
  notches.forEach(({ shell }, k) => {
    for (const solid of shell) {
      const q = many ? [`kertik ${k + 1}`, solid.qualifier].filter(Boolean).join(', ') : solid.qualifier
      parts.push(cutSolid({ ...solid, qualifier: q }, []))
    }
  })
  return { parts, voids: notches.map((n) => n.N) }
}

/** Koordinat farkındaki kayan nokta gürültüsünü (≈1e-13) temizleyip 0,1 mm'ye yuvarlar. */
const mm = (x: number) => round1(Math.round(x * 1e6) / 1e6)

interface Candidate {
  name: string
  qualifier?: string
  materialId: string
  length: number
  width: number
  notches: PartNotch[]
  key: string
}

/** Geometriden parça listesi: aynı ad + ölçü + kertik birleşir; ad çakışırsa niteleyici eklenir. */
export function partsFromGeometry(m: CabinetModule, geo: ModuleGeometry, s: Settings): Part[] {
  const groups = new Map<string, Candidate[]>()
  for (const gp of geo.parts) {
    const { solid } = gp
    for (const piece of gp.pieces) {
      const r = piece.rect
      const notches: PartNotch[] = piece.notches.map((n) => ({
        u0: mm(n.u0 - r.u0),
        u1: mm(n.u1 - r.u0),
        v0: mm(n.v0 - r.v0),
        v1: mm(n.v1 - r.v0),
        text: notchText(r, n, solid.uAxis, solid.vAxis),
      }))
      const length = mm(r.u1 - r.u0)
      const width = mm(r.v1 - r.v0)
      const qualifier = [solid.qualifier, piece.split ? String(piece.split) : undefined].filter(Boolean).join(' ') || undefined
      const sig = notches.map((n) => `${n.u0},${n.u1},${n.v0},${n.v1}`).join(';')
      const key = `${solid.name}|${solid.materialId}|${length}|${width}|${sig}`
      const c: Candidate = { name: solid.name, qualifier, materialId: solid.materialId, length, width, notches, key }
      groups.set(key, [...(groups.get(key) ?? []), c])
    }
  }
  const groupsPerName = new Map<string, number>()
  for (const g of groups.values()) groupsPerName.set(g[0].name, (groupsPerName.get(g[0].name) ?? 0) + 1)
  return [...groups.values()].map((g) => {
    const first = g[0]
    const quals = [...new Set(g.map((c) => c.qualifier).filter((q): q is string => !!q))]
    const name = (groupsPerName.get(first.name) ?? 0) > 1 && quals.length > 0 ? `${first.name} (${quals.join(', ')})` : first.name
    const mat = getMaterial(s, first.materialId)
    const part: Part = {
      moduleId: m.id,
      moduleName: m.name,
      name,
      length: first.length,
      width: first.width,
      qty: g.length,
      materialId: first.materialId,
      grainLocked: mat.grained,
    }
    if (first.notches.length > 0) part.notches = first.notches
    return part
  })
}

/** Çizim için: her parçanın kertikleri çıkarılmış 3B kutuları. */
export function pieceBoxes(gp: GeoPart): Box3[][] {
  const { solid } = gp
  const thick = (['x', 'y', 'z'] as Axis[]).find((a) => a !== solid.uAxis && a !== solid.vAxis)!
  const [t0, t1] = range(solid.box, thick)
  return gp.pieces.map((p) =>
    rectMinus(p.rect, p.notches).map((r) => {
      const b = { x0: 0, x1: 0, y0: 0, y1: 0, z0: 0, z1: 0 }
      const set = (a: Axis, lo: number, hi: number) => {
        b[`${a}0` as 'x0'] = lo
        b[`${a}1` as 'x1'] = hi
      }
      set(solid.uAxis, r.u0, r.u1)
      set(solid.vAxis, r.v0, r.v1)
      set(thick, t0, t1)
      return b
    }),
  )
}
