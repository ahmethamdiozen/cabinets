import { doorParts } from './doors'
import { carcassGeometry, carcassParts } from './modules/box'
import { validateNotches } from './modules/notches'
import type { CabinetModule, Part, Project, Settings } from './types'

const isCount = (n: number, min: number) => Number.isInteger(n) && n >= min

export function validateModule(m: CabinetModule, s: Settings): string[] {
  const errors: string[] = []
  if (!(m.width > 0 && m.height > 0 && m.depth > 0)) errors.push('En, boy ve derinlik sıfırdan büyük olmalı')
  const { T, Hc, nH, Hi } = carcassGeometry(m, s)
  if (m.width > 0 && m.width <= 2 * T) errors.push('En, iki yan kalınlığından büyük olmalı')
  if (m.height > 0 && !(Hc > nH * T && Hi > 0)) errors.push('Boy, ayak ve taban/tavan kalınlığından büyük olmalı')
  if (!isCount(m.shelves, 0) || !isCount(m.dividers, 0) || !isCount(m.quantity, 1) || (m.door.count !== undefined && !isCount(m.door.count, 1)) || !(m.plinthHeight >= 0))
    errors.push('Raf, dikme ve adet sıfır veya pozitif tam sayı olmalı (adet en az 1)')
  if (errors.length > 0) return errors
  errors.push(...validateNotches(m, s))
  if (errors.length > 0) return errors
  // Temel ölçüler geçerliyse her parçanın gerçekten pozitif çıktığını kontrol et.
  for (const p of [...carcassParts(m, s), ...doorParts(m, s)]) {
    if (!(p.length > 0 && p.width > 0)) {
      const msg = `Bu ölçülerle ${p.name} ölçüsü sıfır veya eksi çıkıyor`
      if (!errors.includes(msg)) errors.push(msg)
    }
  }
  return errors
}

export function generateModuleParts(m: CabinetModule, s: Settings): { parts: Part[]; errors: string[] } {
  const errors = validateModule(m, s)
  if (errors.length > 0) return { parts: [], errors }
  const parts = [...carcassParts(m, s), ...doorParts(m, s)].map((p) => ({ ...p, qty: p.qty * m.quantity }))
  return { parts, errors }
}

export function generateProjectParts(p: Project): {
  parts: Part[]
  errors: { moduleId: string; moduleName: string; message: string }[]
} {
  const parts: Part[] = []
  const errors: { moduleId: string; moduleName: string; message: string }[] = []
  for (const m of p.modules) {
    const r = generateModuleParts(m, p.settings)
    parts.push(...r.parts)
    for (const message of r.errors) errors.push({ moduleId: m.id, moduleName: m.name, message })
  }
  return { parts, errors }
}
