import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { aggregateParts } from '../../domain/aggregate'
import { generateModuleParts, generateProjectParts } from '../../domain/generate'
import type { Project } from '../../domain/types'

/** Parça listesi / kesim planı: bütün proje ya da adresteki ?dolap= ile seçilen tek modül. */
export function useModuleFilter(project: Project) {
  const [params, setParams] = useSearchParams()
  const id = params.get('dolap')
  const module = project.modules.find((m) => m.id === id) ?? null
  const choose = (next: string) => setParams(next ? { dolap: next } : {}, { replace: true })
  const { rows, errors } = useMemo(() => {
    if (module) {
      const r = generateModuleParts(module, project.settings)
      return { rows: aggregateParts(r.parts), errors: r.errors.map((message) => ({ moduleId: module.id, moduleName: module.name, message })) }
    }
    const { parts, errors } = generateProjectParts(project)
    return { rows: aggregateParts(parts), errors }
  }, [project, module])
  return { module, choose, rows, errors, query: module ? `?dolap=${module.id}` : '' }
}
