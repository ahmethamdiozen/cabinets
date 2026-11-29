import { FRONT_TEMPLATES } from '../fronts'
import type { CabinetModule, FrontSection, ModuleKind } from '../types'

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

/** "Modül ekle" düğmeleri: türler ve hazır ön düzenli şablonlar. */
export const MODULE_TEMPLATES: { key: string; label: string; kind: ModuleKind; fronts?: () => FrontSection[] | undefined }[] = [
  { key: 'kitchenBase', label: 'Alt dolap', kind: 'kitchenBase' },
  { key: 'drawerBase', label: 'Çekmeceli dolap', kind: 'kitchenBase', fronts: FRONT_TEMPLATES.find((t) => t.key === 'd3')!.make },
  { key: 'ovenBase', label: 'Fırın dolabı', kind: 'kitchenBase', fronts: FRONT_TEMPLATES.find((t) => t.key === 'oven')!.make },
  { key: 'kitchenWall', label: 'Üst dolap', kind: 'kitchenWall' },
  { key: 'tall', label: 'Boy dolabı', kind: 'tall' },
  { key: 'wardrobe', label: 'Gardırop', kind: 'wardrobe' },
  { key: 'custom', label: 'Serbest kutu', kind: 'custom' },
]

/** Şablondan modül; ad şablon adı + sıra numarası. */
export function createFromTemplate(key: string, existing: CabinetModule[]): CabinetModule {
  const t = MODULE_TEMPLATES.find((x) => x.key === key) ?? MODULE_TEMPLATES[0]
  const n = existing.filter((m) => m.name.startsWith(`${t.label} `)).length + 1
  const m = { ...createModule(t.kind), name: `${t.label} ${n}` }
  const fronts = t.fronts?.()
  return fronts ? { ...m, fronts } : m
}
