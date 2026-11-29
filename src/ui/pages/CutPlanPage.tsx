import { useMemo } from 'react'
import { buildCutJobs } from '../../domain/aggregate'
import type { Project } from '../../domain/types'
import { CutPlanView } from '../components/CutPlanView'
import { ModuleFilterSelect } from '../components/ModuleFilterSelect'
import { useModuleFilter } from '../hooks/useModuleFilter'
import { ModuleErrors } from './PartsPage'

export function CutPlanPage({ project }: { project: Project }) {
  const { module, choose, rows, errors } = useModuleFilter(project)
  const jobs = useMemo(() => buildCutJobs(rows, project.settings), [rows, project.settings])
  return (
    <>
      <div className="actions no-print" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
        <h1 style={{ margin: 0 }}>Kesim planı</h1>
        <button type="button" className="btn" onClick={() => window.print()}>
          Yazdır
        </button>
      </div>
      <ModuleFilterSelect project={project} module={module} choose={choose} />
      {module && (
        <p className="muted">
          Yalnız <strong>{module.name}</strong>
          {module.quantity > 1 ? ` (${module.quantity} adet)` : ''} için kesim planı. Bütün projeyi birlikte kesmek daha az fire verir.
        </p>
      )}
      <ModuleErrors errors={errors} />
      {jobs.length === 0 && <p className="empty">Kesilecek parça yok. Önce modül ekleyin.</p>}
      <CutPlanView jobs={jobs} legend={rows} />
    </>
  )
}
