import type { CabinetModule, Layout, Material, Project, Settings } from '../domain/types'

const APP = 'dolap-hesap'

export function exportProject(p: Project): string {
  return JSON.stringify({ app: APP, schemaVersion: 1, project: p }, null, 2)
}

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const nums = (o: Obj, keys: string[]) => keys.every((k) => isNum(o[k]))
const strs = (o: Obj, keys: string[]) => keys.every((k) => typeof o[k] === 'string')
const bools = (o: Obj, keys: string[]) => keys.every((k) => typeof o[k] === 'boolean')
const oneOf = (v: unknown, values: readonly string[]) => typeof v === 'string' && values.includes(v)

function validMaterial(m: unknown): m is Material {
  return isObj(m) && strs(m, ['id', 'name']) && nums(m, ['thickness', 'sheetLength', 'sheetWidth']) && bools(m, ['grained'])
}

const validDrawer = (d: unknown) =>
  d === undefined ||
  (isObj(d) &&
    oneOf(d.system, ['undermount', 'telescopic', 'metal']) &&
    oneOf(d.bottom, ['groove', 'under']) &&
    nums(d, ['sideClearance', 'heightClearance', 'depthDeduction', 'grooveDepth', 'metalBottomWidth', 'metalBottomDepth', 'metalBackWidth']))

function validSettings(s: unknown): s is Settings {
  if (!isObj(s) || !Array.isArray(s.materials) || !s.materials.every(validMaterial)) return false
  const ids = (s.materials as Material[]).map((m) => m.id)
  return (
    ['carcassMaterialId', 'doorMaterialId', 'backMaterialId'].every((k) => oneOf(s[k], ids)) &&
    nums(s, ['doorGap', 'doorMidGap', 'backInset', 'shelfFrontSetback', 'shelfSideClearance', 'railWidth', 'doubleDoorThreshold', 'slidingOverlap', 'slidingHeightDeduction', 'kerf', 'sheetTrim']) &&
    validDrawer(s.drawer)
  )
}

const EDGES = ['full', 'half', 'inset'] as const
const validNotch = (n: unknown) => isObj(n) && strs(n, ['id']) && nums(n, ['x', 'width', 'y', 'height', 'depth'])
const validExtra = (e: unknown, materialIds: string[]) =>
  isObj(e) && strs(e, ['id', 'name', 'note']) && nums(e, ['length', 'width', 'qty']) && oneOf(e.materialId, materialIds)

const validFront = (f: unknown) =>
  isObj(f) &&
  strs(f, ['id']) &&
  oneOf(f.kind, ['doors', 'drawer', 'oven', 'open']) &&
  (f.height === undefined || isNum(f.height)) &&
  (f.shelves === undefined || isNum(f.shelves))
const validColors = (c: unknown) => c === undefined || (isObj(c) && ['carcass', 'door'].every((k) => c[k] === undefined || typeof c[k] === 'string'))
const validOpening = (o: unknown) => isObj(o) && strs(o, ['id']) && oneOf(o.kind, ['window', 'door']) && nums(o, ['offset', 'width', 'height', 'sill'])
const validWall = (w: unknown) =>
  isObj(w) && strs(w, ['id']) && nums(w, ['length', 'turn', 'thickness']) && Array.isArray(w.openings) && w.openings.every(validOpening)
const validPlacement = (p: unknown) => isObj(p) && strs(p, ['id', 'moduleId']) && nums(p, ['instance', 'x', 'y', 'rotation', 'elevation'])
const APPLIANCE_KINDS = ['fridge', 'dishwasher', 'washer', 'cooker', 'cooktop', 'sink', 'hood']
const validAppliance = (a: unknown) => isObj(a) && strs(a, ['id']) && oneOf(a.kind, APPLIANCE_KINDS) && nums(a, ['x', 'y', 'rotation', 'elevation', 'width', 'depth', 'height'])

function validLayout(l: unknown): l is Layout {
  return (
    isObj(l) &&
    nums(l, ['roomHeight', 'wallCabinetElevation']) &&
    Array.isArray(l.walls) &&
    l.walls.every(validWall) &&
    Array.isArray(l.placements) &&
    l.placements.every(validPlacement) &&
    isObj(l.countertop) &&
    nums(l.countertop, ['thickness', 'overhang']) &&
    strs(l.countertop, ['color']) &&
    isObj(l.colors) &&
    strs(l.colors, ['carcass', 'door']) &&
    (l.appliances === undefined || (Array.isArray(l.appliances) && l.appliances.every(validAppliance))) &&
    (l.fillers === undefined || (isObj(l.fillers) && typeof l.fillers.toParts === 'boolean' && strs(l.fillers, ['materialId'])))
  )
}

function validModule(m: unknown, materialIds: string[]): m is CabinetModule {
  if (!isObj(m) || !isObj(m.door)) return false
  const d = m.door
  return (
    strs(m, ['id', 'name']) &&
    oneOf(m.kind, ['kitchenBase', 'kitchenWall', 'tall', 'wardrobe', 'custom']) &&
    oneOf(m.join, ['sidesFull', 'topBottomFull']) &&
    nums(m, ['width', 'height', 'depth', 'quantity', 'shelves', 'dividers', 'plinthHeight']) &&
    bools(m, ['hasTop', 'hasBottom', 'topRails']) &&
    oneOf(d.kind, ['none', 'fullOverlay', 'halfOverlay', 'inset', 'sliding']) &&
    (d.count === undefined || isNum(d.count)) &&
    (d.left === undefined || oneOf(d.left, EDGES)) &&
    (d.right === undefined || oneOf(d.right, EDGES)) &&
    (m.fronts === undefined || (Array.isArray(m.fronts) && m.fronts.every(validFront))) &&
    (m.notches === undefined || (Array.isArray(m.notches) && m.notches.every(validNotch))) &&
    (m.extraParts === undefined || (Array.isArray(m.extraParts) && m.extraParts.every((e) => validExtra(e, materialIds)))) &&
    validColors(m.colors)
  )
}

export function parseProjectFile(text: string): { ok: true; project: Project } | { ok: false; error: string } {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, error: 'Dosya okunamadı: geçerli bir JSON değil' }
  }
  if (!isObj(data) || data.app !== APP) return { ok: false, error: 'Bu dosya bir Dolap Hesap projesi değil' }
  if (data.schemaVersion !== 1) return { ok: false, error: 'Bu dosya daha yeni bir sürümden, uygulamayı güncelleyin' }
  const p = data.project
  if (
    !isObj(p) ||
    !strs(p, ['name', 'customer', 'notes']) ||
    !nums(p, ['createdAt', 'updatedAt']) ||
    !validSettings(p.settings) ||
    !Array.isArray(p.modules) ||
    !p.modules.every((m) => validModule(m, ((p.settings as Settings).materials ?? []).map((x) => x.id))) ||
    (p.layout !== undefined && !validLayout(p.layout))
  )
    return { ok: false, error: 'Proje dosyası bozuk' }
  const project = { ...(p as unknown as Project), schemaVersion: 1 as const, id: crypto.randomUUID(), name: `${p.name} (içe aktarıldı)` }
  if (project.layout) {
    // Olmayan modüle ait yerleşim taşınmaz.
    const ids = new Set(project.modules.map((m) => m.id))
    project.layout = { ...project.layout, placements: project.layout.placements.filter((pl) => ids.has(pl.moduleId)) }
  }
  return { ok: true, project }
}
