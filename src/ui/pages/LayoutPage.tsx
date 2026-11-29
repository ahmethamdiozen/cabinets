import { lazy, Suspense, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { COLOR_OPTIONS } from '../../domain/layout/colors'
import { findConflicts } from '../../domain/layout/conflicts'
import { wallElevation } from '../../domain/layout/elevation'
import { buildScene } from '../../domain/layout/scene'
import { attachedWall, centerOf, defaultElevation, firstFreeSpot, instancesOf, originFromCenter, placedCabinets, placedLabel, placeOnWall, reanchor, type Placed } from '../../domain/layout/placement'
import { defaultLayout, wallSegments } from '../../domain/layout/room'
import { FILLER_MAX, wallRuns } from '../../domain/layout/runs'
import { clean, normAngle } from '../../domain/layout/vec'
import { formatMm } from '../../domain/number'
import { MODULE_KIND_LABELS } from '../../domain/modules/presets'
import type { CabinetModule, ColorChoice, Layout, Placement, Project, Wall } from '../../domain/types'
import { PlanView, type LayoutChange } from '../components/layout/PlanView'
import { RoomEditor } from '../components/layout/RoomEditor'
import { WallElevation } from '../components/layout/WallElevation'
import { Dim, NumberInput, Select } from '../components/NumberInput'
import { useProject } from '../hooks/useProject'

type WithLayout = Project & { layout: Layout }

type LayoutView = 'plan' | 'walls' | '3d'
const LAYOUT_VIEW_LABELS: Record<LayoutView, string> = { plan: 'Üstten plan', walls: 'Duvarlar (önden)', '3d': '3B görünüm' }
const LAYOUT_VIEWS = Object.keys(LAYOUT_VIEW_LABELS) as LayoutView[]
const VIEW_KEY = 'dolap-hesap:layoutView'
// three.js yalnızca 3B sekmesi açılınca yüklenir; ana paket büyümez.
const Scene3D = lazy(() => import('../components/layout/Scene3D'))
function loadView(): LayoutView {
  try {
    const v = localStorage.getItem(VIEW_KEY)
    return v && (LAYOUT_VIEWS as string[]).includes(v) ? (v as LayoutView) : 'plan'
  } catch {
    return 'plan'
  }
}

function addPlacement(p: WithLayout, m: CabinetModule, instance: number, id: string = crypto.randomUUID()): WithLayout {
  const elevation = defaultElevation(m, p.layout)
  const spot = firstFreeSpot(p, m, elevation)
  const pl: Placement = { id, moduleId: m.id, instance, x: spot.x, y: spot.y, rotation: spot.rotation, elevation }
  return { ...p, layout: { ...p.layout, placements: [...p.layout.placements, pl] } }
}

export function LayoutPage({ project }: { project: Project }) {
  const { update } = useProject(project.id)
  if (!project.layout)
    return (
      <section className="section">
        <div className="empty">
          <p style={{ marginTop: 0 }}>Dolapları odaya yerleştirmek için önce odayı tanımlayın. 3000 × 2500 mm'lik bir odayla başlar, ölçüleri sonra değiştirirsiniz.</p>
          <button type="button" className="btn primary" onClick={() => void update((p) => ({ ...p, layout: p.layout ?? defaultLayout() }))}>
            Odayı tanımla
          </button>
        </div>
      </section>
    )
  return <LayoutEditor project={project as WithLayout} update={update} />
}

function LayoutEditor({ project, update }: { project: WithLayout; update: ReturnType<typeof useProject>['update'] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [view, setView] = useState<LayoutView>(loadView)
  const chooseView = (v: LayoutView) => {
    setView(v)
    try {
      localStorage.setItem(VIEW_KEY, v)
    } catch {
      /* depolama yoksa sorun değil */
    }
  }
  const [editWalls, setEditWalls] = useState(false)
  // Sürükleme sırasında veritabanına yazmadan gösterilen hâl; kayıt gelince kendiliğinden düşer.
  const [preview, setPreview] = useState<{ base: Layout; layout: Layout } | null>(null)
  const layout = preview && preview.base === project.layout ? preview.layout : project.layout
  const shown: WithLayout = useMemo(() => ({ ...project, layout }), [project, layout])

  const placed = useMemo(() => placedCabinets(shown), [shown])
  const conflicts = useMemo(() => findConflicts(layout, placed), [layout, placed])
  const conflictIds = useMemo(() => new Set(conflicts.flatMap((c) => c.placementIds)), [conflicts])
  const runs = useMemo(() => wallRuns(layout, placed), [layout, placed])
  const unplaced = instancesOf(shown).filter((i) => !i.placement)
  const selected = placed.find((p) => p.placement.id === selectedId) ?? null

  const commit = (fn: (l: Layout) => Layout) => update((p) => ({ ...p, layout: fn(p.layout ?? defaultLayout()) }))
  const onChange: LayoutChange = (fn, final) => {
    setPreview({ base: project.layout, layout: fn(project.layout) })
    if (final) void commit(fn)
  }
  const setLayout = (patch: Partial<Layout>) => void commit((l) => ({ ...l, ...patch }))
  const setWalls = (walls: Wall[]) => void update((p) => (p.layout ? { ...p, layout: { ...p.layout, walls, placements: reanchor(p, walls) } } : p))
  const setPlacement = (id: string, patch: Partial<Placement>) => void commit((l) => ({ ...l, placements: l.placements.map((x) => (x.id === id ? { ...x, ...patch } : x)) }))

  const placeOne = (m: CabinetModule, instance: number) => {
    const id = crypto.randomUUID()
    void update((p) => (p.layout ? addPlacement(p as WithLayout, m, instance, id) : p))
    setSelectedId(id)
  }
  const placeAll = () =>
    void update((p) => {
      if (!p.layout) return p
      let cur = p as WithLayout
      for (const i of instancesOf(cur).filter((x) => !x.placement)) cur = addPlacement(cur, i.module, i.instance)
      return cur
    })

  const tabs = (
    <div className="view-tabs no-print" role="tablist" aria-label="Yerleşim görünümü" style={{ gridTemplateColumns: `repeat(${LAYOUT_VIEWS.length}, minmax(0, 1fr))` }}>
      {LAYOUT_VIEWS.map((v) => (
        <button key={v} type="button" role="tab" aria-selected={v === view} onClick={() => chooseView(v)}>
          {LAYOUT_VIEW_LABELS[v]}
        </button>
      ))}
    </div>
  )

  if (view === '3d')
    return (
      <>
        {tabs}
        <ScenePane project={shown} placed={placed} runs={runs} />
      </>
    )

  if (view === 'walls')
    return (
      <>
        {tabs}
        <WallsView project={shown} placed={placed} runs={runs} />
      </>
    )

  return (
    <>
      {tabs}
      <div className="actions no-print" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
        <h1 style={{ margin: 0 }}>Yerleşim</h1>
        <button type="button" className={editWalls ? 'btn primary' : 'btn'} aria-pressed={editWalls} onClick={() => setEditWalls((x) => !x)}>
          {editWalls ? 'Köşe düzenlemeyi bitir' : 'Köşeleri sürükle'}
        </button>
      </div>
      <p className="muted no-print" style={{ marginTop: 0 }}>
        {editWalls
          ? 'Sarı köşeleri sürükleyerek duvarları düzeltin. Ölçüler aşağıdaki oda listesinde de güncellenir.'
          : 'Dolabı sürükleyin: duvara yaklaşınca sırtını yaslar, köşeye ve komşu dolaba yapışır. Boş yerde sürükleyerek planı kaydırın, iki parmakla yakınlaştırın.'}
      </p>

      <PlanView
        project={shown}
        placed={placed}
        conflictIds={conflictIds}
        countertops={runs.countertops}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onChange={onChange}
        editWalls={editWalls}
      />

      {selected && (
        <SelectedPanel
          key={selected.placement.id}
          p={selected}
          layout={layout}
          projectId={project.id}
          setPlacement={(patch) => setPlacement(selected.placement.id, patch)}
          setColors={(colors) =>
            void update((p) => ({ ...p, modules: p.modules.map((m) => (m.id === selected.module.id ? { ...m, colors: { ...m.colors, ...colors } } : m)) }))
          }
          remove={() => {
            setSelectedId(null)
            void commit((l) => ({ ...l, placements: l.placements.filter((x) => x.id !== selected.placement.id) }))
          }}
        />
      )}

      {conflicts.length > 0 && (
        <div className="alert" role="alert" style={{ marginTop: 12 }}>
          Dikkat:
          <ul>
            {conflicts.map((c, i) => (
              <li key={i}>
                <button type="button" className="linklike" onClick={() => setSelectedId(c.placementIds[0])}>
                  {c.message}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {unplaced.length > 0 && (
        <section className="section" style={{ marginTop: 16 }}>
          <div className="actions" style={{ justifyContent: 'space-between' }}>
            <h2 style={{ margin: 0 }}>Yerleştirilmemiş dolaplar</h2>
            {unplaced.length > 1 && (
              <button type="button" className="btn small" onClick={placeAll}>
                Hepsini yerleştir
              </button>
            )}
          </div>
          <div className="actions" style={{ marginTop: 8 }}>
            {unplaced.map((i) => (
              <button key={`${i.module.id}#${i.instance}`} type="button" className="btn" onClick={() => placeOne(i.module, i.instance)}>
                {i.module.quantity > 1 ? `${i.module.name} #${i.instance + 1}` : i.module.name}
                <span className="muted">{formatMm(i.module.width)}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      {project.modules.length === 0 && <p className="empty">Projede modül yok. Önce Modüller sekmesinden dolap ekleyin.</p>}

      <Summary runs={runs} />

      <details className="section panel-details" open={layout.placements.length === 0}>
        <summary>Oda ölçüleri, pencere ve kapılar</summary>
        <RoomEditor layout={layout} setWalls={setWalls} setLayout={setLayout} />
      </details>

      <details className="section panel-details">
        <summary>Renk ve tezgah</summary>
        <div className="grid wide">
          <Select label="Gövde rengi (proje)" value={layout.colors.carcass} options={COLOR_OPTIONS} onChange={(carcass) => setLayout({ colors: { ...layout.colors, carcass } })} />
          <Select label="Kapak rengi (proje)" value={layout.colors.door} options={COLOR_OPTIONS} onChange={(door) => setLayout({ colors: { ...layout.colors, door } })} />
          <Select label="Tezgah rengi" value={layout.countertop.color} options={COLOR_OPTIONS} onChange={(color) => setLayout({ countertop: { ...layout.countertop, color } })} />
        </div>
        <div className="grid" style={{ marginTop: 12 }}>
          <NumberInput label="Tezgah kalınlığı" value={layout.countertop.thickness} onChange={(thickness) => setLayout({ countertop: { ...layout.countertop, thickness } })} />
          <NumberInput label="Tezgah önden taşma" value={layout.countertop.overhang} onChange={(overhang) => setLayout({ countertop: { ...layout.countertop, overhang } })} />
        </div>
        <p className="muted">Tek bir dolabın rengini değiştirmek için planda dolaba dokunun.</p>
      </details>
    </>
  )
}

const PROJECT_COLOR = [{ value: '', label: 'Proje rengi' }, ...COLOR_OPTIONS]

function SelectedPanel({
  p,
  layout,
  projectId,
  setPlacement,
  setColors,
  remove,
}: {
  p: Placed
  layout: Layout
  projectId: string
  setPlacement(patch: Partial<Placement>): void
  setColors(c: ColorChoice): void
  remove(): void
}) {
  const segs = wallSegments(layout.walls)
  const at = attachedWall(segs, p.placement, p.dims.width)
  const rotate = (by: number) => {
    const c = centerOf(p.placement, p.dims)
    const rotation = normAngle(p.placement.rotation + by) + 0
    const o = originFromCenter(c, rotation, p.dims)
    setPlacement({ x: clean(o.x), y: clean(o.y), rotation })
  }
  return (
    <section className="selected-panel">
      <div className="actions" style={{ justifyContent: 'space-between' }}>
        <div>
          <strong>{placedLabel(p)}</strong>
          <div className="muted">
            {MODULE_KIND_LABELS[p.module.kind]}
            {at ? `, yaslı olduğu duvar: D${at.seg.index + 1}` : ', duvara yaslı değil'}
          </div>
        </div>
        <Dim a={p.module.width} b={p.module.height} c={p.module.depth} />
      </div>
      <div className="grid" style={{ marginTop: 10 }}>
        {at && (
          <>
            <NumberInput label="Duvar başından" value={at.u0} onChange={(u) => setPlacement(placeOnWall(at.seg, u, p.dims.width))} />
            <NumberInput label="Duvar sonuna" value={clean(at.seg.length - at.u1)} onChange={(r) => setPlacement(placeOnWall(at.seg, at.seg.length - r - p.dims.width, p.dims.width))} />
          </>
        )}
        <NumberInput label="Yerden yükseklik" value={p.placement.elevation} onChange={(elevation) => setPlacement({ elevation })} />
        <Select label="Gövde rengi" value={p.module.colors?.carcass ?? ''} options={PROJECT_COLOR} onChange={(v) => setColors({ carcass: v || undefined })} />
        <Select label="Kapak rengi" value={p.module.colors?.door ?? ''} options={PROJECT_COLOR} onChange={(v) => setColors({ door: v || undefined })} />
      </div>
      <div className="actions" style={{ marginTop: 10 }}>
        <button type="button" className="btn small" onClick={() => rotate(-90)}>
          ⟲ 90°
        </button>
        <button type="button" className="btn small" onClick={() => rotate(90)}>
          ⟳ 90°
        </button>
        <Link className="btn small" to={`/p/${projectId}/m/${p.module.id}`}>
          Modülü düzenle
        </Link>
        <button type="button" className="btn small danger" onClick={remove}>
          Plandan kaldır
        </button>
      </div>
      {p.module.colors && (p.module.colors.carcass || p.module.colors.door) && p.module.quantity > 1 && (
        <p className="muted" style={{ marginBottom: 0 }}>
          Renk modüle aittir; bu modülün {p.module.quantity} adedi de aynı renkte görünür.
        </p>
      )}
    </section>
  )
}

function Summary({ runs }: { runs: ReturnType<typeof wallRuns> }) {
  if (runs.countertops.length === 0 && runs.gaps.length === 0) return null
  const fillers = runs.gaps.filter((g) => g.kind === 'filler')
  const spaces = runs.gaps.filter((g) => g.kind === 'space')
  const rowName = (r: 'base' | 'upper') => (r === 'base' ? 'alt sıra' : 'üst sıra')
  return (
    <section className="section" style={{ marginTop: 16 }}>
      <h2>Tezgah ve dolgular</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Ne</th>
              <th>Nerede</th>
              <th>Ölçü</th>
            </tr>
          </thead>
          <tbody>
            {runs.countertops.map((c, i) => (
              <tr key={`c${i}`}>
                <td>Tezgah</td>
                <td className="muted">
                  Duvar {c.wallIndex + 1}, {formatMm(c.u0)}–{formatMm(c.u1)}
                </td>
                <td>
                  <Dim a={c.length} b={c.depth} />
                </td>
              </tr>
            ))}
            {fillers.map((g, i) => (
              <tr key={`f${i}`}>
                <td>Dolgu</td>
                <td className="muted">
                  Duvar {g.wallIndex + 1}, {rowName(g.row)}, {formatMm(g.u0)}–{formatMm(g.u1)}
                </td>
                <td>
                  <Dim a={g.height} b={g.width} />
                </td>
              </tr>
            ))}
            {spaces.map((g, i) => (
              <tr key={`s${i}`}>
                <td>Boşluk</td>
                <td className="muted">
                  Duvar {g.wallIndex + 1}, {rowName(g.row)}, {formatMm(g.u0)}–{formatMm(g.u1)}
                </td>
                <td className="num">{formatMm(g.width)} mm</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted">Dolgu: {formatMm(FILLER_MAX)} mm'ye kadar olan aralık, boy × en olarak. Daha büyük aralıklar boşluk (cihaz yeri) sayılır.</p>
    </section>
  )
}

/** Her duvarın önden görünüşü; aynı ölçekte, yazdırılabilir. */
function WallsView({ project, placed, runs }: { project: WithLayout; placed: Placed[]; runs: ReturnType<typeof wallRuns> }) {
  const { layout } = project
  const models = useMemo(() => layout.walls.map((_, i) => wallElevation(layout, project.settings, placed, i, runs)), [layout, project.settings, placed, runs])
  const ref = Math.max(...models.map((m) => m.length), layout.roomHeight)
  const fs = ref / 42
  // Görünüş genişliği = duvar + yan boşluklar; en uzun duvar tam genişlikte.
  const refWidth = ref + fs * 4
  const withStuff = models.filter((m) => m.cabinets.length + m.sides.length + m.openings.length > 0)
  const empty = models.filter((m) => !withStuff.includes(m))
  return (
    <>
      <div className="actions" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
        <h1 style={{ margin: 0 }}>Duvar görünüşleri</h1>
        <button type="button" className="btn no-print" onClick={() => window.print()}>
          Yazdır
        </button>
      </div>
      <p className="muted">
        {project.name}
        {project.customer ? `, ${project.customer}` : ''}. Her duvar odanın içinden bakılarak çizilmiştir; alttaki ölçüler alt sıra, üsttekiler üst sıra içindir.
        Taralı kırmızı alanlar dolgu, taralı griler köşede yandan görünen dolaplardır.
      </p>
      {withStuff.length === 0 && <p className="empty">Duvarlara henüz dolap yaslanmamış. Üstten planda dolapları duvarlara sürükleyin.</p>}
      {withStuff.map((m) => (
        <section key={m.wallIndex} className="sheet elevation-sheet">
          <h2>
            Duvar {m.wallIndex + 1} <span className="muted">{formatMm(m.length)} mm</span>
          </h2>
          <WallElevation model={m} fs={fs} countertopColor={layout.countertop.color} refWidth={refWidth} />
        </section>
      ))}
      {empty.length > 0 && withStuff.length > 0 && (
        <p className="muted">Boş duvarlar: {empty.map((m) => `Duvar ${m.wallIndex + 1}`).join(', ')}.</p>
      )}
      <Summary runs={runs} />
    </>
  )
}

function ScenePane({ project, placed, runs }: { project: WithLayout; placed: Placed[]; runs: ReturnType<typeof wallRuns> }) {
  const prisms = useMemo(() => buildScene(project, placed, runs.countertops), [project, placed, runs])
  return (
    <>
      <h1>3B görünüm</h1>
      {placed.length === 0 && <p className="note">Henüz yerleştirilmiş dolap yok; şimdilik yalnız oda görünüyor.</p>}
      <Suspense fallback={<div className="scene3d scene3d-loading">3B görünüm yükleniyor…</div>}>
        <Scene3D prisms={prisms} fileName={project.name} />
      </Suspense>
    </>
  )
}
