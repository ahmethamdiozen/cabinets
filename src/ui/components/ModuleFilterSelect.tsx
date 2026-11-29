import type { CabinetModule, Project } from '../../domain/types'
import { Select } from './NumberInput'

/** "Gösterilen: Tüm proje / tek dolap" seçimi. */
export function ModuleFilterSelect({ project, module, choose }: { project: Project; module: CabinetModule | null; choose(id: string): void }) {
  if (project.modules.length === 0) return null
  const options = [{ value: '', label: 'Tüm proje' }, ...project.modules.map((m) => ({ value: m.id, label: m.quantity > 1 ? `${m.name} (${m.quantity} adet)` : m.name }))]
  return (
    <div className="grid wide no-print" style={{ marginBottom: 12 }}>
      <Select label="Gösterilen" value={module?.id ?? ''} options={options} onChange={choose} />
    </div>
  )
}
