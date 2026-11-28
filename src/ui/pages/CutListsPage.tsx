import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { isValidRow } from '../../domain/cutList'
import { createCutList, deleteCutList, listCutLists } from '../../storage/repo'
import { TextInput } from '../components/NumberInput'

const dateFmt = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })

export function CutListsPage() {
  const lists = useLiveQuery(listCutLists, [])
  const navigate = useNavigate()
  const [name, setName] = useState('')

  return (
    <>
      <section className="section">
        <h1>Kesim listesi</h1>
        <p className="muted">Dolap modeli kurmadan, kendi ölçülerinizi yazıp plakadan nasıl kesileceğini görün.</p>
        <form
          className="row"
          onSubmit={async (e) => {
            e.preventDefault()
            const l = await createCutList(name.trim() || 'Yeni liste')
            navigate(`/kesim-listesi/${l.id}`)
          }}
        >
          <div className="grid wide grow">
            <TextInput label="Liste adı" value={name} onChange={setName} placeholder="Banyo rafları" />
          </div>
          <button type="submit" className="btn primary">
            Yeni liste
          </button>
        </form>
      </section>
      <section className="section">
        <h2>Kayıtlı listeler</h2>
        {lists && lists.length === 0 && <p className="empty">Henüz liste yok. Yukarıdan yeni bir liste açın.</p>}
        <ul className="list">
          {lists?.map((l) => (
            <li key={l.id} className="row">
              <div className="grow">
                <Link className="title" to={`/kesim-listesi/${l.id}`}>
                  {l.name}
                </Link>
                <div className="muted">
                  {l.material.name}, {l.rows.filter(isValidRow).reduce((a, r) => a + r.qty, 0)} parça, {dateFmt.format(l.updatedAt)}
                </div>
              </div>
              <button
                type="button"
                className="btn small danger"
                onClick={() => {
                  if (confirm(`"${l.name}" silinsin mi? Bu geri alınamaz.`)) void deleteCutList(l.id)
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
