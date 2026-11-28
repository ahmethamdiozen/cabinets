import type { CutJob, PartRow } from './aggregate'
import type { CutList, CutListRow } from './types'

export function newCutListRow(): CutListRow {
  return { id: crypto.randomUUID(), name: '', length: 0, width: 0, qty: 1, grainLocked: false }
}

export function isValidRow(r: CutListRow): boolean {
  return r.length > 0 && r.width > 0 && Number.isInteger(r.qty) && r.qty >= 1
}

/** Satır numarası = sıra + 1; geçersiz satırlar numara tüketir ama hesaba girmez. */
export function cutListJob(list: CutList): { job: CutJob | null; legend: PartRow[] } {
  const legend: PartRow[] = []
  list.rows.forEach((r, i) => {
    if (!isValidRow(r)) return
    legend.push({
      no: i + 1,
      materialId: list.material.id,
      length: r.length,
      width: r.width,
      qty: r.qty,
      grainLocked: r.grainLocked,
      names: r.name.trim() ? [r.name.trim()] : [],
      notches: [],
      notes: [],
    })
  })
  if (legend.length === 0) return { job: null, legend }
  const m = list.material
  return {
    legend,
    job: {
      material: m,
      input: {
        sheetLength: m.sheetLength,
        sheetWidth: m.sheetWidth,
        grained: m.grained,
        kerf: list.kerf,
        trim: list.trim,
        pieces: legend.flatMap((r) =>
          Array.from({ length: r.qty }, (_, k) => ({ id: `${r.no}#${k}`, label: String(r.no), length: r.length, width: r.width, grainLocked: r.grainLocked })),
        ),
      },
    },
  }
}
