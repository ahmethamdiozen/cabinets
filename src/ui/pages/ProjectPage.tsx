import { NavLink, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import { generateModuleParts } from '../../domain/generate'
import { frontSummary } from '../../domain/fronts'
import { createFromTemplate, MODULE_KIND_LABELS, MODULE_TEMPLATES } from '../../domain/modules/presets'
import type { Project } from '../../domain/types'
import { exportProject } from '../../storage/io'
import { Dim, TextInput } from '../components/NumberInput'
import { SettingsForm } from '../components/SettingsForm'
import { useProject } from '../hooks/useProject'
import { CutPlanPage } from './CutPlanPage'
import { LayoutPage } from './LayoutPage'
import { ModuleEditorPage } from './ModuleEditorPage'
import { PartsPage } from './PartsPage'

export function ProjectPage() {
  const { id } = useParams()
  const { project, update } = useProject(id)
  if (project === undefined) return null
  if (project === null) return <p className="empty">Proje bulunamadı. Silinmiş olabilir.</p>

  const base = `/p/${project.id}`
  const tab = ({ isActive }: { isActive: boolean }) => (isActive ? 'active' : '')
  return (
    <>
      <div className="no-print section">
        <div className="grid wide">
          <TextInput label="Proje adı" value={project.name} onChange={(name) => update((p) => ({ ...p, name }))} />
          <TextInput label="Müşteri" value={project.customer} onChange={(customer) => update((p) => ({ ...p, customer }))} />
        </div>
      </div>
      <nav className="tabs" aria-label="Proje bölümleri">
        <NavLink to={base} end className={tab}>
          Modüller
        </NavLink>
        <NavLink to={`${base}/yerlesim`} className={tab}>
          Yerleşim
        </NavLink>
        <NavLink to={`${base}/parcalar`} className={tab}>
          Parça listesi
        </NavLink>
        <NavLink to={`${base}/kesim`} className={tab}>
          Kesim planı
        </NavLink>
        <NavLink to={`${base}/ayarlar`} className={tab}>
          Proje ayarları
        </NavLink>
      </nav>
      <Routes>
        <Route index element={<ModulesTab project={project} />} />
        <Route path="m/:mid" element={<ModuleEditorPage />} />
        <Route path="yerlesim" element={<LayoutPage project={project} />} />
        <Route path="parcalar" element={<PartsPage project={project} />} />
        <Route path="kesim" element={<CutPlanPage project={project} />} />
        <Route
          path="ayarlar"
          element={
            <>
              <p className="note">Bu ayarlar yalnızca bu projeyi etkiler.</p>
              <SettingsForm
                value={project.settings}
                usedIds={[...project.modules.flatMap((m) => (m.extraParts ?? []).map((e) => e.materialId)), ...(project.layout?.fillers?.toParts ? [project.layout.fillers.materialId] : [])]}
                onChange={(fn) => update((p) => ({ ...p, settings: fn(p.settings) }))}
              />
            </>
          }
        />
      </Routes>
    </>
  )
}

function download(p: Project) {
  const blob = new Blob([exportProject(p)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${p.name.replace(/[\\/:*?"<>|]/g, '_') || 'proje'}.json`
  // iOS Safari: bağlantı sayfada olmalı ve adres hemen iptal edilmemeli, yoksa indirme başlamaz.
  document.body.appendChild(a)
  a.click()
  setTimeout(() => {
    URL.revokeObjectURL(a.href)
    a.remove()
  }, 1000)
}

function ModulesTab({ project }: { project: Project }) {
  const navigate = useNavigate()
  const { update } = useProject(project.id)

  const add = async (key: string) => {
    const m = createFromTemplate(key, project.modules)
    await update((p) => ({ ...p, modules: [...p.modules, m] }))
    navigate(`/p/${project.id}/m/${m.id}`)
  }

  return (
    <>
      <section className="section">
        {project.modules.length === 0 && <p className="empty">Bu projede henüz modül yok. Aşağıdan dolap tipini seçerek ekleyin.</p>}
        <ul className="list">
          {project.modules.map((m) => {
            const { errors } = generateModuleParts(m, project.settings)
            return (
              <li key={m.id} className="row">
                <div className="grow">
                  <a
                    className="title"
                    href={`#/p/${project.id}/m/${m.id}`}
                    onClick={(e) => {
                      e.preventDefault()
                      navigate(`/p/${project.id}/m/${m.id}`)
                    }}
                  >
                    {m.name}
                  </a>
                  <div className="muted">
                    {MODULE_KIND_LABELS[m.kind]}
                    {frontSummary(m) ? `, ${frontSummary(m)}` : ''}
                    {m.quantity > 1 ? `, ${m.quantity} adet` : ''}
                  </div>
                  {errors.length > 0 && <div style={{ color: 'var(--cut)', fontWeight: 600 }}>{errors[0]}</div>}
                </div>
                <Dim a={m.width} b={m.height} c={m.depth} />
                <div className="actions">
                  <button
                    type="button"
                    className="btn small"
                    onClick={() =>
                      update((p) => {
                        const i = p.modules.findIndex((x) => x.id === m.id)
                        const copy = { ...structuredClone(m), id: crypto.randomUUID(), name: `${m.name} (kopya)` }
                        return { ...p, modules: [...p.modules.slice(0, i + 1), copy, ...p.modules.slice(i + 1)] }
                      })
                    }
                  >
                    Kopyala
                  </button>
                  <button
                    type="button"
                    className="btn small danger"
                    onClick={() => {
                      if (confirm(`"${m.name}" silinsin mi?`))
                        void update((p) => ({
                          ...p,
                          modules: p.modules.filter((x) => x.id !== m.id),
                          ...(p.layout ? { layout: { ...p.layout, placements: p.layout.placements.filter((pl) => pl.moduleId !== m.id) } } : {}),
                        }))
                    }}
                  >
                    Sil
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      </section>

      <section className="section">
        <h2>Modül ekle</h2>
        <div className="actions">
          {MODULE_TEMPLATES.map((t) => (
            <button key={t.key} type="button" className="btn" onClick={() => void add(t.key)}>
              {t.label}
            </button>
          ))}
        </div>
      </section>

      <section className="section">
        <h2>Projeyi taşı</h2>
        <p className="muted">Projeyi başka bir cihazda açmak için dosyaya kaydedin, o cihazda “Dosyadan aç” ile yükleyin.</p>
        <button type="button" className="btn" onClick={() => download(project)}>
          Dosyaya kaydet
        </button>
      </section>
    </>
  )
}
