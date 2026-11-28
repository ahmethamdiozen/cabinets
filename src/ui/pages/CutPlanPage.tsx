import { useMemo } from 'react'
import { buildCutJobs } from '../../domain/aggregate'
import type { Project } from '../../domain/types'
import { CutPlanView } from '../components/CutPlanView'
import { ModuleErrors, useProjectRows } from './PartsPage'

export function CutPlanPage({ project }: { project: Project }) {
  const { rows, errors } = useProjectRows(project)
  const jobs = useMemo(() => buildCutJobs(rows, project.settings), [rows, project.settings])
  return (
    <>
      <div className="actions no-print" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
        <h1 style={{ margin: 0 }}>Kesim planı</h1>
        <button type="button" className="btn" onClick={() => window.print()}>
          Yazdır
        </button>
      </div>
      <ModuleErrors errors={errors} />
      {jobs.length === 0 && <p className="empty">Kesilecek parça yok. Önce modül ekleyin.</p>}
      <CutPlanView jobs={jobs} legend={rows} />
    </>
  )
}
