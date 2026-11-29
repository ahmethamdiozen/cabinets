import type { CabinetModule, Layout } from '../types'

export interface ColorPreset {
  id: string
  name: string
  hex: string
  /** Ahşap desenli (3B'de damar dokusu) */
  grain?: boolean
}

export const COLOR_PRESETS: ColorPreset[] = [
  { id: 'beyaz', name: 'Beyaz lake', hex: '#f4f3ef' },
  { id: 'krem', name: 'Krem', hex: '#ece2cc' },
  { id: 'acik-gri', name: 'Açık gri', hex: '#c9cbc8' },
  { id: 'adacayi', name: 'Adaçayı yeşili', hex: '#a3b09a' },
  { id: 'lacivert', name: 'Lacivert', hex: '#2e3a52' },
  { id: 'antrasit', name: 'Antrasit', hex: '#3c4045' },
  { id: 'siyah', name: 'Mat siyah', hex: '#1f2022' },
  { id: 'mese', name: 'Meşe', hex: '#c9a26b', grain: true },
  { id: 'ceviz', name: 'Ceviz', hex: '#7a5234', grain: true },
  { id: 'granit', name: 'Gri granit', hex: '#8d8f8f' },
  { id: 'mermer', name: 'Beyaz mermer', hex: '#e9e7e2' },
]

export const COLOR_OPTIONS = COLOR_PRESETS.map((c) => ({ value: c.id, label: c.name }))

export function colorOf(id: string | undefined, fallback = 'beyaz'): ColorPreset {
  return COLOR_PRESETS.find((c) => c.id === id) ?? COLOR_PRESETS.find((c) => c.id === fallback) ?? COLOR_PRESETS[0]
}

/** Modülün gövde ve kapak rengi: modülde seçilmişse o, yoksa projenin. */
export function resolveColors(m: CabinetModule, layout: Pick<Layout, 'colors'>): { carcass: ColorPreset; door: ColorPreset } {
  return {
    carcass: colorOf(m.colors?.carcass ?? layout.colors.carcass),
    door: colorOf(m.colors?.door ?? layout.colors.door),
  }
}
