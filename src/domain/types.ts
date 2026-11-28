export type JoinType = 'sidesFull' | 'topBottomFull' // yanlar boydan | taban/tavan boydan
export type ModuleKind = 'kitchenBase' | 'kitchenWall' | 'tall' | 'wardrobe' | 'custom'
export type EdgeOverlay = 'full' | 'half' | 'inset'
export type DoorKind = 'none' | 'fullOverlay' | 'halfOverlay' | 'inset' | 'sliding'

/** count undefined = otomatik */
export interface DoorConfig {
  kind: DoorKind
  count?: number
  left?: EdgeOverlay
  right?: EdgeOverlay
}

export interface Material {
  id: string
  name: string
  thickness: number
  sheetLength: number
  sheetWidth: number
  grained: boolean
}

export interface Settings {
  materials: Material[]
  carcassMaterialId: string
  doorMaterialId: string
  backMaterialId: string
  doorGap: number
  doorMidGap: number
  backInset: number
  shelfFrontSetback: number
  shelfSideClearance: number
  railWidth: number
  doubleDoorThreshold: number
  slidingOverlap: number
  slidingHeightDeduction: number
  kerf: number
  sheetTrim: number
}

export interface CabinetModule {
  id: string
  name: string
  kind: ModuleKind
  width: number
  height: number
  depth: number
  quantity: number
  join: JoinType
  shelves: number
  dividers: number
  plinthHeight: number
  hasTop: boolean
  hasBottom: boolean
  topRails: boolean
  door: DoorConfig
  /** Arkadan giren kolon/kiriş/boru boşlukları (isteğe bağlı) */
  notches?: Notch[]
  /** Elle eklenen parçalar (isteğe bağlı) */
  extraParts?: ExtraPart[]
}

export interface ExtraPart {
  id: string
  name: string
  length: number
  width: number
  qty: number
  materialId: string
  note: string
}

/** Önden bakınca: x soldan, y gövde altından (ayak hariç), derinlik arkadan içeri. */
export interface Notch {
  id: string
  x: number
  width: number
  y: number
  height: number
  depth: number
}

/** Parça üzerindeki kertik: parçanın boy (u) / en (v) başlangıcına göre. */
export interface PartNotch {
  u0: number
  u1: number
  v0: number
  v1: number
  text: string
}

/** length = damar yönündeki ölçü (dikey parçalarda boy, yatay parçalarda en) */
export interface Part {
  moduleId: string
  moduleName: string
  name: string
  length: number
  width: number
  qty: number
  materialId: string
  grainLocked: boolean
  notches?: PartNotch[]
  note?: string
}

export interface Project {
  schemaVersion: 1
  id: string
  name: string
  customer: string
  notes: string
  createdAt: number
  updatedAt: number
  settings: Settings
  modules: CabinetModule[]
}

export interface CutListRow {
  id: string
  name: string
  length: number
  width: number
  qty: number
  grainLocked: boolean
}

export interface CutList {
  schemaVersion: 1
  id: string
  name: string
  createdAt: number
  updatedAt: number
  material: Material
  kerf: number
  trim: number
  rows: CutListRow[]
}
