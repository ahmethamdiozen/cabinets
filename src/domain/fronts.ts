import { round1 } from './number'
import { drawerSettings, getMaterial } from './settings'
import type { CabinetModule, EdgeOverlay, FrontKind, FrontSection, Settings } from './types'

/** Kapak / çekmece önü kenarının gövde dış ölçüsünden düşümü. */
export function edgeDeduction(edge: EdgeOverlay, T: number, gap: number): number {
  switch (edge) {
    case 'full':
      return gap / 2
    case 'half':
      return T / 2 + gap / 2
    case 'inset':
      return T + gap
  }
}

export const FRONT_KIND_LABELS: Record<FrontKind, string> = {
  doors: 'Kapak',
  drawer: 'Çekmece',
  oven: 'Fırın',
  open: 'Açık raf',
}

/** Ankastre fırın için önerilen en küçük iç boşluk yüksekliği (mm). */
export const OVEN_NICHE_MIN = 590
/** Satılan ray boyları (mm); derinliğe sığan en uzunu seçilir. */
export const RAIL_LENGTHS = [250, 270, 300, 350, 400, 450, 500, 550, 600, 650]
/** Ray arkada bu kadar boşluk ister (mm). */
const RAIL_BACK_CLEARANCE = 10
/** Kutu bundan alçak çıkarsa çekmece olmaz (mm). */
const MIN_BOX_HEIGHT = 30

/** Bir katın yeri: ön yüzün y aralığı ve arkasındaki iç boşluk (gövde altından, ayak hariç). */
export interface SectionSpan {
  section: FrontSection
  index: number
  /** Ön yüz (kapak/çekmece önü/fırın) alt ve üst kenarı */
  fy0: number
  fy1: number
  /** İç boşluk: alttaki tabla/taban üstünden üstteki tabla/tavan altına */
  iy0: number
  iy1: number
}

/** İki kat arasındaki sabit yatay parça (çekmece-çekmece arasında yoktur). */
export interface FixedPanel {
  name: 'Ara tabla' | 'Fırın tablası'
  y0: number
  y1: number
}

export interface FrontLayout {
  sections: SectionSpan[]
  panels: FixedPanel[]
  /** Katların paylaştığı toplam ön yüz boyu (aralar hariç) */
  available: number
  /** En üst kat fırınsa ön kuşak konmaz, fırın tezgahın altına kadar çıkar */
  ovenOnTop: boolean
  errors: string[]
}

export const hasFronts = (m: CabinetModule): m is CabinetModule & { fronts: FrontSection[] } => !!m.fronts && m.fronts.length > 0

/** Ön yüzün kenar düşümleri: kapak tipine göre (gömmede içeride, diğerlerinde bini). */
export function frontEdges(m: CabinetModule, s: Settings) {
  const T = getMaterial(s, s.carcassMaterialId).thickness
  const side: EdgeOverlay = m.door.kind === 'halfOverlay' ? 'half' : m.door.kind === 'inset' ? 'inset' : 'full'
  return {
    T,
    left: edgeDeduction(m.door.left ?? side, T, s.doorGap),
    right: edgeDeduction(m.door.right ?? side, T, s.doorGap),
    vertical: edgeDeduction(m.door.kind === 'inset' ? 'inset' : 'full', T, s.doorGap),
  }
}

/** Katların boyu boş olanlar kalan yeri eşit paylaşır. */
export function frontLayout(m: CabinetModule, s: Settings): FrontLayout | null {
  if (!hasFronts(m)) return null
  const fronts = m.fronts
  const { T, vertical } = frontEdges(m, s)
  const Hc = m.height - m.plinthHeight
  const n = fronts.length
  const ovenOnTop = fronts[n - 1].kind === 'oven'
  const innerBottom = m.hasBottom ? T : 0
  const innerTop = Hc - (m.hasTop || (m.topRails && !ovenOnTop) ? T : 0)
  const available = round1(Hc - 2 * vertical - (n - 1) * s.doorMidGap)
  const errors: string[] = []

  const fixedSum = fronts.reduce((a, f) => a + (f.height ?? 0), 0)
  const autos = fronts.filter((f) => f.height === undefined).length
  const auto = autos > 0 ? (available - fixedSum) / autos : 0
  if (fronts.some((f) => f.height !== undefined && !(f.height > 0))) errors.push('Kat boyları sıfırdan büyük olmalı')
  else if (autos > 0 && auto <= 0) errors.push(`Kat boyları toplamı ${round1(fixedSum)} mm, kullanılabilir ön boyu ${available} mm; boyu boş katlara yer kalmıyor`)
  else if (autos === 0 && Math.abs(fixedSum - available) > 0.05) {
    const diff = round1(fixedSum - available)
    errors.push(`Kat boyları toplamı ${round1(fixedSum)} mm, ${available} mm olmalı (${Math.abs(diff)} mm ${diff > 0 ? 'fazla' : 'eksik'}). Bir katın boyunu boş bırakın ya da “Eşit yap”a basın.`)
  }

  // Ön yüzler alttan üste
  const spans: SectionSpan[] = []
  let y = vertical
  fronts.forEach((section, index) => {
    const h = section.height ?? auto
    spans.push({ section, index, fy0: y, fy1: y + h, iy0: innerBottom, iy1: innerTop })
    y += h + s.doorMidGap
  })
  // Kat arası: aralığın ortası. Çekmece-çekmece arası boş, diğerlerinde sabit tabla.
  const panels: FixedPanel[] = []
  for (let i = 0; i < n - 1; i++) {
    const b = spans[i].fy1 + s.doorMidGap / 2
    const lower = spans[i]
    const upper = spans[i + 1]
    if (lower.section.kind === 'drawer' && upper.section.kind === 'drawer') {
      lower.iy1 = b
      upper.iy0 = b
      continue
    }
    const panel: FixedPanel = { name: lower.section.kind === 'oven' || upper.section.kind === 'oven' ? 'Fırın tablası' : 'Ara tabla', y0: b - T / 2, y1: b + T / 2 }
    panels.push(panel)
    lower.iy1 = panel.y0
    upper.iy0 = panel.y1
  }
  for (const sp of spans) {
    sp.fy0 = round1(sp.fy0)
    sp.fy1 = round1(sp.fy1)
    sp.iy0 = round1(sp.iy0)
    sp.iy1 = round1(sp.iy1)
    if (errors.length === 0 && sp.iy1 - sp.iy0 <= 0) errors.push(`${sp.index + 1}. katın iç yüksekliği kalmıyor; kat boylarını büyütün`)
  }
  return { sections: spans, panels: panels.map((p) => ({ ...p, y0: round1(p.y0), y1: round1(p.y1) })), available, ovenOnTop, errors }
}

/** Çekmece kutusunun dış ölçüleri ve gövde içindeki yeri (x soldan, y gövde altından, z önden). */
export interface DrawerBox {
  /** Alttan sırası (1'den) */
  no: number
  sectionIndex: number
  rail: number
  width: number
  height: number
  depth: number
  x0: number
  y0: number
  z0: number
}

export function drawerBoxes(m: CabinetModule, s: Settings, layout = frontLayout(m, s)): { boxes: DrawerBox[]; errors: string[] } {
  if (!layout || layout.errors.length > 0) return { boxes: [], errors: [] }
  const d = drawerSettings(s)
  const T = getMaterial(s, s.carcassMaterialId).thickness
  const tDoor = getMaterial(s, s.doorMaterialId).thickness
  const z0 = m.door.kind === 'inset' ? tDoor : 0
  const Wi = m.width - 2 * T
  const drawers = layout.sections.filter((sp) => sp.section.kind === 'drawer')
  if (drawers.length === 0) return { boxes: [], errors: [] }
  const errors: string[] = []
  const rail = [...RAIL_LENGTHS].reverse().find((r) => r <= m.depth - z0 - RAIL_BACK_CLEARANCE)
  if (rail === undefined) return { boxes: [], errors: [`Derinlik çekmece rayına yetmiyor (en kısa ray ${RAIL_LENGTHS[0]} mm)`] }
  const width = d.system === 'metal' ? Wi : Wi - 2 * d.sideClearance
  const depth = rail - d.depthDeduction
  if (d.system !== 'metal' && width <= 2 * T) errors.push('Çekmece kutusu için en yetmiyor')
  const boxes = drawers.map((sp, i) => {
    const height = round1(sp.iy1 - sp.iy0 - d.heightClearance)
    if (height < MIN_BOX_HEIGHT) errors.push(`${i + 1}. çekmecenin kutusu ${height} mm çıkıyor; çekmece önünü büyütün`)
    return { no: i + 1, sectionIndex: sp.index, rail, width: round1(width), height, depth: round1(depth), x0: round1(T + (Wi - width) / 2), y0: round1(sp.iy0 + d.heightClearance / 2), z0 }
  })
  return { boxes, errors }
}

/** Ankastre fırın boşlukları (iç yükseklik); fırın katı yoksa boş. */
export function ovenNiches(m: CabinetModule, s: Settings): number[] {
  const l = frontLayout(m, s)
  if (!l || l.errors.length > 0) return []
  return l.sections.filter((sp) => sp.section.kind === 'oven').map((sp) => round1(sp.iy1 - sp.iy0))
}

/** Engel olmayan ama dikkat edilmesi gereken durumlar. */
export function frontWarnings(m: CabinetModule, s: Settings): string[] {
  return ovenNiches(m, s)
    .filter((h) => h < OVEN_NICHE_MIN)
    .map((h) => `Fırın boşluğu ${h} mm; ankastre fırınlar genelde en az ${OVEN_NICHE_MIN} mm ister. Alttaki çekmeceyi küçültün.`)
}

/** Ön düzen hataları: parça hesabından önce. */
export function validateFronts(m: CabinetModule, s: Settings): string[] {
  if (!hasFronts(m)) return []
  const errors: string[] = []
  if (m.door.kind === 'sliding') errors.push('Sürgülü kapak, katlara bölünmüş önle kullanılamaz; kapak tipini değiştirin')
  if (m.dividers > 0 && (m.fronts.length > 1 || m.fronts.some((f) => f.kind === 'drawer' || f.kind === 'oven')))
    errors.push('Orta dikme, katlara bölünmüş önle kullanılamaz')
  if (m.fronts.some((f) => f.shelves !== undefined && !(Number.isInteger(f.shelves) && f.shelves >= 0))) errors.push('Raf sayısı sıfır veya pozitif tam sayı olmalı')
  if (errors.length > 0) return errors
  const l = frontLayout(m, s)!
  if (l.errors.length > 0) return l.errors
  return drawerBoxes(m, s, l).errors
}

/** “Eşit yap”: fırın katları yerinde kalır, diğerleri kalan yeri eşit paylaşır. */
export function equalizeFronts(m: CabinetModule, s: Settings): FrontSection[] | undefined {
  if (!hasFronts(m)) return m.fronts
  const l = frontLayout(m, s)
  return m.fronts.map((f, i) => {
    if (f.kind !== 'oven') return { ...f, height: undefined }
    const sp = l?.sections[i]
    return { ...f, height: sp && l.errors.length === 0 ? round1(sp.fy1 - sp.fy0) : f.height }
  })
}

const sec = (kind: FrontKind, height?: number, shelves?: number): FrontSection => ({ id: crypto.randomUUID(), kind, height, shelves })

/** Hazır ön düzenler (alttan üste). */
export const FRONT_TEMPLATES: { key: string; label: string; make(): FrontSection[] | undefined }[] = [
  { key: 'single', label: 'Bölmesiz (tek kapak katı)', make: () => undefined },
  { key: 'd3', label: '3 çekmece (alttaki büyük)', make: () => [sec('drawer'), sec('drawer', 220), sec('drawer', 220)] },
  { key: 'd2', label: '2 çekmece', make: () => [sec('drawer'), sec('drawer')] },
  { key: 'd4', label: '4 çekmece', make: () => [sec('drawer'), sec('drawer'), sec('drawer'), sec('drawer')] },
  { key: 'topDrawer', label: 'Üstte çekmece, altta kapak', make: () => [sec('doors', undefined, 1), sec('drawer', 150)] },
  { key: 'bottomDrawer', label: 'Altta çekmece, üstte kapak', make: () => [sec('drawer', 150), sec('doors', undefined, 1)] },
  { key: 'oven', label: 'Fırın + altta çekmece', make: () => [sec('drawer', 110), sec('oven')] },
]

export const newSection = (kind: FrontKind): FrontSection => sec(kind, undefined, kind === 'doors' || kind === 'open' ? 1 : undefined)

/** Listede kısa açıklama: "3 çekmece", "fırın, 1 çekmece", "kapak, 1 çekmece". */
export function frontSummary(m: CabinetModule): string {
  if (!hasFronts(m)) return ''
  const count = (k: FrontKind) => m.fronts.filter((f) => f.kind === k).length
  const parts: string[] = []
  if (count('oven')) parts.push(count('oven') > 1 ? `${count('oven')} fırın` : 'fırın')
  if (count('doors')) parts.push(count('doors') > 1 ? `${count('doors')} kapak katı` : 'kapak')
  if (count('drawer')) parts.push(`${count('drawer')} çekmece`)
  if (count('open')) parts.push('açık raf')
  return parts.join(', ')
}
