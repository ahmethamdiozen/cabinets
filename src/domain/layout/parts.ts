import type { Part, Project } from '../types'
import { placedCabinets } from './placement'
import { wallRuns, type Countertop, type Gap } from './runs'

/** Bundan dar aralık ölçü payıdır, dolgu parçası çıkmaz. */
export const MIN_FILLER = 5
export const LAYOUT_MODULE_ID = 'yerlesim'

const rowName = (g: Gap) => (g.row === 'base' ? 'alt sıra' : 'üst sıra')

export function layoutRuns(p: Project): { gaps: Gap[]; countertops: Countertop[] } {
  if (!p.layout) return { gaps: [], countertops: [] }
  return wallRuns(p.layout, placedCabinets(p))
}

/** Yerleşimdeki dolgular, istenmişse parça listesine: boy = gövde yüksekliği, en = aralık. */
export function fillerParts(p: Project, runs = layoutRuns(p)): Part[] {
  const f = p.layout?.fillers
  if (!f?.toParts) return []
  const mat = p.settings.materials.find((m) => m.id === f.materialId) ?? p.settings.materials.find((m) => m.id === p.settings.doorMaterialId)
  if (!mat) return []
  return runs.gaps
    .filter((g) => g.kind === 'filler' && g.width >= MIN_FILLER)
    .map((g) => ({
      moduleId: LAYOUT_MODULE_ID,
      moduleName: 'Yerleşim',
      name: 'Dolgu',
      length: g.height,
      width: g.width,
      qty: 1,
      materialId: mat.id,
      grainLocked: mat.grained,
      note: `Duvar ${g.wallIndex + 1}, ${rowName(g)}`,
    }))
}
