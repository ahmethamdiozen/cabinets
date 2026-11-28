import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Link } from 'react-router-dom'
import { db } from '../../storage/db'
import { parseProjectFile } from '../../storage/io'
import { createProject, deleteProject, listProjects } from '../../storage/repo'
import { TextInput } from '../components/NumberInput'

const dateFmt = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })

export function ProjectsPage() {
  const projects = useLiveQuery(listProjects, [])
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [customer, setCustomer] = useState('')
  const [importError, setImportError] = useState<string | null>(null)

  const create = async () => {
    const p = await createProject(name.trim() || 'Yeni proje', customer.trim())
    navigate(`/p/${p.id}`)
  }

  const importFile = async (file: File) => {
    const r = parseProjectFile(await file.text())
    if (!r.ok) {
      setImportError(r.error)
      return
    }
    setImportError(null)
    await db.projects.add(r.project)
    navigate(`/p/${r.project.id}`)
  }

  return (
    <>
      <section className="section">
        <h1>Yeni proje</h1>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault()
            void create()
          }}
        >
          <div className="grid wide grow">
            <TextInput label="Proje adı" value={name} onChange={setName} placeholder="Ahmet Bey mutfak" />
            <TextInput label="Müşteri" value={customer} onChange={setCustomer} />
          </div>
          <button type="submit" className="btn primary">
            Proje aç
          </button>
        </form>
      </section>

      <section className="section">
        <div className="actions" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
          <h2 style={{ margin: 0 }}>Projeler</h2>
          <label className="btn">
            Dosyadan aç
            <input
              type="file"
              accept=".json,application/json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void importFile(f)
                e.target.value = ''
              }}
            />
          </label>
        </div>
        {importError && <p className="alert">{importError}</p>}
        {projects && projects.length === 0 && <p className="empty">Henüz proje yok. Yukarıdan bir proje açarak başlayın.</p>}
        <ul className="list">
          {projects?.map((p) => (
            <li key={p.id} className="row">
              <div className="grow">
                <Link className="title" to={`/p/${p.id}`}>
                  {p.name}
                </Link>
                <div className="muted">
                  {[p.customer, `${p.modules.length} modül`, dateFmt.format(p.updatedAt)].filter(Boolean).join(', ')}
                </div>
              </div>
              <button
                type="button"
                className="btn small danger"
                onClick={() => {
                  if (confirm(`"${p.name}" silinsin mi? Bu geri alınamaz.`)) void deleteProject(p.id)
                }}
              >
                Sil
              </button>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
