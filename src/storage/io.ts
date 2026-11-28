import type { CabinetModule, Material, Project, Settings } from '../domain/types'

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

function validSettings(s: unknown): s is Settings {
  if (!isObj(s) || !Array.isArray(s.materials) || !s.materials.every(validMaterial)) return false
  const ids = (s.materials as Material[]).map((m) => m.id)
  return (
    ['carcassMaterialId', 'doorMaterialId', 'backMaterialId'].every((k) => oneOf(s[k], ids)) &&
    nums(s, ['doorGap', 'doorMidGap', 'backInset', 'shelfFrontSetback', 'shelfSideClearance', 'railWidth', 'doubleDoorThreshold', 'slidingOverlap', 'slidingHeightDeduction', 'kerf', 'sheetTrim'])
  )
}

const EDGES = ['full', 'half', 'inset'] as const
const validNotch = (n: unknown) => isObj(n) && strs(n, ['id']) && nums(n, ['x', 'width', 'y', 'height', 'depth'])
const validExtra = (e: unknown, materialIds: string[]) =>
  isObj(e) && strs(e, ['id', 'name', 'note']) && nums(e, ['length', 'width', 'qty']) && oneOf(e.materialId, materialIds)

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
    (m.notches === undefined || (Array.isArray(m.notches) && m.notches.every(validNotch))) &&
    (m.extraParts === undefined || (Array.isArray(m.extraParts) && m.extraParts.every((e) => validExtra(e, materialIds))))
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
    !p.modules.every((m) => validModule(m, ((p.settings as Settings).materials ?? []).map((x) => x.id)))
  )
    return { ok: false, error: 'Proje dosyası bozuk' }
  const project = { ...(p as unknown as Project), schemaVersion: 1 as const, id: crypto.randomUUID(), name: `${p.name} (içe aktarıldı)` }
  return { ok: true, project }
}
