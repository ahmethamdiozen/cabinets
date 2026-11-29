import { describe, expect, test } from 'vitest'
import { doorParts, frontRects } from './doors'
import { drawerBoxes, equalizeFronts, frontLayout, frontWarnings, FRONT_TEMPLATES, ovenNiches, validateFronts } from './fronts'
import { generateModuleParts } from './generate'
import { moduleHardware, projectHardware } from './hardware'
import { createFromTemplate, createModule } from './modules/presets'
import { DEFAULT_SETTINGS as s, drawerDefaults } from './settings'
import type { CabinetModule, FrontSection } from './types'

const base = createModule('kitchenBase') // 600 × 820 × 560, ayak 100 → gövde 720
const sec = (kind: FrontSection['kind'], height?: number, shelves?: number): FrontSection => ({ id: `${kind}${height ?? ''}${Math.random()}`, kind, height, shelves })
const withFronts = (fronts: FrontSection[], over: Partial<CabinetModule> = {}): CabinetModule => ({ ...base, ...over, fronts })
const tpl = (key: string) => withFronts(FRONT_TEMPLATES.find((t) => t.key === key)!.make()!)
const partsOf = (m: CabinetModule, settings = s) => {
  const r = generateModuleParts(m, settings)
  expect(r.errors).toEqual([])
  return r.parts.map((p) => [p.name, p.length, p.width, p.qty, p.materialId])
}

describe('ön katları', () => {
  test('boyu boş katlar kalan yeri eşit paylaşır; çekmece önleri alttan üste', () => {
    // 720 − 2 × 1,5 (tam bini) − 2 × 3 (kat araları) = 711; üstteki iki 220, alttaki 271.
    const m = tpl('d3')
    const l = frontLayout(m, s)!
    expect(l.available).toBe(711)
    expect(l.sections.map((x) => [x.fy0, x.fy1])).toEqual([
      [1.5, 272.5],
      [275.5, 495.5],
      [498.5, 718.5],
    ])
    // Çekmece-çekmece arasında tabla yok
    expect(l.panels).toEqual([])
    expect(doorParts(m, s).map((p) => [p.name, p.length, p.width, p.qty])).toEqual([
      ['Çekmece önü', 271, 597, 1],
      ['Çekmece önü', 220, 597, 2],
    ])
  })

  test('toplam tutmazsa açık hata; Eşit yap fırın dışındakileri otomatiğe çevirir', () => {
    const m = withFronts([sec('drawer', 300), sec('drawer', 300), sec('drawer', 300)])
    expect(validateFronts(m, s)[0]).toContain('189 mm fazla')
    const eq = withFronts(equalizeFronts(m, s)!)
    expect(validateFronts(eq, s)).toEqual([])
    expect(frontRects(eq, s).map((r) => r.y1 - r.y0)).toEqual([237, 237, 237])
    const oven = tpl('oven')
    expect(equalizeFronts(oven, s)!.map((f) => [f.kind, f.height])).toEqual([
      ['drawer', undefined],
      ['oven', 604],
    ])
  })

  test('sürgülü kapak ve orta dikme katlı önle kullanılamaz', () => {
    expect(validateFronts(withFronts([sec('drawer'), sec('doors')], { door: { kind: 'sliding' } }), s)[0]).toContain('Sürgülü')
    expect(validateFronts(withFronts([sec('drawer'), sec('drawer')], { dividers: 1 }), s)[0]).toContain('Orta dikme')
  })
})

describe('çekmece kutusu', () => {
  test('gizli ray (varsayılan): kutu eni iç en − 2 × 5, ray 550, kanallı taban', () => {
    const m = tpl('d3')
    const { boxes } = drawerBoxes(m, s)
    expect(boxes.map((b) => [b.width, b.height, b.depth, b.rail])).toEqual([
      [554, 236, 540, 550],
      [554, 203, 540, 550],
      [554, 185, 540, 550],
    ])
    const parts = partsOf(m)
    expect(parts).toContainEqual(['Çekmece yanı (alttan 1)', 540, 236, 2, 'govde'])
    expect(parts).toContainEqual(['Çekmece iç önü (alttan 1)', 518, 236, 1, 'govde'])
    expect(parts).toContainEqual(['Çekmece arkası (alttan 1)', 518, 236, 1, 'govde'])
    // Taban: (554 − 36 + 2 × 8) × (540 − 36 + 2 × 8)
    expect(parts).toContainEqual(['Çekmece tabanı', 534, 520, 3, 'arkalik'])
  })

  test('teleskopik ray: her yanda 12,5 pay, taban alttan çakma (kutu ölçüsünde)', () => {
    const t = { ...s, drawer: drawerDefaults('telescopic') }
    const parts = partsOf(withFronts([sec('drawer'), sec('drawer')]), t)
    expect(parts).toContainEqual(['Çekmece tabanı', 539, 550, 2, 'arkalik'])
    expect(parts.find((p) => String(p[0]).startsWith('Çekmece yanı'))?.slice(1, 3)).toEqual([550, 322])
  })

  test('metal sistem: yalnız taban ve arka kesilir', () => {
    const t = { ...s, drawer: drawerDefaults('metal') }
    const parts = partsOf(withFronts([sec('drawer'), sec('drawer')]), t)
    expect(parts.filter((p) => String(p[0]).startsWith('Çekmece')).map((p) => p[0])).toEqual(['Çekmece tabanı', 'Çekmece arkası', 'Çekmece önü'])
    expect(parts).toContainEqual(['Çekmece tabanı', 489, 526, 2, 'govde'])
  })

  test('çekmece çok dar ya da derinlik yetmezse hata', () => {
    expect(validateFronts(withFronts([sec('drawer', 40), sec('doors')]), s)[0]).toContain('1. çekmecenin kutusu')
    expect(validateFronts(withFronts([sec('drawer')], { depth: 250 }), s)[0]).toContain('Derinlik')
  })
})

describe('fırın dolabı', () => {
  test('fırın tablası, ön kuşak yok, tam arkalık, fırın boşluğu 598', () => {
    const m = tpl('oven')
    expect(ovenNiches(m, s)).toEqual([598])
    expect(frontWarnings(m, s)).toEqual([])
    const parts = partsOf(m)
    expect(parts).toContainEqual(['Fırın tablası', 564, 560, 1, 'govde'])
    expect(parts).toContainEqual(['Kuşak', 564, 100, 1, 'govde'])
    expect(parts).toContainEqual(['Arkalık', 716, 596, 1, 'arkalik'])
    expect(parts).toContainEqual(['Çekmece önü', 110, 597, 1, 'kapak'])
    expect(parts).toContainEqual(['Çekmece yanı', 540, 66, 2, 'govde'])
    // Fırının önü parça değildir
    expect(parts.filter((p) => p[4] === 'kapak')).toHaveLength(1)
  })
  test('çekmece büyürse fırın boşluğu uyarısı', () => {
    const m = withFronts([sec('drawer', 150), sec('oven')])
    expect(frontWarnings(m, s)[0]).toContain('558 mm')
  })
})

test('kapak + çekmece: arada ara tabla, raf kapaklı katın içinde', () => {
  const parts = partsOf(tpl('topDrawer'))
  expect(parts).toContainEqual(['Ara tabla', 564, 560, 1, 'govde'])
  expect(parts).toContainEqual(['Kapak', 564, 597, 1, 'kapak'])
  expect(parts).toContainEqual(['Çekmece önü', 150, 597, 1, 'kapak'])
  expect(parts.filter((p) => p[0] === 'Raf')).toHaveLength(1)
})

test('bölünmemiş önlü modül eskisi gibi', () => {
  expect(frontLayout(base, s)).toBeNull()
  expect(frontRects(base, s).map((r) => r.kind)).toEqual(['door'])
})

test('şablonlar: ad sıra numaralı, çekmeceli ve fırınlı ön düzenle', () => {
  const a = createFromTemplate('drawerBase', [])
  const b = createFromTemplate('drawerBase', [a])
  expect([a.name, b.name]).toEqual(['Çekmeceli dolap 1', 'Çekmeceli dolap 2'])
  expect(a.fronts!.map((f) => f.kind)).toEqual(['drawer', 'drawer', 'drawer'])
  expect(createFromTemplate('ovenBase', []).fronts!.map((f) => f.kind)).toEqual(['drawer', 'oven'])
  expect(createFromTemplate('kitchenWall', []).fronts).toBeUndefined()
})

describe('hırdavat', () => {
  test('kapaklı dolap: menteşe, kulp, raf pimi', () => {
    expect(moduleHardware(base, s)).toEqual([
      { name: 'Menteşe', unit: 'adet', qty: 2, size: undefined },
      { name: 'Kulp', unit: 'adet', qty: 1, size: undefined },
      { name: 'Raf pimi', unit: 'adet', qty: 4, size: undefined },
    ])
  })
  test('proje: adetle çarpılır, aynı ray boyu birleşir, hatalı modül sayılmaz', () => {
    const d = { ...tpl('d3'), name: 'Ç', quantity: 2 }
    const o = { ...tpl('oven'), name: 'F' }
    const bad = { ...base, name: 'Bozuk', width: 0 }
    const rows = projectHardware([d, o, bad], s)
    expect(rows.map((r) => [r.name, r.size, r.qty, r.modules.join()])).toEqual([
      ['Çekmece rayı (Sunta kutu + gizli ray)', '550 mm', 7, 'Ç,F'],
      ['Kulp', undefined, 7, 'Ç,F'],
    ])
  })
  test('boy dolabı kapağında 4 menteşe, gardıropta sürgü takımı', () => {
    expect(moduleHardware(createModule('tall'), s).find((x) => x.name === 'Menteşe')?.qty).toBe(4)
    expect(moduleHardware(createModule('wardrobe'), s)[0]).toMatchObject({ name: 'Sürgülü kapak ray takımı', size: '1200 mm', qty: 1 })
  })
})
