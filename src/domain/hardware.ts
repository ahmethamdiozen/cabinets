import { frontRects } from './doors'
import { drawerBoxes, frontLayout } from './fronts'
import { validateModule } from './generate'
import { DRAWER_SYSTEM_LABELS, drawerSettings } from './settings'
import type { CabinetModule, Settings } from './types'

/** Satın alınacak bir hırdavat kalemi. */
export interface HardwareItem {
  name: string
  /** Boy/ölçü gibi ayırt edici bilgi (ör. "550 mm") */
  size?: string
  unit: 'adet' | 'takım'
  qty: number
}

export interface HardwareRow extends HardwareItem {
  /** Hangi modüllerde */
  modules: string[]
}

/** Kapak boyuna göre menteşe sayısı. */
export function hingeCount(height: number): number {
  if (height <= 900) return 2
  if (height <= 1600) return 3
  if (height <= 2000) return 4
  return 5
}

export const HINGE_NOTE = 'Menteşe: kapak boyu 900 mm’ye kadar 2, 1600’e kadar 3, 2000’e kadar 4, üstü 5.'

/** Bir modülün bir adedi için hırdavat. */
export function moduleHardware(m: CabinetModule, s: Settings): HardwareItem[] {
  const items: HardwareItem[] = []
  const add = (name: string, qty: number, unit: HardwareItem['unit'] = 'adet', size?: string) => {
    if (qty <= 0) return
    const same = items.find((x) => x.name === name && x.size === size)
    if (same) same.qty += qty
    else items.push({ name, size, unit, qty })
  }
  const fronts = frontRects(m, s)
  const doors = fronts.filter((r) => r.kind === 'door')
  const drawers = fronts.filter((r) => r.kind === 'drawer')
  if (m.door.kind === 'sliding') add('Sürgülü kapak ray takımı', 1, 'takım', `${m.width} mm`)
  else for (const d of doors) add('Menteşe', hingeCount(d.y1 - d.y0))
  for (const b of drawerBoxes(m, s).boxes) add(`Çekmece rayı (${DRAWER_SYSTEM_LABELS[drawerSettings(s).system]})`, 1, 'takım', `${b.rail} mm`)
  add('Kulp', doors.length + drawers.length)
  const l = frontLayout(m, s)
  const shelves = l ? l.sections.reduce((a, sp) => a + (sp.section.kind === 'doors' || sp.section.kind === 'open' ? (sp.section.shelves ?? 0) : 0), 0) : m.shelves
  add('Raf pimi', shelves * (m.dividers + 1) * 4)
  return items
}

/** Proje (ya da seçilen modüller) için toplu hırdavat; hatalı modüller sayılmaz. */
export function projectHardware(modules: CabinetModule[], s: Settings): HardwareRow[] {
  const rows: HardwareRow[] = []
  for (const m of modules) {
    if (validateModule(m, s).length > 0) continue
    for (const it of moduleHardware(m, s)) {
      const row = rows.find((r) => r.name === it.name && r.size === it.size)
      const qty = it.qty * m.quantity
      if (row) {
        row.qty += qty
        if (!row.modules.includes(m.name)) row.modules.push(m.name)
      } else rows.push({ ...it, qty, modules: [m.name] })
    }
  }
  const order = ['Menteşe', 'Çekmece rayı', 'Sürgülü', 'Kulp', 'Raf pimi']
  const rank = (r: HardwareRow) => order.findIndex((o) => r.name.startsWith(o))
  return rows.sort((a, b) => rank(a) - rank(b) || (a.size ?? '').localeCompare(b.size ?? '', 'tr', { numeric: true }))
}
