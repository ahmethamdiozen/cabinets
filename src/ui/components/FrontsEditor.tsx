import { drawerBoxes, equalizeFronts, FRONT_KIND_LABELS, FRONT_TEMPLATES, frontLayout, frontWarnings, newSection, ovenNiches } from '../../domain/fronts'
import { formatMm } from '../../domain/number'
import { DRAWER_SYSTEM_LABELS, drawerSettings } from '../../domain/settings'
import type { CabinetModule, FrontKind, FrontSection, Settings } from '../../domain/types'
import { NumberInput, OptionalNumberInput, Select } from './NumberInput'

const KIND_OPTIONS = (Object.keys(FRONT_KIND_LABELS) as FrontKind[]).map((k) => ({ value: k, label: FRONT_KIND_LABELS[k] }))

/** Modülün ön yüzünü katlara böler: çekmece, kapak, fırın, açık raf. Katlar üstten alta listelenir. */
export function FrontsEditor({ m, settings: s, set }: { m: CabinetModule; settings: Settings; set(patch: Partial<CabinetModule>): void }) {
  const fronts = m.fronts ?? []
  const layout = frontLayout(m, s)
  const setFronts = (f: FrontSection[] | undefined) => set({ fronts: f && f.length > 0 ? f : undefined })
  const setSection = (id: string, patch: Partial<FrontSection>) => setFronts(fronts.map((f) => (f.id === id ? { ...f, ...patch } : f)))
  const move = (i: number, by: number) => {
    const j = i + by
    if (j < 0 || j >= fronts.length) return
    const next = [...fronts]
    ;[next[i], next[j]] = [next[j], next[i]]
    setFronts(next)
  }
  const ok = layout && layout.errors.length === 0
  const boxes = ok ? drawerBoxes(m, s, layout).boxes : []
  const niches = ovenNiches(m, s)
  const warnings = frontWarnings(m, s)
  const d = drawerSettings(s)

  return (
    <fieldset>
      <legend>Ön düzen: çekmece, kapak, fırın</legend>
      <p className="muted" style={{ marginTop: 0 }}>
        Önü katlara bölün. Ön boyu, kapağın ya da çekmece önünün boyudur. Boş bırakılan katlar kalan yeri eşit paylaşır.
      </p>
      <div className="actions" style={{ marginBottom: 10 }}>
        {FRONT_TEMPLATES.map((t) => (
          <button key={t.key} type="button" className="btn small" onClick={() => setFronts(t.make())}>
            {t.label}
          </button>
        ))}
      </div>
      {fronts.length === 0 ? (
        <p className="muted">Ön bölünmemiş: kapaklar dolabın bütün boyunda. Çekmece ya da fırın için yukarıdan bir düzen seçin.</p>
      ) : (
        <>
          <ul className="list">
            {fronts
              .map((f, i) => ({ f, i }))
              .reverse()
              .map(({ f, i }) => {
                const sp = layout?.sections[i]
                const auto = ok && sp ? sp.fy1 - sp.fy0 : undefined
                return (
                  <li key={f.id} className="row">
                    <strong style={{ minWidth: '4.5em' }}>{i === fronts.length - 1 ? 'En üst' : i === 0 ? 'En alt' : `${i + 1}. kat`}</strong>
                    <div className="grid grow">
                      <Select label="Tür" value={f.kind} options={KIND_OPTIONS} onChange={(kind) => setSection(f.id, { kind, shelves: kind === 'doors' || kind === 'open' ? (f.shelves ?? 1) : undefined })} />
                      <OptionalNumberInput label="Ön boyu" value={f.height} auto={auto} onChange={(height) => setSection(f.id, { height })} />
                      {(f.kind === 'doors' || f.kind === 'open') && (
                        <NumberInput label="Raf" suffix="" value={f.shelves ?? 0} onChange={(shelves) => setSection(f.id, { shelves })} />
                      )}
                    </div>
                    <div className="actions">
                      <button type="button" className="btn small" disabled={i === fronts.length - 1} onClick={() => move(i, 1)} aria-label="Yukarı taşı">
                        ↑
                      </button>
                      <button type="button" className="btn small" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Aşağı taşı">
                        ↓
                      </button>
                      <button type="button" className="btn small danger" onClick={() => setFronts(fronts.filter((x) => x.id !== f.id))}>
                        Sil
                      </button>
                    </div>
                  </li>
                )
              })}
          </ul>
          <div className="actions" style={{ marginTop: 10 }}>
            <button type="button" className="btn small" onClick={() => setFronts([...fronts, newSection('drawer')])}>
              + Çekmece
            </button>
            <button type="button" className="btn small" onClick={() => setFronts([...fronts, newSection('doors')])}>
              + Kapak katı
            </button>
            <button type="button" className="btn small" onClick={() => setFronts([...fronts, newSection('oven')])}>
              + Fırın
            </button>
            <button type="button" className="btn small" onClick={() => setFronts([...fronts, newSection('open')])}>
              + Açık raf
            </button>
            <button type="button" className="btn small primary" onClick={() => setFronts(equalizeFronts(m, s))}>
              Eşit yap
            </button>
          </div>
          {layout && (
            <p className="muted">
              Katlara düşen toplam ön boyu {formatMm(layout.available)} mm (kat araları {formatMm(s.doorMidGap)} mm).
              {niches.map((h, k) => ` Fırın boşluğu${niches.length > 1 ? ` ${k + 1}` : ''}: ${formatMm(h)} mm.`)}
              {boxes.length > 0 &&
                ` Çekmece kutusu ${formatMm(boxes[0].width)} mm en, ${formatMm(boxes[0].depth)} mm derin; ray ${boxes[0].rail} mm (${DRAWER_SYSTEM_LABELS[d.system]}, proje ayarlarından değişir).`}
            </p>
          )}
          {warnings.length > 0 && (
            <div className="note" role="status">
              {warnings.map((w) => (
                <div key={w}>{w}</div>
              ))}
            </div>
          )}
        </>
      )}
    </fieldset>
  )
}
