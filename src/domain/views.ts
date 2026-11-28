import type { Box3 } from './geometry/box3'
import { carcassGeometry } from './modules/box'
import { pieceBoxes, type ModuleGeometry } from './modules/geometry'
import { formatMm } from './number'
import { getMaterial } from './settings'
import type { CabinetModule, Settings } from './types'

export type ViewName = 'front' | 'side' | 'top' | 'bottom'

export const VIEW_LABELS: Record<ViewName, string> = {
  front: 'Önden',
  side: 'Yandan (sağdan)',
  top: 'Üstten',
  bottom: 'Alttan',
}

/** SVG koordinatında (y aşağı) dikdörtgen. */
export interface ViewRect {
  x: number
  y: number
  w: number
  h: number
  kind: 'part' | 'void'
  label: string
}

/** Kutuları seçilen yöne dik izdüşürür; uzaktan yakına sıralı, boşluklar (kertikler) en sonda. */
export function projectView(geo: ModuleGeometry, m: CabinetModule, s: Settings, view: ViewName): ViewRect[] {
  const { Hc } = carcassGeometry(m, s)
  const depthTotal = m.depth + getMaterial(s, s.backMaterialId).thickness
  // [ekran dikdörtgeni, uzaklık (büyük = uzak)]
  const project = (b: Box3): [Omit<ViewRect, 'kind' | 'label'>, number] => {
    switch (view) {
      case 'front':
        return [{ x: b.x0, y: Hc - b.y1, w: b.x1 - b.x0, h: b.y1 - b.y0 }, b.z0]
      case 'side':
        // Sağdan bakış: ön sağda, arka solda; en yakın parça sağ yan.
        return [{ x: depthTotal - b.z1, y: Hc - b.y1, w: b.z1 - b.z0, h: b.y1 - b.y0 }, -b.x1]
      case 'top':
        return [{ x: b.x0, y: depthTotal - b.z1, w: b.x1 - b.x0, h: b.z1 - b.z0 }, -b.y1]
      case 'bottom':
        // Alttan gerçek görünüş: arka yukarıda, sol-sağ üstten görünüşe göre aynalı.
        return [{ x: m.width - b.x1, y: depthTotal - b.z1, w: b.x1 - b.x0, h: b.z1 - b.z0 }, b.y0]
    }
  }
  const parts: [ViewRect, number][] = []
  for (const gp of geo.parts) {
    const { solid } = gp
    const name = solid.qualifier ? `${solid.name}, ${solid.qualifier}` : solid.name
    pieceBoxes(gp).forEach((boxes, i) => {
      const r = gp.pieces[i].rect
      const label = `${name} ${formatMm(r.u1 - r.u0)} × ${formatMm(r.v1 - r.v0)}`
      for (const b of boxes) {
        const [rect, dist] = project(b)
        parts.push([{ ...rect, kind: 'part', label }, dist])
      }
    })
  }
  parts.sort((a, b) => b[1] - a[1])
  const voids: ViewRect[] = geo.voids.map((b, i) => ({ ...project(b)[0], kind: 'void', label: `Kertik ${i + 1}` }))
  return [...parts.map(([r]) => r), ...voids]
}
