export type Axis = 'x' | 'y' | 'z'

/** Dolap koordinatlarında eksene hizalı kutu (mm). x: soldan sağa, y: gövde altından yukarı, z: önden arkaya. */
export interface Box3 {
  x0: number
  x1: number
  y0: number
  y1: number
  z0: number
  z1: number
}

export const EPS = 1e-6

export function range(b: Box3, a: Axis): [number, number] {
  return a === 'x' ? [b.x0, b.x1] : a === 'y' ? [b.y0, b.y1] : [b.z0, b.z1]
}

/** Üç eksende de pozitif örtüşme yoksa null (yalnız yüzü değmek kesişim sayılmaz). */
export function intersectBox(a: Box3, b: Box3): Box3 | null {
  const r: Box3 = {
    x0: Math.max(a.x0, b.x0),
    x1: Math.min(a.x1, b.x1),
    y0: Math.max(a.y0, b.y0),
    y1: Math.min(a.y1, b.y1),
    z0: Math.max(a.z0, b.z0),
    z1: Math.min(a.z1, b.z1),
  }
  return r.x1 - r.x0 > EPS && r.y1 - r.y0 > EPS && r.z1 - r.z0 > EPS ? r : null
}
