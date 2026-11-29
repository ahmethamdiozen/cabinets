import { Link, useParams } from 'react-router-dom'
import { generateModuleParts } from '../../domain/generate'
import { projectHardware } from '../../domain/hardware'
import { COLOR_OPTIONS } from '../../domain/layout/colors'
import { NOTCH_PRESETS } from '../../domain/modules/notches'
import { MODULE_KIND_LABELS } from '../../domain/modules/presets'
import type { DoorConfig, DoorKind, EdgeOverlay, ExtraPart, JoinType, Notch } from '../../domain/types'
import { CabinetViews } from '../components/CabinetViews'
import { FrontsEditor } from '../components/FrontsEditor'
import { HardwareTable } from '../components/HardwareTable'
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
const COLOR_CHOICES = [{ value: '', label: 'Proje rengi' }, ...COLOR_OPTIONS]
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
  const notches = m.notches ?? []
  const extras = m.extraParts ?? []
  const setNotch = (nid: string, patch: Partial<Notch>) => set({ notches: notches.map((n) => (n.id === nid ? { ...n, ...patch } : n)) })
  const setExtra = (eid: string, patch: Partial<ExtraPart>) => set({ extraParts: extras.map((e) => (e.id === eid ? { ...e, ...patch } : e)) })
  const matOptions = project.settings.materials.map((x) => ({ value: x.id, label: x.name }))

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
              {!m.fronts?.length && <NumberInput label="Raf (her bölmede)" suffix="" value={m.shelves} onChange={(shelves) => set({ shelves })} />}
              <NumberInput label="Orta dikme" suffix="" value={m.dividers} onChange={(dividers) => set({ dividers })} />
            </div>
            {!!m.fronts?.length && <p className="muted">Raflar ön düzende, her kapaklı katta ayrı girilir.</p>}
          </fieldset>

          <FrontsEditor m={m} settings={project.settings} set={set} />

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

          <fieldset>
            <legend>Yerleşimde görünen renk</legend>
            <div className="grid wide">
              <Select label="Gövde rengi" value={m.colors?.carcass ?? ''} options={COLOR_CHOICES} onChange={(v) => set({ colors: { ...m.colors, carcass: v || undefined } })} />
              <Select label="Kapak rengi" value={m.colors?.door ?? ''} options={COLOR_CHOICES} onChange={(v) => set({ colors: { ...m.colors, door: v || undefined } })} />
            </div>
          </fieldset>

          <fieldset>
            <legend>Kertikler (kolon, kiriş, boru)</legend>
            <p className="muted" style={{ marginTop: 0 }}>
              Arkadan giren boşluk. Ölçüler dolaba önden bakınca; yükseklik gövde altından, ayak hariç.
            </p>
            <div className="actions" style={{ marginBottom: 10 }}>
              {NOTCH_PRESETS.map((p) => (
                <button key={p.key} type="button" className="btn small" onClick={() => set({ notches: [...notches, p.make(m, project.settings)] })}>
                  {p.label}
                </button>
              ))}
            </div>
            <ul className="list">
              {notches.map((n, i) => (
                <li key={n.id} className="row">
                  <strong>Kertik {i + 1}</strong>
                  <div className="grid grow">
                    <NumberInput label="Soldan" value={n.x} onChange={(x) => setNotch(n.id, { x })} />
                    <NumberInput label="En" value={n.width} onChange={(width) => setNotch(n.id, { width })} />
                    <NumberInput label="Gövde altından" value={n.y} onChange={(y) => setNotch(n.id, { y })} />
                    <NumberInput label="Yükseklik" value={n.height} onChange={(height) => setNotch(n.id, { height })} />
                    <NumberInput label="Derinlik" value={n.depth} onChange={(depth) => setNotch(n.id, { depth })} />
                  </div>
                  <button type="button" className="btn small danger" onClick={() => set({ notches: notches.filter((x) => x.id !== n.id) })}>
                    Sil
                  </button>
                </li>
              ))}
            </ul>
          </fieldset>

          <fieldset>
            <legend>Ek parçalar</legend>
            <p className="muted" style={{ marginTop: 0 }}>
              Programın çıkarmadığı parçaları elle ekleyin; adet, modül adediyle çarpılır.
            </p>
            <ul className="list">
              {extras.map((e) => (
                <li key={e.id} className="row">
                  <div className="grid wide grow">
                    <TextInput label="Ad" value={e.name} onChange={(name) => setExtra(e.id, { name })} />
                    <Select label="Malzeme" value={e.materialId} options={matOptions} onChange={(materialId) => setExtra(e.id, { materialId })} />
                  </div>
                  <div className="grid-3">
                    <NumberInput label="Boy" value={e.length} onChange={(length) => setExtra(e.id, { length })} />
                    <NumberInput label="En" value={e.width} onChange={(width) => setExtra(e.id, { width })} />
                    <NumberInput label="Adet" suffix="" min={1} value={e.qty} onChange={(qty) => setExtra(e.id, { qty })} />
                  </div>
                  <div className="grid wide grow">
                    <TextInput label="Not" value={e.note} onChange={(note) => setExtra(e.id, { note })} placeholder="ör. kolon tarafı" />
                  </div>
                  <button type="button" className="btn small danger" onClick={() => set({ extraParts: extras.filter((x) => x.id !== e.id) })}>
                    Sil
                  </button>
                </li>
              ))}
            </ul>
            <div className="actions" style={{ marginTop: 10 }}>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  set({
                    extraParts: [...extras, { id: crypto.randomUUID(), name: '', length: 0, width: 0, qty: 1, materialId: project.settings.carcassMaterialId, note: '' }],
                  })
                }
              >
                Ek parça ekle
              </button>
            </div>
          </fieldset>
        </div>

        <div className="sticky">
          <div className="sheet">
            {errors.length === 0 && <CabinetViews module={m} settings={project.settings} />}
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
                      <td>
                        {p.name}
                        {p.notches?.map((n, k) => (
                          <div key={k} className="subline">
                            {n.text}
                          </div>
                        ))}
                        {p.note && <div className="subline">Not: {p.note}</div>}
                      </td>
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
          {errors.length === 0 && (
            <>
              <h2 style={{ marginTop: 16 }}>Hırdavat{m.quantity > 1 ? ` (${m.quantity} adet için)` : ''}</h2>
              <HardwareTable rows={projectHardware([m], project.settings)} showModules={false} />
            </>
          )}
          <p className="no-print">
            <Link to={`/p/${project.id}/parcalar?dolap=${m.id}`}>Bu dolabın parça listesi ve kesim planı</Link>
          </p>
        </div>
      </div>
    </>
  )
}
