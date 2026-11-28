import { round1 } from '../number'
import { getMaterial } from '../settings'
import type { CabinetModule, Part, Settings } from '../types'

/** Gövde ölçüleri: modül ve malzemeden türeyen ortak değerler. */
export function carcassGeometry(m: CabinetModule, s: Settings) {
  const T = getMaterial(s, s.carcassMaterialId).thickness
  const Hc = m.height - m.plinthHeight
  const nH = (m.hasTop ? 1 : 0) + (m.hasBottom ? 1 : 0)
  // İç yükseklik: üstte tavan ya da kuşak T kadar yer kaplar.
  const Hi = Hc - (m.hasBottom ? T : 0) - (m.hasTop || m.topRails ? T : 0)
  return { T, Hc, nH, Hi, Wi: m.width - 2 * T }
}

/** Kapaklar hariç gövde parçaları; qty tek modül içindir. */
export function carcassParts(m: CabinetModule, s: Settings): Part[] {
  const { T, Hc, nH, Hi, Wi } = carcassGeometry(m, s)
  const W = m.width
  const D = m.depth
  const carcass = getMaterial(s, s.carcassMaterialId)
  const back = getMaterial(s, s.backMaterialId)
  const parts: Part[] = []
  const add = (name: string, length: number, width: number, qty: number, mat = carcass) => {
    if (qty <= 0) return
    parts.push({
      moduleId: m.id,
      moduleName: m.name,
      name,
      length: round1(length),
      width: round1(width),
      qty,
      materialId: mat.id,
      grainLocked: mat.grained,
    })
  }

  const sidesFull = m.join === 'sidesFull'
  add('Yan', sidesFull ? Hc : Hc - nH * T, D, 2)
  const horizontalLen = sidesFull ? W - 2 * T : W
  if (m.hasBottom) add('Taban', horizontalLen, D, 1)
  if (m.hasTop) add('Tavan', horizontalLen, D, 1)
  if (m.topRails) add('Kuşak', Wi, s.railWidth, 2)
  add('Orta dikme', Hi, D, m.dividers)
  const compartments = m.dividers + 1
  add('Raf', (Wi - m.dividers * T) / compartments - s.shelfSideClearance, D - s.shelfFrontSetback, m.shelves * compartments)
  add('Arkalık', Hc - 2 * s.backInset, W - 2 * s.backInset, 1, back)
  return parts
}
