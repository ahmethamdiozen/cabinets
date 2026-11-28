import { EPS, intersectBox, type Box3 } from '../geometry/box3'
import { formatMm } from '../number'
import { getMaterial } from '../settings'
import type { CabinetModule, Notch, Settings } from '../types'
import { carcassGeometry } from './box'
import type { SolidPart } from './geometry'

/**
 * Kertik kutusu N, kapama kabuğuyla genişletilmiş E ve kabuk parçaları.
 * Kural (spec): iç x/y yüzlerde T, önde arkalık kalınlığı kadar büyütülür; dikey kapama E boyunca,
 * yatay kapama N eni boyunca, kertik arkalığı E'nin önünde ve her kenardan geri payı kadar küçük.
 */
export function notchBoxes(m: CabinetModule, s: Settings, n: Notch): { N: Box3; E: Box3; shell: SolidPart[] } {
  const { T, Hc } = carcassGeometry(m, s)
  const W = m.width
  const D = m.depth
  const tb = getMaterial(s, s.backMaterialId).thickness
  const a = s.backInset
  const N: Box3 = {
    x0: Math.max(0, n.x),
    x1: Math.min(W, n.x + n.width),
    y0: Math.max(0, n.y),
    y1: Math.min(Hc, n.y + n.height),
    z0: D - n.depth,
    z1: D,
  }
  const li = N.x0 > EPS
  const ri = N.x1 < W - EPS
  const bi = N.y0 > EPS
  const ti = N.y1 < Hc - EPS
  const E: Box3 = {
    x0: N.x0 - (li ? T : 0),
    x1: N.x1 + (ri ? T : 0),
    y0: N.y0 - (bi ? T : 0),
    y1: N.y1 + (ti ? T : 0),
    z0: N.z0 - tb,
    z1: D,
  }
  const cm = s.carcassMaterialId
  const ey0 = Math.max(0, E.y0)
  const ey1 = Math.min(Hc, E.y1)
  const shell: SolidPart[] = []
  const vertical = (x0: number, x1: number, q: string) =>
    shell.push({ name: 'Kertik kapama (dikey)', qualifier: q, materialId: cm, box: { x0, x1, y0: ey0, y1: ey1, z0: N.z0, z1: D }, uAxis: 'y', vAxis: 'z' })
  const horizontal = (y0: number, y1: number, q: string) =>
    shell.push({ name: 'Kertik kapama (yatay)', qualifier: q, materialId: cm, box: { x0: N.x0, x1: N.x1, y0, y1, z0: N.z0, z1: D }, uAxis: 'x', vAxis: 'z' })
  if (li) vertical(N.x0 - T, N.x0, 'sol')
  if (ri) vertical(N.x1, N.x1 + T, 'sağ')
  if (bi) horizontal(N.y0 - T, N.y0, 'alt')
  if (ti) horizontal(N.y1, N.y1 + T, 'üst')
  shell.push({
    name: 'Kertik arkalığı',
    materialId: s.backMaterialId,
    box: { x0: Math.max(0, E.x0) + a, x1: Math.min(W, E.x1) - a, y0: ey0 + a, y1: ey1 - a, z0: N.z0 - tb, z1: N.z0 },
    uAxis: 'y',
    vAxis: 'x',
  })
  return { N, E, shell }
}

export function validateNotches(m: CabinetModule, s: Settings): string[] {
  const list = m.notches ?? []
  if (list.length === 0) return []
  const { T, Hc } = carcassGeometry(m, s)
  const tb = getMaterial(s, s.backMaterialId).thickness
  // Kenarla kertik arasında kapama sığmayacak kadar dar (0 < boşluk < T) bir aralık kalmamalı.
  const tooNear = (gap: number) => gap > EPS && gap < T - EPS
  const errors = new Set<string>()
  for (const n of list) {
    if (!(n.width > 0 && n.height > 0 && n.depth > 0 && n.depth + tb < m.depth))
      errors.add('Kertik ölçüleri sıfırdan büyük, derinlik dolap derinliğinden küçük olmalı')
    else if (n.x < -EPS || n.y < -EPS || n.x + n.width > m.width + EPS || n.y + n.height > Hc + EPS) errors.add('Kertik dolabın dışına taşıyor')
    else if (tooNear(n.x) || tooNear(m.width - n.x - n.width) || tooNear(n.y) || tooNear(Hc - n.y - n.height))
      errors.add(`Kertik kenara çok yakın: kenara yaslayın ya da en az ${formatMm(T)} mm boşluk bırakın`)
  }
  if (errors.size === 0) {
    const boxes = list.map((n) => notchBoxes(m, s, n).E)
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) if (intersectBox(boxes[i], boxes[j])) errors.add('Kertikler birbirine değmemeli')
  }
  return [...errors]
}

type PresetKey = 'colRight' | 'colLeft' | 'beamTop' | 'pipeBottom'

export const NOTCH_PRESETS: { key: PresetKey; label: string; make(m: CabinetModule, s: Settings): Notch }[] = (() => {
  const size = 100
  const mk = (m: CabinetModule, s: Settings, f: (W: number, Hc: number) => Omit<Notch, 'id' | 'depth'>): Notch => {
    const { Hc } = carcassGeometry(m, s)
    return { id: crypto.randomUUID(), depth: Math.min(size, Math.floor(m.depth / 2)), ...f(m.width, Hc) }
  }
  return [
    { key: 'colRight', label: 'Sağ arka köşede kolon', make: (m, s) => mk(m, s, (W, Hc) => ({ x: W - size, width: size, y: 0, height: Hc })) },
    { key: 'colLeft', label: 'Sol arka köşede kolon', make: (m, s) => mk(m, s, (_W, Hc) => ({ x: 0, width: size, y: 0, height: Hc })) },
    { key: 'beamTop', label: 'Üstte kiriş', make: (m, s) => mk(m, s, (W, Hc) => ({ x: 0, width: W, y: Hc - size, height: size })) },
    { key: 'pipeBottom', label: 'Altta boru', make: (m, s) => mk(m, s, (W) => ({ x: 0, width: W, y: 0, height: size })) },
  ]
})()
