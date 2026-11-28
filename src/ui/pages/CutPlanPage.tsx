import { useMemo, useState } from 'react'
import { buildCutJobs, type CutJob, type PartRow } from '../../domain/aggregate'
import { formatMm } from '../../domain/number'
import { cutSteps } from '../../optimizer/cutSequence'
import type { Direction, Layout, OptimizeResult } from '../../optimizer/types'
import type { Project } from '../../domain/types'
import { SheetSvg } from '../components/SheetSvg'
import { useOptimizer } from '../hooks/useOptimizer'
import { ModuleErrors, useProjectRows } from './PartsPage'

const DIR_LABEL: Record<Direction, string> = { along: 'Boyuna', across: 'Enine' }
const pct = (x: number) => `%${Math.round(x * 100)}`

export function CutPlanPage({ project }: { project: Project }) {
  const { rows, errors } = useProjectRows(project)
  const jobs = useMemo(() => buildCutJobs(rows, project.settings), [rows, project.settings])
  const inputs = useMemo(() => (jobs.length ? jobs.map((j) => j.input) : null), [jobs])
  const { results, busy } = useOptimizer(inputs)

  const total = results?.reduce((a, r) => a + r.best.stats.sheetCount, 0)

  return (
    <>
      <div className="actions no-print" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
        <h1 style={{ margin: 0 }}>Kesim planı</h1>
        <button type="button" className="btn" onClick={() => window.print()} disabled={!results}>
          Yazdır
        </button>
      </div>
      <ModuleErrors errors={errors} />
      {jobs.length === 0 && <p className="empty">Kesilecek parça yok. Önce modül ekleyin.</p>}
      {busy && <p className="note">Hesaplanıyor…</p>}
      {results && (
        <>
          <p className="note">
            Toplam {total} plaka:{' '}
            {jobs.map((j, i) => `${j.material.name} ${results[i].best.stats.sheetCount}`).join(', ')}.
          </p>
          {jobs.map((job, i) => (
            <MaterialPlan key={job.material.id} job={job} result={results[i]} rows={rows} />
          ))}
        </>
      )}
    </>
  )
}

/** Aynı satırdan (aynı numara) gelen sığmayan parçaları tek uyarıda topla. */
function groupUnplaced(layout: Layout) {
  const g = new Map<string, { u: Layout['unplaced'][number]; count: number }>()
  for (const u of layout.unplaced) {
    const cur = g.get(u.piece.label)
    if (cur) cur.count += 1
    else g.set(u.piece.label, { u, count: 1 })
  }
  return [...g.values()]
}

function MaterialPlan({ job, result, rows }: { job: CutJob; result: OptimizeResult; rows: PartRow[] }) {
  const [picked, setPicked] = useState<Direction | null>(null)
  const dir = picked ?? result.best.strategy.direction
  const layout: Layout = result.byDirection[dir]
  const best = result.best.strategy.direction
  const legend = rows.filter((r) => r.materialId === job.material.id)

  return (
    <section className="section">
      <h2>{job.material.name}</h2>

      <div className="compare no-print" role="group" aria-label="Kesim yönü">
        {(['along', 'across'] as const).map((d) => {
          const s = result.byDirection[d].stats
          return (
            <button key={d} type="button" aria-pressed={d === dir} onClick={() => setPicked(d)}>
              <div>
                <strong>{DIR_LABEL[d]}</strong>
                {d === best && <span className="badge">Önerilen</span>}
              </div>
              <div className="big">{s.sheetCount} plaka</div>
              <div className="muted">
                Fire {pct(s.wastePct)}, {s.cutCount} kesim
              </div>
            </button>
          )
        })}
      </div>
      <p className="muted">
        {DIR_LABEL[dir]}: ilk kesimler plakanın {dir === 'along' ? 'uzun kenarına paralel' : 'kısa kenarına paralel'}, testere {formatMm(job.input.kerf)} mm.
      </p>

      {layout.unplaced.length > 0 && (
        <div className="alert" role="alert">
          <ul>
            {groupUnplaced(layout).map(({ u, count }) => (
              <li key={u.piece.label}>
                {u.piece.label} numaralı parça ({formatMm(u.piece.length)}×{formatMm(u.piece.width)}){count > 1 ? `, ${count} adet,` : ''} plakaya sığmıyor
                {u.reason === 'grain' ? ' — damar yönü nedeniyle döndürülemiyor' : ''}
              </li>
            ))}
          </ul>
        </div>
      )}

      {layout.sheets.map((sheet, i) => {
        const title = `${job.material.name}, plaka ${i + 1} / ${layout.sheets.length}`
        const offcuts = sheet.offcuts.filter((r) => r.w >= 100 && r.h >= 100)
        return (
          <div key={i} className="sheet">
            <h3>{title}</h3>
            <SheetSvg sheet={sheet} input={job.input} title={title} />
            <ol className="steps">
              {cutSteps(sheet, job.input, dir).map((s, k) =>
                s.startsWith('  ') ? (
                  <li key={k} className="sub">
                    {s.trim()}
                  </li>
                ) : (
                  <li key={k}>{s}</li>
                ),
              )}
            </ol>
            {offcuts.length > 0 && (
              <p className="muted">
                Kullanılabilir artık: {offcuts.map((r) => `${formatMm(r.w)}×${formatMm(r.h)}`).join(', ')}
              </p>
            )}
          </div>
        )
      })}

      <details>
        <summary>Parça numaraları</summary>
        <div className="table-wrap" style={{ marginTop: 8 }}>
          <table>
            <tbody>
              {legend.map((r) => (
                <tr key={r.no}>
                  <td className="num">{r.no}</td>
                  <td className="num">
                    {formatMm(r.length)}×{formatMm(r.width)}
                  </td>
                  <td className="num">{r.qty} adet</td>
                  <td className="muted">{r.names.join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  )
}
