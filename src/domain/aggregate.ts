import type { OptimizeInput, Piece } from '../optimizer/types'
import { getMaterial } from './settings'
import type { Material, Part, Settings } from './types'

export interface PartRow {
  no: number
  materialId: string
  length: number
  width: number
  qty: number
  grainLocked: boolean
  names: string[]
}

export function aggregateParts(parts: Part[]): PartRow[] {
  const map = new Map<string, Omit<PartRow, 'no'>>()
  for (const p of parts) {
    // Damarsız parçada yön önemsiz: uzun kenar length olsun ki 564×560 ile 560×564 birleşsin.
    const [length, width] = p.grainLocked || p.length >= p.width ? [p.length, p.width] : [p.width, p.length]
    const key = `${p.materialId}|${length}|${width}|${p.grainLocked}`
    const name = `${p.moduleName} – ${p.name}`
    const row = map.get(key)
    if (row) {
      row.qty += p.qty
      if (!row.names.includes(name)) row.names.push(name)
    } else {
      map.set(key, { materialId: p.materialId, length, width, qty: p.qty, grainLocked: p.grainLocked, names: [name] })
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
      job.input.pieces.push(piece)
    }
  }
  return [...jobs.values()]
}
