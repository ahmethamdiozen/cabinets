import { useMemo } from 'react'
import { aggregateParts, type PartRow } from '../../domain/aggregate'
import { generateProjectParts } from '../../domain/generate'
import { colorOf } from '../../domain/layout/colors'
import { layoutRuns } from '../../domain/layout/parts'
import { formatMm } from '../../domain/number'
import type { Project } from '../../domain/types'
import { Dim } from '../components/NumberInput'

export function useProjectRows(project: Project) {
  return useMemo(() => {
    const { parts, errors } = generateProjectParts(project)
    return { rows: aggregateParts(parts), errors }
  }, [project])
}

export function ModuleErrors({ errors }: { errors: { moduleName: string; message: string }[] }) {
  if (errors.length === 0) return null
  return (
    <div className="alert" role="alert">
      Şu modüller hesaba katılmadı, ölçülerini düzeltin:
      <ul>
        {errors.map((e, i) => (
          <li key={i}>
            {e.moduleName}: {e.message}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Kertik metinleri ve notlar: listede parça adının altında. */
export function RowExtras({ row }: { row: PartRow }) {
  return (
    <>
      {row.notches.length > 0 && <div className="subline">Kertikli: {row.notches.map((n) => n.text).join('; ')}</div>}
      {row.notes.map((n) => (
        <div key={n} className="subline">
          Not: {n}
        </div>
      ))}
    </>
  )
}

export function groupByMaterial(rows: PartRow[]): Map<string, PartRow[]> {
  const g = new Map<string, PartRow[]>()
  for (const r of rows) g.set(r.materialId, [...(g.get(r.materialId) ?? []), r])
  return g
}

export function PartsPage({ project }: { project: Project }) {
  const { rows, errors } = useProjectRows(project)
  const groups = groupByMaterial(rows)
  const countertops = useMemo(() => layoutRuns(project).countertops, [project])

  return (
    <>
      <div className="actions no-print" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
        <h1 style={{ margin: 0 }}>Parça listesi</h1>
        <button type="button" className="btn" onClick={() => window.print()}>
          Yazdır
        </button>
      </div>
      <p className="muted">
        {project.name}
        {project.customer ? `, ${project.customer}` : ''}
      </p>
      <ModuleErrors errors={errors} />
      {rows.length === 0 && <p className="empty">Listelenecek parça yok. Önce modül ekleyin.</p>}
      {[...groups].map(([materialId, list]) => {
        const mat = project.settings.materials.find((m) => m.id === materialId)
        const area = list.reduce((a, r) => a + r.length * r.width * r.qty, 0) / 1e6
        const sheetArea = mat ? (mat.sheetLength * mat.sheetWidth) / 1e6 : 1
        const count = list.reduce((a, r) => a + r.qty, 0)
        return (
          <section key={materialId} className="section">
            <h2>{mat?.name ?? materialId}</h2>
            <p className="muted">
              {count} parça, {formatMm(area)} m². Alan olarak en az {Math.ceil(area / sheetArea)} plaka; kesin sayı için kesim planına bakın.
            </p>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>No</th>
                    <th>Boy × en</th>
                    <th>Adet</th>
                    <th>Damar</th>
                    <th>Nerede</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((r) => (
                    <tr key={r.no}>
                      <td className="num">{r.no}</td>
                      <td>
                        <Dim a={r.length} b={r.width} />
                      </td>
                      <td className="num">{r.qty}</td>
                      <td>{r.grainLocked ? 'Boy yönünde' : ''}</td>
                      <td className="muted">
                        {r.names.join(', ')}
                        <RowExtras row={r} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )
      })}
      {countertops.length > 0 && project.layout && (
        <section className="section">
          <h2>Tezgah ({colorOf(project.layout.countertop.color).name})</h2>
          <p className="muted">
            Plakadan kesilmez; bu ölçülerle sipariş edilir. Kalınlık {formatMm(project.layout.countertop.thickness)} mm, önden taşma dahil. Ölçüler yerleşimden gelir.
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Boy × derinlik</th>
                  <th>Nerede</th>
                </tr>
              </thead>
              <tbody>
                {countertops.map((c, i) => (
                  <tr key={i}>
                    <td>
                      <Dim a={c.length} b={c.depth} />
                    </td>
                    <td className="muted">
                      Duvar {c.wallIndex + 1}, {formatMm(c.u0)}–{formatMm(c.u1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  )
}
