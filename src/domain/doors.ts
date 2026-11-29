import { edgeDeduction, frontEdges, frontLayout } from './fronts'
import { carcassGeometry } from './modules/box'
import { round1 } from './number'
import { getMaterial } from './settings'
import type { CabinetModule, EdgeOverlay, Part, Settings } from './types'

export function resolveDoorCount(m: CabinetModule, s: Settings): number {
  if (m.door.kind === 'none') return 0
  if (m.door.count !== undefined) return m.door.count
  if (m.door.kind === 'sliding') return 2
  return m.width > s.doubleDoorThreshold ? 2 : 1
}

/** Kapağın önden dikdörtgeni, dolap koordinatlarında (x soldan, y gövde altından, ayak hariç). layer: sürgülüde ray sırası (0 = arka). */
export interface DoorRect {
  x0: number
  x1: number
  y0: number
  y1: number
  layer: number
}

/** Ön yüzde bir parça: kapak, çekmece önü ya da ankastre fırının önü (fırın parça değildir). */
export interface FrontRect extends DoorRect {
  kind: 'door' | 'drawer' | 'oven'
}

/** Bütün ön yüzler; ölçüler parça listesiyle aynı kaynaktan. Ön düzen hatalıysa boş. */
export function frontRects(m: CabinetModule, s: Settings): FrontRect[] {
  const l = frontLayout(m, s)
  if (!l) return singleDoorRects(m, s).map((r) => ({ ...r, kind: 'door' }))
  if (l.errors.length > 0 || m.door.kind === 'sliding') return []
  const { left, right } = frontEdges(m, s)
  const out: FrontRect[] = []
  for (const sp of l.sections) {
    const y = { y0: sp.fy0, y1: sp.fy1, layer: 0 }
    switch (sp.section.kind) {
      case 'doors': {
        const n = resolveDoorCount(m, s)
        const width = (m.width - left - right - (n - 1) * s.doorMidGap) / n
        for (let i = 0; i < n; i++) {
          const x0 = left + i * (width + s.doorMidGap)
          out.push({ x0, x1: x0 + width, ...y, kind: 'door' })
        }
        break
      }
      case 'drawer':
      case 'oven':
        out.push({ x0: left, x1: m.width - right, ...y, kind: sp.section.kind })
        break
      case 'open':
        break
    }
  }
  return out
}

/** Yalnız kapaklar (çekmece önleri hariç). */
export const doorRects = (m: CabinetModule, s: Settings): DoorRect[] => frontRects(m, s)
    .filter((r) => r.kind === 'door')
    .map((r) => ({ x0: r.x0, x1: r.x1, y0: r.y0, y1: r.y1, layer: r.layer }))

/** Önü bölünmemiş modülde kapakların yerleri. */
function singleDoorRects(m: CabinetModule, s: Settings): DoorRect[] {
  const n = resolveDoorCount(m, s)
  if (n <= 0) return []
  const { T, Hc, Hi, Wi } = carcassGeometry(m, s)
  if (m.door.kind === 'sliding') {
    const width = (Wi + (n - 1) * s.slidingOverlap) / n
    const height = Hi - s.slidingHeightDeduction
    const y0 = (m.hasBottom ? T : 0) + s.slidingHeightDeduction / 2
    return Array.from({ length: n }, (_, i) => {
      const x0 = T + i * (width - s.slidingOverlap)
      return { x0, x1: x0 + width, y0, y1: y0 + height, layer: i % 2 }
    })
  }
  const side: EdgeOverlay = m.door.kind === 'fullOverlay' ? 'full' : m.door.kind === 'halfOverlay' ? 'half' : 'inset'
  const vertical: EdgeOverlay = m.door.kind === 'inset' ? 'inset' : 'full'
  const left = edgeDeduction(m.door.left ?? side, T, s.doorGap)
  const right = edgeDeduction(m.door.right ?? side, T, s.doorGap)
  const tb = edgeDeduction(vertical, T, s.doorGap)
  const width = (m.width - left - right - (n - 1) * s.doorMidGap) / n
  const height = Hc - 2 * tb
  return Array.from({ length: n }, (_, i) => {
    const x0 = left + i * (width + s.doorMidGap)
    return { x0, x1: x0 + width, y0: tb, y1: tb + height, layer: 0 }
  })
}

/** Kapak ve çekmece önleri; aynı ad ve ölçüdekiler tek satır. */
export function doorParts(m: CabinetModule, s: Settings): Part[] {
  const mat = getMaterial(s, s.doorMaterialId)
  const parts: Part[] = []
  for (const r of frontRects(m, s)) {
    if (r.kind === 'oven') continue
    const name = r.kind === 'door' ? 'Kapak' : 'Çekmece önü'
    const length = round1(r.y1 - r.y0)
    const width = round1(r.x1 - r.x0)
    const same = parts.find((p) => p.name === name && p.length === length && p.width === width)
    if (same) same.qty++
    else parts.push({ moduleId: m.id, moduleName: m.name, name, length, width, qty: 1, materialId: mat.id, grainLocked: mat.grained })
  }
  return parts
}
