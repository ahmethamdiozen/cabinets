import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { cutListJob, isValidRow, newCutListRow } from '../../domain/cutList'
import type { CutList, CutListRow, Material, Settings } from '../../domain/types'
import { getCutList, getDefaultSettings, updateCutList } from '../../storage/repo'
import { CutPlanView } from '../components/CutPlanView'
import { NumberInput, Select, TextInput } from '../components/NumberInput'

export function CutListEditorPage() {
  const { id } = useParams()
  const list = useLiveQuery(async () => (id ? ((await getCutList(id)) ?? null) : null), [id])
  const [defaults, setDefaults] = useState<Settings | null>(null)
  const [focusRow, setFocusRow] = useState<string | null>(null)
  useEffect(() => {
    getDefaultSettings().then(setDefaults)
  }, [])

  const { job, legend } = useMemo(() => (list ? cutListJob(list) : { job: null, legend: [] }), [list])
  const jobs = useMemo(() => (job ? [job] : []), [job])

  useEffect(() => {
    if (!focusRow) return
    const el = document.getElementById(`row-${focusRow}`)?.querySelector('input[inputmode="decimal"]') as HTMLInputElement | null
    if (el) {
      el.focus()
      setFocusRow(null)
    }
  }, [focusRow, list])

  if (list === undefined) return null
  if (list === null) return <p className="empty">Liste bulunamadı. Silinmiş olabilir.</p>

  const update = (fn: (l: CutList) => CutList) => void updateCutList(list.id, fn)
  const setMat = (patch: Partial<Material>) => update((l) => ({ ...l, material: { ...l.material, ...patch } }))
  const setRow = (rid: string, patch: Partial<CutListRow>) =>
    update((l) => ({ ...l, rows: l.rows.map((r) => (r.id === rid ? { ...r, ...patch } : r)) }))
  const addRow = () => {
    const r = newCutListRow()
    update((l) => ({ ...l, rows: [...l.rows, r] }))
    setFocusRow(r.id)
  }

  return (
    <>
      <p className="no-print">
        <Link to="/kesim-listesi">Listelere dön</Link>
      </p>
      <div className="no-print section">
        <div className="grid wide">
          <TextInput label="Liste adı" value={list.name} onChange={(name) => update((l) => ({ ...l, name }))} />
        </div>
      </div>

      <section className="section no-print">
        <h2>Malzeme ve plaka</h2>
        {defaults && (
          <div className="grid wide" style={{ marginBottom: 12 }}>
            <Select
              label="Kayıtlı malzemeden al"
              value=""
              options={[{ value: '', label: 'Seçin…' }, ...defaults.materials.map((m) => ({ value: m.id, label: m.name }))]}
              onChange={(mid) => {
                const m = defaults.materials.find((x) => x.id === mid)
                if (m) update((l) => ({ ...l, material: { ...m } }))
              }}
            />
          </div>
        )}
        <div className="grid">
          <NumberInput label="Kalınlık" value={list.material.thickness} min={1} onChange={(thickness) => setMat({ thickness })} />
          <NumberInput label="Plaka boyu" value={list.material.sheetLength} min={1} onChange={(sheetLength) => setMat({ sheetLength })} />
          <NumberInput label="Plaka eni" value={list.material.sheetWidth} min={1} onChange={(sheetWidth) => setMat({ sheetWidth })} />
          <NumberInput label="Testere kalınlığı" value={list.kerf} onChange={(kerf) => update((l) => ({ ...l, kerf }))} />
          <NumberInput label="Kenar tıraşı" value={list.trim} onChange={(trim) => update((l) => ({ ...l, trim }))} />
        </div>
        <div className="grid wide" style={{ marginTop: 12 }}>
          <TextInput label="Malzeme adı" value={list.material.name} onChange={(name) => setMat({ name })} />
          <label className="check">
            <input type="checkbox" checked={list.material.grained} onChange={(e) => setMat({ grained: e.target.checked })} />
            Damarlı (kilitli parçalar döndürülmez)
          </label>
        </div>
      </section>

      <section className="section">
        <h2>Parçalar</h2>
        <ul className="list">
          {list.rows.map((r, i) => (
            <li key={r.id} id={`row-${r.id}`} className="row">
              <div className="row-head">
                <strong className="dim" aria-label={`Parça ${i + 1}`}>
                  {i + 1}
                </strong>
                <div className="grow">
                  <TextInput label="Ad" value={r.name} onChange={(name) => setRow(r.id, { name })} />
                </div>
              </div>
              <div className="grid-3">
                <NumberInput label="Boy" value={r.length} onChange={(length) => setRow(r.id, { length })} />
                <NumberInput label="En" value={r.width} onChange={(width) => setRow(r.id, { width })} />
                <NumberInput label="Adet" suffix="" min={1} value={r.qty} onChange={(qty) => setRow(r.id, { qty })} />
              </div>
              <label className="check">
                <input type="checkbox" checked={r.grainLocked} onChange={(e) => setRow(r.id, { grainLocked: e.target.checked })} />
                Damar boy yönünde
              </label>
              {!isValidRow(r) && <span style={{ color: 'var(--cut)', fontWeight: 600 }}>eksik ölçü</span>}
              <button
                type="button"
                className="btn small danger no-print"
                onClick={() => update((l) => ({ ...l, rows: l.rows.filter((x) => x.id !== r.id) }))}
              >
                Sil
              </button>
            </li>
          ))}
        </ul>
        <div className="actions no-print" style={{ marginTop: 10 }}>
          <button type="button" className="btn" onClick={addRow}>
            Parça ekle
          </button>
          <button type="button" className="btn" onClick={() => window.print()} disabled={!job}>
            Yazdır
          </button>
        </div>
      </section>

      <section className="section">
        <h2>Kesim planı</h2>
        {job ? <CutPlanView jobs={jobs} legend={legend} /> : <p className="empty">Kesilecek parça yok. Ölçüleri girin.</p>}
      </section>
    </>
  )
}
