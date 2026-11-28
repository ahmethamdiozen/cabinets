import type { OptimizeInput, Piece } from '../optimizer/types'
import { getMaterial } from './settings'
import type { Material, Part, PartNotch, Settings } from './types'

export interface PartRow {
  no: number
  materialId: string
  length: number
  width: number
  qty: number
  grainLocked: boolean
  names: string[]
  notches: PartNotch[]
  notes: string[]
}

export function aggregateParts(parts: Part[]): PartRow[] {
  const map = new Map<string, Omit<PartRow, 'no'>>()
  for (const p of parts) {
    // Damarsız parçada yön önemsiz: uzun kenar length olsun ki 564×560 ile 560×564 birleşsin (kertik de döner).
    const rotate = !p.grainLocked && p.length < p.width
    const [length, width] = rotate ? [p.width, p.length] : [p.length, p.width]
    const notches = (p.notches ?? []).map((n) => (rotate ? { ...n, u0: n.v0, u1: n.v1, v0: n.u0, v1: n.u1 } : n))
    const sig = notches.map((n) => `${n.u0},${n.u1},${n.v0},${n.v1}`).join(';')
    const key = `${p.materialId}|${length}|${width}|${p.grainLocked}|${sig}`
    const name = `${p.moduleName} – ${p.name}`
    const row = map.get(key)
    if (row) {
      row.qty += p.qty
      if (!row.names.includes(name)) row.names.push(name)
      if (p.note && !row.notes.includes(p.note)) row.notes.push(p.note)
    } else {
      map.set(key, { materialId: p.materialId, length, width, qty: p.qty, grainLocked: p.grainLocked, names: [name], notches, notes: p.note ? [p.note] : [] })
    }
  }
  return [...map.values()]
    .sort((a, b) => a.materialId.localeCompare(b.materialId) || b.length * b.width - a.length * a.width || b.length - a.length)
    .map((r, i) => ({ ...r, no: i + 1 }))
}

export interface CutJob {
  material: Material
  input: OptimizeInput
}

export function buildCutJobs(rows: PartRow[], s: Settings): CutJob[] {
  const jobs = new Map<string, CutJob>()
  for (const r of rows) {
    let job = jobs.get(r.materialId)
    if (!job) {
      const material = getMaterial(s, r.materialId)
      job = {
        material,
        input: {
          sheetLength: material.sheetLength,
          sheetWidth: material.sheetWidth,
          grained: material.grained,
          kerf: s.kerf,
          trim: s.sheetTrim,
          pieces: [],
        },
      }
      jobs.set(r.materialId, job)
    }
    for (let i = 0; i < r.qty; i++) {
      const piece: Piece = { id: `${r.no}#${i}`, label: String(r.no), length: r.length, width: r.width, grainLocked: r.grainLocked }
      if (r.notches.length > 0) piece.notches = r.notches.map(({ u0, u1, v0, v1 }) => ({ u0, u1, v0, v1 }))
      job.input.pieces.push(piece)
    }
  }
  return [...jobs.values()]
}
