import type { Material, Settings } from './types'

export const DEFAULT_SETTINGS: Settings = {
  materials: [
    { id: 'govde', name: 'Sunta Beyaz 18', thickness: 18, sheetLength: 2800, sheetWidth: 2100, grained: false },
    { id: 'kapak', name: 'MDF Lake 18', thickness: 18, sheetLength: 2800, sheetWidth: 2100, grained: false },
    { id: 'arkalik', name: 'MDF Arkalık 8', thickness: 8, sheetLength: 2800, sheetWidth: 2100, grained: false },
  ],
  carcassMaterialId: 'govde',
  doorMaterialId: 'kapak',
  backMaterialId: 'arkalik',
  doorGap: 3,
  doorMidGap: 3,
  backInset: 2,
  shelfFrontSetback: 20,
  shelfSideClearance: 1,
  railWidth: 100,
  doubleDoorThreshold: 600,
  slidingOverlap: 30,
  slidingHeightDeduction: 40,
  kerf: 3.2,
  sheetTrim: 10,
}

export function getMaterial(s: Settings, id: string): Material {
  const m = s.materials.find((x) => x.id === id)
  if (!m) throw new Error(`Malzeme bulunamadı: ${id}`)
  return m
}
