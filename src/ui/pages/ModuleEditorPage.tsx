import { Link, useParams } from 'react-router-dom'
import { generateModuleParts } from '../../domain/generate'
import { MODULE_KIND_LABELS } from '../../domain/modules/presets'
import type { DoorConfig, DoorKind, EdgeOverlay, JoinType } from '../../domain/types'
import { CabinetPreview } from '../components/CabinetPreview'
import { Dim, NumberInput, Select, TextInput } from '../components/NumberInput'
import { useProject } from '../hooks/useProject'

const DOOR_KINDS: { value: DoorKind; label: string }[] = [
  { value: 'none', label: 'Kapaksız' },
  { value: 'fullOverlay', label: 'Tam bini' },
  { value: 'halfOverlay', label: 'Yarım bini' },
  { value: 'inset', label: 'Gömme' },
  { value: 'sliding', label: 'Sürgülü' },
]
const EDGE_OPTIONS: { value: EdgeOverlay | 'default'; label: string }[] = [
  { value: 'default', label: 'Kapak tipine göre' },
  { value: 'full', label: 'Tam bini' },
  { value: 'half', label: 'Yarım bini' },
  { value: 'inset', label: 'Gömme' },
]
const COUNT_OPTIONS = [
  { value: 'auto', label: 'Otomatik' },
  ...[1, 2, 3, 4].map((n) => ({ value: String(n), label: `${n} kapak` })),
]

export function ModuleEditorPage() {
  const { id, mid } = useParams()
  const { project, updateModule } = useProject(id)
  if (!project) return null
  const m = project.modules.find((x) => x.id === mid)
  if (!m) return <p className="empty">Modül bulunamadı.</p>

  const set = (patch: Partial<typeof m>) => void updateModule(m.id, patch)
  const setDoor = (patch: Partial<DoorConfig>) => set({ door: { ...m.door, ...patch } })
  const { parts, errors } = generateModuleParts(m, project.settings)
  const matName = (mid: string) => project.settings.materials.find((x) => x.id === mid)?.name ?? mid
  const hinged = m.door.kind !== 'none' && m.door.kind !== 'sliding'

  return (
    <>
      <p className="no-print">
        <Link to={`/p/${project.id}`}>Modüllere dön</Link>
      </p>
      <div className="split">
        <div>
          <h1>{m.name}</h1>
          <p className="muted">{MODULE_KIND_LABELS[m.kind]}</p>

          <fieldset>
            <div className="grid wide">
              <TextInput label="Modül adı" value={m.name} onChange={(name) => set({ name })} />
            </div>
          </fieldset>

          <fieldset>
            <legend>Dış ölçüler</legend>
            <div className="grid">
              <NumberInput label="En" value={m.width} onChange={(width) => set({ width })} />
              <NumberInput label="Boy (ayak dahil)" value={m.height} onChange={(height) => set({ height })} />
              <NumberInput label="Derinlik" value={m.depth} onChange={(depth) => set({ depth })} />
              <NumberInput label="Ayak / baza" value={m.plinthHeight} onChange={(plinthHeight) => set({ plinthHeight })} />
              <NumberInput label="Adet" suffix="" min={1} value={m.quantity} onChange={(quantity) => set({ quantity })} />
            </div>
          </fieldset>

          <fieldset>
            <legend>Gövde birleşimi</legend>
            <div className="radio-row">
              {(
                [
                  ['sidesFull', 'Yanlar boydan'],
                  ['topBottomFull', 'Taban-tavan boydan'],
                ] as [JoinType, string][]
              ).map(([v, label]) => (
                <label key={v}>
                  <input type="radio" name="join" checked={m.join === v} onChange={() => set({ join: v })} />
                  {label}
                </label>
              ))}
            </div>
            <div className="actions">
              <label className="check">
                <input type="checkbox" checked={m.hasTop} onChange={(e) => set({ hasTop: e.target.checked })} />
                Tavan var
              </label>
              <label className="check">
                <input type="checkbox" checked={m.topRails} onChange={(e) => set({ topRails: e.target.checked })} />
                Üstte 2 kuşak
              </label>
              <label className="check">
                <input type="checkbox" checked={m.hasBottom} onChange={(e) => set({ hasBottom: e.target.checked })} />
                Taban var
              </label>
            </div>
          </fieldset>

          <fieldset>
            <legend>İç düzen</legend>
            <div className="grid">
              <NumberInput label="Raf (her bölmede)" suffix="" value={m.shelves} onChange={(shelves) => set({ shelves })} />
              <NumberInput label="Orta dikme" suffix="" value={m.dividers} onChange={(dividers) => set({ dividers })} />
            </div>
          </fieldset>

          <fieldset>
            <legend>Kapak</legend>
            <div className="grid wide">
              <Select label="Kapak tipi" value={m.door.kind} options={DOOR_KINDS} onChange={(kind) => setDoor({ kind })} />
              {m.door.kind !== 'none' && (
                <Select
                  label="Kapak sayısı"
                  value={m.door.count === undefined ? 'auto' : String(m.door.count)}
                  options={COUNT_OPTIONS}
                  onChange={(v) => setDoor({ count: v === 'auto' ? undefined : Number(v) })}
                />
              )}
              {hinged && (
                <>
                  <Select label="Sol kenar" value={m.door.left ?? 'default'} options={EDGE_OPTIONS} onChange={(v) => setDoor({ left: v === 'default' ? undefined : v })} />
                  <Select label="Sağ kenar" value={m.door.right ?? 'default'} options={EDGE_OPTIONS} onChange={(v) => setDoor({ right: v === 'default' ? undefined : v })} />
                </>
              )}
            </div>
          </fieldset>
        </div>

        <div className="sticky">
          <div className="sheet">
            <CabinetPreview module={m} settings={project.settings} />
          </div>
          {errors.length > 0 ? (
            <div className="alert" role="alert">
              Bu modülün ölçülerinde sorun var:
              <ul>
                {errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Parça</th>
                    <th>Boy × en</th>
                    <th>Adet</th>
                    <th>Malzeme</th>
                  </tr>
                </thead>
                <tbody>
                  {parts.map((p, i) => (
                    <tr key={i}>
                      <td>{p.name}</td>
                      <td>
                        <Dim a={p.length} b={p.width} />
                      </td>
                      <td className="num">{p.qty}</td>
                      <td className="muted">{matName(p.materialId)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </>
  )
}
