import type { DrawerSettings, DrawerSystem, Material, Settings } from './types'

export const DRAWER_SYSTEM_LABELS: Record<DrawerSystem, string> = {
  undermount: 'Sunta kutu + gizli ray',
  telescopic: 'Sunta kutu + teleskopik ray',
  metal: 'Metal yanlı kutu sistemi',
}

/** Sistemin tipik payları; marka kataloğuna göre ayarlardan değiştirilir. */
export function drawerDefaults(system: DrawerSystem): DrawerSettings {
  const common = { system, heightClearance: 20, grooveDepth: 8, metalBottomWidth: 75, metalBottomDepth: 24, metalBackWidth: 87 }
  switch (system) {
    case 'undermount':
      return { ...common, sideClearance: 5, depthDeduction: 10, bottom: 'groove' }
    case 'telescopic':
      return { ...common, sideClearance: 12.5, depthDeduction: 0, bottom: 'under' }
    case 'metal':
      return { ...common, sideClearance: 0, depthDeduction: 0, bottom: 'under' }
  }
}

export const drawerSettings = (s: Settings): DrawerSettings => s.drawer ?? drawerDefaults('undermount')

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
  drawer: drawerDefaults('undermount'),
}

export function getMaterial(s: Settings, id: string): Material {
  const m = s.materials.find((x) => x.id === id)
  if (!m) throw new Error(`Malzeme bulunamadı: ${id}`)
  return m
}
