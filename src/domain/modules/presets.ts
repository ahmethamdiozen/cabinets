import type { CabinetModule, ModuleKind } from '../types'

export const MODULE_KIND_LABELS: Record<ModuleKind, string> = {
  kitchenBase: 'Alt dolap',
  kitchenWall: 'Üst dolap',
  tall: 'Boy dolabı',
  wardrobe: 'Gardırop',
  custom: 'Serbest kutu',
}

type Preset = Omit<CabinetModule, 'id' | 'name' | 'kind'>

const common = { join: 'sidesFull', hasBottom: true, quantity: 1 } as const

const PRESETS: Record<ModuleKind, Preset> = {
  kitchenBase: { ...common, width: 600, height: 820, depth: 560, plinthHeight: 100, hasTop: false, topRails: true, shelves: 1, dividers: 0, door: { kind: 'fullOverlay' } },
  kitchenWall: { ...common, width: 600, height: 700, depth: 320, plinthHeight: 0, hasTop: true, topRails: false, shelves: 2, dividers: 0, door: { kind: 'fullOverlay' } },
  tall: { ...common, width: 600, height: 2100, depth: 560, plinthHeight: 100, hasTop: true, topRails: false, shelves: 4, dividers: 0, door: { kind: 'fullOverlay' } },
  wardrobe: { ...common, width: 1200, height: 2400, depth: 580, plinthHeight: 0, hasTop: true, topRails: false, shelves: 3, dividers: 1, door: { kind: 'sliding', count: 2 } },
  custom: { ...common, width: 600, height: 800, depth: 400, plinthHeight: 0, hasTop: true, topRails: false, shelves: 1, dividers: 0, door: { kind: 'none' } },
}

export function createModule(kind: ModuleKind, n = 1): CabinetModule {
  const p = PRESETS[kind]
  return { ...p, door: { ...p.door }, id: crypto.randomUUID(), name: `${MODULE_KIND_LABELS[kind]} ${n}`, kind }
}
