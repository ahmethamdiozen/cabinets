import { lazy, Suspense, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { APPLIANCE_KINDS, APPLIANCES, newAppliance } from '../../domain/layout/appliances'
import { COLOR_OPTIONS } from '../../domain/layout/colors'
import { findConflicts } from '../../domain/layout/conflicts'
import { wallElevation } from '../../domain/layout/elevation'
import { buildScene } from '../../domain/layout/scene'
import { applianceSpot, attachedWall, cabinetDims, centerOf, defaultElevation, firstFreeSpot, instancesOf, originFromCenter, placedCabinets, placeOnWall, reanchor, removePose, updatePose, type Placed, type Pose } from '../../domain/layout/placement'
import { defaultLayout, wallSegments } from '../../domain/layout/room'
import { MIN_FILLER } from '../../domain/layout/parts'
import { FILLER_MAX, wallRuns } from '../../domain/layout/runs'
import { clean, normAngle } from '../../domain/layout/vec'
import { formatMm } from '../../domain/number'
import { MODULE_KIND_LABELS } from '../../domain/modules/presets'
import type { Appliance, ApplianceKind, CabinetModule, ColorChoice, Layout, Placement, Project, Settings, Wall } from '../../domain/types'
import { PlanView, type LayoutChange } from '../components/layout/PlanView'
import { RoomEditor } from '../components/layout/RoomEditor'
import { WallElevation } from '../components/layout/WallElevation'
import { Dim, NumberInput, Select } from '../components/NumberInput'
import { useLayoutHistory } from '../hooks/useLayoutHistory'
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
  const spot = firstFreeSpot(p, cabinetDims(m, p.settings), elevation, m.height)
  const pl: Placement = { id, moduleId: m.id, instance, x: spot.x, y: spot.y, rotation: spot.rotation, elevation }
  return { ...p, layout: { ...p.layout, placements: [...p.layout.placements, pl] } }
}

function addAppliance(p: WithLayout, kind: ApplianceKind, id: string): WithLayout {
  const a = newAppliance(kind, p.layout, { x: 0, y: 0, rotation: 0 }, id)
  const spot = applianceSpot(p, a)
  return { ...p, layout: { ...p.layout, appliances: [...(p.layout.appliances ?? []), { ...a, x: spot.x, y: spot.y, rotation: spot.rotation }] } }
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
  const runs = useMemo(() => wallRuns(layout, placed), [layout, placed])
  const conflicts = useMemo(() => findConflicts(layout, placed, runs.countertops), [layout, placed, runs])
  const conflictIds = useMemo(() => new Set(conflicts.flatMap((c) => c.placementIds)), [conflicts])
  const unplaced = instancesOf(shown).filter((i) => !i.placement)
  const selected = placed.find((p) => p.placement.id === selectedId) ?? null

  // Yerleşimi değiştiren her yazım geçmişe girer (geri al / yinele).
  const history = useLayoutHistory(project.layout, update)
  const commit = (fn: (l: Layout) => Layout, mergeKey?: string) => history.write((p) => ({ ...p, layout: fn(p.layout) }), mergeKey)
  const onChange: LayoutChange = (fn, final) => {
    setPreview({ base: project.layout, layout: fn(project.layout) })
    if (final) void commit(fn)
  }
  const setLayout = (patch: Partial<Layout>) => void commit((l) => ({ ...l, ...patch }), `layout:${Object.keys(patch).join()}`)
  const setWalls = (walls: Wall[], mergeKey?: string) => void history.write((p) => ({ ...p, layout: { ...p.layout, walls, ...reanchor(p, walls) } }), mergeKey)
  const setPose = (id: string, patch: Partial<Pose> & Partial<Pick<Appliance, 'width' | 'depth' | 'height'>>, mergeKey?: string) =>
    void commit((l) => updatePose(l, id, patch), mergeKey && `pose:${id}:${mergeKey}`)

  const placeOne = (m: CabinetModule, instance: number) => {
    const id = crypto.randomUUID()
    void history.write((p) => addPlacement(p, m, instance, id))
    setSelectedId(id)
  }
  const placeAll = () =>
    void history.write((p) => {
      let cur = p
      for (const i of instancesOf(cur).filter((x) => !x.placement)) cur = addPlacement(cur, i.module, i.instance)
      return cur
    })
  const placeAppliance = (kind: ApplianceKind) => {
    const id = crypto.randomUUID()
    void history.write((p) => addAppliance(p, kind, id))
    setSelectedId(id)
  }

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
        <div className="actions">
          <button type="button" className="btn small" disabled={!history.canUndo} onClick={history.undo} title="Geri al (Ctrl/⌘+Z)">
            ↶ Geri al
          </button>
          <button type="button" className="btn small" disabled={!history.canRedo} onClick={history.redo} title="Yinele (Ctrl/⌘+Shift+Z)">
            ↷ Yinele
          </button>
          <button type="button" className={editWalls ? 'btn small primary' : 'btn small'} aria-pressed={editWalls} onClick={() => setEditWalls((x) => !x)}>
            {editWalls ? 'Köşe düzenlemeyi bitir' : 'Köşeleri sürükle'}
          </button>
        </div>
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
          setPose={(patch, key) => setPose(selected.placement.id, patch, key)}
          setColors={(colors) =>
            void update((p) => ({ ...p, modules: p.modules.map((m) => (m.id === selected.module?.id ? { ...m, colors: { ...m.colors, ...colors } } : m)) }))
          }
          remove={() => {
            setSelectedId(null)
            void commit((l) => removePose(l, selected.placement.id))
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

      <section className="section no-print" style={{ marginTop: 16 }}>
        <h2>Cihaz ekle</h2>
        <div className="actions">
          {APPLIANCE_KINDS.map((k) => (
            <button key={k} type="button" className="btn small" onClick={() => placeAppliance(k)}>
              + {APPLIANCES[k].label}
            </button>
          ))}
        </div>
        <p className="muted" style={{ marginBottom: 0 }}>
          Bulaşık ve çamaşır makinesinin üstünden tezgah geçer; solo (ayaklı, bağımsız) fırın tezgahı böler. Ankastre fırın cihaz değildir: Modüller'den “Fırın dolabı” ekleyin. Ankastre ocak fırın dolabının, davlumbaz ocağın üstüne gelir; eviye tezgahın üstüne konur.
        </p>
      </section>

      <Summary runs={runs} fillers={layout.fillers} settings={project.settings} setFillers={(fillers) => setLayout({ fillers })} />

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
  setPose,
  setColors,
  remove,
}: {
  p: Placed
  layout: Layout
  projectId: string
  /** key: sayı kutusundan gelen yazım (geri almada harf harf değil, tek adım) */
  setPose(patch: Partial<Pose> & Partial<Pick<Appliance, 'width' | 'depth' | 'height'>>, key?: string): void
  setColors(c: ColorChoice): void
  remove(): void
}) {
  const segs = wallSegments(layout.walls)
  const at = attachedWall(segs, p.placement, p.dims.width)
  const rotate = (by: number) => {
    const c = centerOf(p.placement, p.dims)
    const rotation = normAngle(p.placement.rotation + by) + 0
    const o = originFromCenter(c, rotation, p.dims)
    setPose({ x: clean(o.x), y: clean(o.y), rotation })
  }
  // Cihazın eni değişince duvara yaslıysa başlangıcı yerinde kalsın.
  const resize = (patch: Partial<Pick<Appliance, 'width' | 'depth' | 'height'>>) =>
    setPose(at && patch.width !== undefined ? { ...patch, ...placeOnWall(at.seg, at.u0, patch.width) } : patch, Object.keys(patch).join())
  const m = p.module
  return (
    <section className="selected-panel">
      <div className="actions" style={{ justifyContent: 'space-between' }}>
        <div>
          <strong>{p.label}</strong>
          <div className="muted">
            {m ? MODULE_KIND_LABELS[m.kind] : 'Cihaz'}
            {at ? `, yaslı olduğu duvar: D${at.seg.index + 1}` : ', duvara yaslı değil'}
          </div>
        </div>
        <Dim a={p.dims.width} b={p.dims.height} c={m ? m.depth : p.dims.depth} />
      </div>
      <div className="grid" style={{ marginTop: 10 }}>
        {at && (
          <>
            <NumberInput label="Duvar başından" value={at.u0} onChange={(u) => setPose(placeOnWall(at.seg, u, p.dims.width), 'u0')} />
            <NumberInput label="Duvar sonuna" value={clean(at.seg.length - at.u1)} onChange={(r) => setPose(placeOnWall(at.seg, at.seg.length - r - p.dims.width, p.dims.width), 'u1')} />
          </>
        )}
        {p.tier !== 'counter' && <NumberInput label="Yerden yükseklik" value={p.placement.elevation} onChange={(elevation) => setPose({ elevation }, 'elevation')} />}
        {m ? (
          <>
            <Select label="Gövde rengi" value={m.colors?.carcass ?? ''} options={PROJECT_COLOR} onChange={(v) => setColors({ carcass: v || undefined })} />
            <Select label="Kapak rengi" value={m.colors?.door ?? ''} options={PROJECT_COLOR} onChange={(v) => setColors({ door: v || undefined })} />
          </>
        ) : (
          <>
            <NumberInput label="En" min={1} value={p.dims.width} onChange={(width) => width > 0 && resize({ width })} />
            <NumberInput label="Derinlik" min={1} value={p.dims.depth} onChange={(depth) => depth > 0 && resize({ depth })} />
            {p.tier !== 'counter' && <NumberInput label="Yükseklik" min={1} value={p.dims.height} onChange={(height) => height > 0 && resize({ height })} />}
          </>
        )}
      </div>
      <div className="actions" style={{ marginTop: 10 }}>
        <button type="button" className="btn small" onClick={() => rotate(-90)}>
          ⟲ 90°
        </button>
        <button type="button" className="btn small" onClick={() => rotate(90)}>
          ⟳ 90°
        </button>
        {m && (
          <Link className="btn small" to={`/p/${projectId}/m/${m.id}`}>
            Modülü düzenle
          </Link>
        )}
        <button type="button" className="btn small danger" onClick={remove}>
          {m ? 'Plandan kaldır' : 'Cihazı sil'}
        </button>
      </div>
      {m?.colors && (m.colors.carcass || m.colors.door) && m.quantity > 1 && (
        <p className="muted" style={{ marginBottom: 0 }}>
          Renk modüle aittir; bu modülün {m.quantity} adedi de aynı renkte görünür.
        </p>
      )}
    </section>
  )
}

function Summary({
  runs,
  fillers: fillerSetting,
  settings,
  setFillers,
}: {
  runs: ReturnType<typeof wallRuns>
  fillers?: Layout['fillers']
  settings?: Settings
  setFillers?(f: NonNullable<Layout['fillers']>): void
}) {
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
      {settings && setFillers && fillers.length > 0 && (
        <div className="row no-print" style={{ marginTop: 8 }}>
          <label className="check grow">
            <input
              type="checkbox"
              checked={!!fillerSetting?.toParts}
              onChange={(e) => setFillers({ toParts: e.target.checked, materialId: fillerSetting?.materialId ?? settings.doorMaterialId })}
            />
            Dolguları parça listesine ve kesim planına ekle
          </label>
          {fillerSetting?.toParts && (
            <Select
              label="Dolgu malzemesi"
              value={settings.materials.some((x) => x.id === fillerSetting.materialId) ? fillerSetting.materialId : settings.doorMaterialId}
              options={settings.materials.map((x) => ({ value: x.id, label: x.name }))}
              onChange={(materialId) => setFillers({ toParts: true, materialId })}
            />
          )}
        </div>
      )}
      {fillerSetting?.toParts && (
        <p className="muted">
          Dolgular parça listesinde “Yerleşim – Dolgu” adıyla görünür ve yerleşim değiştikçe güncellenir. {formatMm(MIN_FILLER)} mm'den dar aralıklar parça sayılmaz.
        </p>
      )}
      <p className="muted">Tezgahlar plakadan kesilmez; ölçüleri parça listesinde ayrıca sipariş için yazılır.</p>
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
  const withStuff = models.filter((m) => m.cabinets.length + m.appliances.length + m.sides.length + m.openings.length > 0)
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
