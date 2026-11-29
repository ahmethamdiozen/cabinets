import { createModule } from '../modules/presets'
import { DEFAULT_SETTINGS } from '../settings'
import type { CabinetModule, ModuleKind, Placement, Project, Wall } from '../types'
import { defaultLayout } from './room'

let seq = 0
export function mod(kind: ModuleKind, over: Partial<CabinetModule> = {}): CabinetModule {
  return { ...createModule(kind), id: `m${++seq}`, ...over }
}

export function pl(m: CabinetModule, x: number, y: number, rotation = 0, over: Partial<Placement> = {}): Placement {
  return { id: `p${++seq}`, moduleId: m.id, instance: 0, x, y, rotation, elevation: m.kind === 'kitchenWall' ? 1450 : 0, ...over }
}

export function project(modules: CabinetModule[], placements: Placement[], walls?: Wall[]): Project {
  const layout = defaultLayout()
  return {
    schemaVersion: 1,
    id: 'p',
    name: 'Mutfak',
    customer: '',
    notes: '',
    createdAt: 1,
    updatedAt: 1,
    settings: DEFAULT_SETTINGS,
    modules,
    layout: { ...layout, walls: walls ?? layout.walls, placements },
  }
}
