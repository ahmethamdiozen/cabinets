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

export function doorParts(m: CabinetModule, s: Settings): Part[] {
  const n = resolveDoorCount(m, s)
  if (n <= 0) return []
  const { T, Hc, Hi, Wi } = carcassGeometry(m, s)
  const mat = getMaterial(s, s.doorMaterialId)
  let width: number
  let height: number
  if (m.door.kind === 'sliding') {
    width = (Wi + (n - 1) * s.slidingOverlap) / n
    height = Hi - s.slidingHeightDeduction
  } else {
    const side: EdgeOverlay = m.door.kind === 'fullOverlay' ? 'full' : m.door.kind === 'halfOverlay' ? 'half' : 'inset'
    const vertical: EdgeOverlay = m.door.kind === 'inset' ? 'inset' : 'full'
    const left = edgeDeduction(m.door.left ?? side, T, s.doorGap)
    const right = edgeDeduction(m.door.right ?? side, T, s.doorGap)
    const topBottom = 2 * edgeDeduction(vertical, T, s.doorGap)
    width = (m.width - left - right - (n - 1) * s.doorMidGap) / n
    height = Hc - topBottom
  }
  return [
    {
      moduleId: m.id,
      moduleName: m.name,
      name: 'Kapak',
      length: round1(height),
      width: round1(width),
      qty: n,
      materialId: mat.id,
      grainLocked: mat.grained,
    },
  ]
}
