import { buildModuleGeometry, partsFromGeometry } from './geometry'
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

/** Kapaklar hariç gövde parçaları (kertikler dahil); qty tek modül içindir. */
export function carcassParts(m: CabinetModule, s: Settings): Part[] {
  return partsFromGeometry(m, buildModuleGeometry(m, s), s)
}
