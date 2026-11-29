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

/** Çekmece kutusu ve ray sistemi */
export type DrawerSystem = 'undermount' | 'telescopic' | 'metal'

export interface DrawerSettings {
  system: DrawerSystem
  /** Sunta kutu: kutu ile gövde yanı arasında, her yanda ray payı */
  sideClearance: number
  /** Kutu yüksekliği = çekmecenin iç boşluğu − bu */
  heightClearance: number
  /** Kutu derinliği = ray boyu − bu */
  depthDeduction: number
  /** Sunta kutu tabanı: kanala gömme ya da alttan çakma */
  bottom: 'groove' | 'under'
  /** Kanala gömmede tabanın her kenarda kanala giren payı */
  grooveDepth: number
  /** Metal sistem: taban eni = gövde iç eni − bu */
  metalBottomWidth: number
  /** Metal sistem: taban boyu = ray boyu − bu */
  metalBottomDepth: number
  /** Metal sistem: arka eni = gövde iç eni − bu */
  metalBackWidth: number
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
  /** Çekmece sistemi (isteğe bağlı; yoksa varsayılan gizli ray) */
  drawer?: DrawerSettings
}

/** Ön yüzün bir katı: kapak(lar), çekmece, ankastre fırın boşluğu ya da açık raf. */
export type FrontKind = 'doors' | 'drawer' | 'oven' | 'open'

export interface FrontSection {
  id: string
  kind: FrontKind
  /** Ön yüz (kapak / çekmece önü / fırın) yüksekliği; boşsa otomatik, kalan yeri paylaşır */
  height?: number
  /** Kapaklı ve açık katta ayarlı raf sayısı */
  shelves?: number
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
  /** Ön yüz katları, alttan üste. Yoksa önün tamamı tek kat (kapak ayarına göre). */
  fronts?: FrontSection[]
  /** Arkadan giren kolon/kiriş/boru boşlukları (isteğe bağlı) */
  notches?: Notch[]
  /** Elle eklenen parçalar (isteğe bağlı) */
  extraParts?: ExtraPart[]
  /** Yerleşim görünümündeki renkler; boşsa proje rengi (isteğe bağlı) */
  colors?: ColorChoice
}

export interface ColorChoice {
  carcass?: string
  door?: string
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
  /** Oda ve dolapların yerleşimi (isteğe bağlı) */
  layout?: Layout
}

// ---------- Yerleşim ----------

/** Duvardaki pencere/kapı: offset duvar başından, sill yerden (kapıda 0). */
export interface WallOpening {
  id: string
  kind: 'window' | 'door'
  offset: number
  width: number
  height: number
  sill: number
}

/** Duvar zinciri: her duvar bir öncekine göre `turn` derece döner (+ = sağa). length iç yüz ölçüsü. */
export interface Wall {
  id: string
  length: number
  turn: number
  thickness: number
  openings: WallOpening[]
}

/** Bir modülün bir adedinin odadaki yeri. x,y: arka-sol köşe (plan, mm, y aşağı); elevation: yerden alt kenar (ayak dahil). */
export interface Placement {
  id: string
  moduleId: string
  instance: number
  x: number
  y: number
  rotation: number
  elevation: number
}

export type ApplianceKind = 'fridge' | 'dishwasher' | 'washer' | 'cooker' | 'cooktop' | 'sink' | 'hood'

/** Odadaki cihaz (buzdolabı, eviye…): dolap gibi yerleşir, ölçüleri elle değişir. */
export interface Appliance {
  id: string
  kind: ApplianceKind
  x: number
  y: number
  rotation: number
  elevation: number
  width: number
  depth: number
  height: number
}

export interface Layout {
  roomHeight: number
  walls: Wall[]
  placements: Placement[]
  wallCabinetElevation: number
  countertop: { thickness: number; overhang: number; color: string }
  colors: { carcass: string; door: string }
  /** Cihazlar (isteğe bağlı) */
  appliances?: Appliance[]
  /** Dolgular parça listesine ve kesim planına katılsın mı (isteğe bağlı) */
  fillers?: { toParts: boolean; materialId: string }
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
