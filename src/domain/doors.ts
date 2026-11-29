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

/** Kapak kenarının gövde dış ölçüsünden düşümü. */
function edgeDeduction(edge: EdgeOverlay, T: number, gap: number): number {
  switch (edge) {
    case 'full':
      return gap / 2
    case 'half':
      return T / 2 + gap / 2
    case 'inset':
      return T + gap
  }
}

/** Kapağın önden dikdörtgeni, dolap koordinatlarında (x soldan, y gövde altından, ayak hariç). layer: sürgülüde ray sırası (0 = arka). */
export interface DoorRect {
  x0: number
  x1: number
  y0: number
  y1: number
  layer: number
}

/** Kapakların önden yerleri; ölçüler parça listesindeki kapak ölçüsüyle aynı kaynaktan. */
export function doorRects(m: CabinetModule, s: Settings): DoorRect[] {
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

export function doorParts(m: CabinetModule, s: Settings): Part[] {
  const rects = doorRects(m, s)
  if (rects.length === 0) return []
  const mat = getMaterial(s, s.doorMaterialId)
  const [r] = rects
  return [
    {
      moduleId: m.id,
      moduleName: m.name,
      name: 'Kapak',
      length: round1(r.y1 - r.y0),
      width: round1(r.x1 - r.x0),
      qty: rects.length,
      materialId: mat.id,
      grainLocked: mat.grained,
    },
  ]
}
