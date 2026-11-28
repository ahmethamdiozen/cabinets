import { useLiveQuery } from 'dexie-react-hooks'
import type { CabinetModule, Project } from '../../domain/types'
import { getProject, updateProject } from '../../storage/repo'

/** undefined = yükleniyor, null = bulunamadı */
export function useProject(id: string | undefined) {
  const project = useLiveQuery(async () => (id ? ((await getProject(id)) ?? null) : null), [id])
  const update = (fn: (p: Project) => Project) => (id ? updateProject(id, fn) : Promise.resolve())
  const updateModule = (mid: string, patch: Partial<CabinetModule>) =>
    update((p) => ({ ...p, modules: p.modules.map((m) => (m.id === mid ? { ...m, ...patch } : m)) }))
  return { project, update, updateModule }
}
