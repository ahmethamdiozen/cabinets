import { DRAWER_SYSTEM_LABELS, drawerDefaults, drawerSettings } from '../../domain/settings'
import type { DrawerSettings, DrawerSystem, Material, Settings } from '../../domain/types'
import { NumberInput, Select, TextInput } from './NumberInput'

type NumKey = { [K in keyof Settings]-?: Settings[K] extends number ? K : never }[keyof Settings]

const FIELDS: { key: NumKey; label: string }[] = [
  { key: 'doorGap', label: 'Kapak boşluğu (toplam)' },
  { key: 'doorMidGap', label: 'İki kapak arası' },
  { key: 'doubleDoorThreshold', label: 'Bu enden genişse 2 kapak' },
  { key: 'backInset', label: 'Arkalık geri payı (her kenar)' },
  { key: 'shelfFrontSetback', label: 'Raf önden geri' },
  { key: 'shelfSideClearance', label: 'Raf yan boşluğu (toplam)' },
  { key: 'railWidth', label: 'Kuşak eni' },
  { key: 'slidingOverlap', label: 'Sürgülü kapak bindirmesi' },
  { key: 'slidingHeightDeduction', label: 'Sürgülü kapak boy düşümü' },
  { key: 'kerf', label: 'Testere kalınlığı' },
  { key: 'sheetTrim', label: 'Plaka kenar tıraşı' },
]

/** onChange bir güncelleme fonksiyonu alır; böylece art arda değişiklikler en güncel ayarların üzerine uygulanır. */
export function SettingsForm({ value, onChange, usedIds = [] }: { value: Settings; onChange(update: (s: Settings) => Settings): void; usedIds?: string[] }) {
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onChange((s) => ({ ...s, [k]: v }))
  const setMat = (id: string, patch: Partial<Material>) =>
    onChange((s) => ({ ...s, materials: s.materials.map((m) => (m.id === id ? { ...m, ...patch } : m)) }))
  const used = new Set([value.carcassMaterialId, value.doorMaterialId, value.backMaterialId, ...usedIds])
  const matOptions = value.materials.map((m) => ({ value: m.id, label: m.name }))

  return (
    <div>
      <section className="section">
        <h2>Malzemeler</h2>
        <ul className="list">
          {value.materials.map((m) => (
            <li key={m.id} className="row">
              <div className="grid wide grow">
                <TextInput label="Ad" value={m.name} onChange={(name) => setMat(m.id, { name })} />
              </div>
              <div className="grid grow">
                <NumberInput label="Kalınlık" value={m.thickness} min={1} onChange={(thickness) => setMat(m.id, { thickness })} />
                <NumberInput label="Plaka boyu" value={m.sheetLength} min={1} onChange={(sheetLength) => setMat(m.id, { sheetLength })} />
                <NumberInput label="Plaka eni" value={m.sheetWidth} min={1} onChange={(sheetWidth) => setMat(m.id, { sheetWidth })} />
              </div>
              <label className="check">
                <input type="checkbox" checked={m.grained} onChange={(e) => setMat(m.id, { grained: e.target.checked })} />
                Damarlı (parçalar döndürülmez)
              </label>
              <button
                type="button"
                className="btn small danger"
                disabled={used.has(m.id)}
                title={used.has(m.id) ? 'Kullanımdaki malzeme silinemez' : undefined}
                onClick={() => onChange((s) => ({ ...s, materials: s.materials.filter((x) => x.id !== m.id) }))}
              >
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
              onChange((s) => ({
                ...s,
                materials: [...s.materials, { id: crypto.randomUUID(), name: 'Yeni malzeme', thickness: 18, sheetLength: 2800, sheetWidth: 2100, grained: false }],
              }))
            }
          >
            Malzeme ekle
          </button>
        </div>
      </section>

      <section className="section">
        <h2>Hangi parça hangi malzemeden</h2>
        <div className="grid wide">
          <Select label="Gövde" value={value.carcassMaterialId} options={matOptions} onChange={(v) => set('carcassMaterialId', v)} />
          <Select label="Kapak" value={value.doorMaterialId} options={matOptions} onChange={(v) => set('doorMaterialId', v)} />
          <Select label="Arkalık" value={value.backMaterialId} options={matOptions} onChange={(v) => set('backMaterialId', v)} />
        </div>
      </section>

      <section className="section">
        <h2>Paylar ve ölçüler</h2>
        <div className="grid wide">
          {FIELDS.map((f) => (
            <NumberInput key={f.key} label={f.label} value={value[f.key]} onChange={(v) => set(f.key, v)} />
          ))}
        </div>
      </section>

      <DrawerSection value={drawerSettings(value)} onChange={(patch) => onChange((s) => ({ ...s, drawer: { ...drawerSettings(s), ...patch } }))} />
    </div>
  )
}

const SYSTEM_OPTIONS = (Object.keys(DRAWER_SYSTEM_LABELS) as DrawerSystem[]).map((k) => ({ value: k, label: DRAWER_SYSTEM_LABELS[k] }))
const BOTTOM_OPTIONS: { value: DrawerSettings['bottom']; label: string }[] = [
  { value: 'groove', label: 'Kanala gömme' },
  { value: 'under', label: 'Alttan çakma' },
]

/** Çekmece kutusu ve ray payları; sistem değişince o sistemin tipik payları gelir. */
function DrawerSection({ value: d, onChange }: { value: DrawerSettings; onChange(patch: Partial<DrawerSettings>): void }) {
  const metal = d.system === 'metal'
  return (
    <section className="section">
      <h2>Çekmece sistemi</h2>
      <div className="grid wide">
        <Select label="Sistem" value={d.system} options={SYSTEM_OPTIONS} onChange={(system) => onChange(drawerDefaults(system))} />
        {!metal && <Select label="Çekmece tabanı" value={d.bottom} options={BOTTOM_OPTIONS} onChange={(bottom) => onChange({ bottom })} />}
      </div>
      <div className="grid wide" style={{ marginTop: 12 }}>
        {!metal && <NumberInput label="Ray payı (her yanda)" value={d.sideClearance} onChange={(sideClearance) => onChange({ sideClearance })} />}
        <NumberInput label="Kutu yüksekliği düşümü" value={d.heightClearance} onChange={(heightClearance) => onChange({ heightClearance })} />
        {!metal && <NumberInput label="Kutu boyu = ray boyu −" value={d.depthDeduction} onChange={(depthDeduction) => onChange({ depthDeduction })} />}
        {!metal && d.bottom === 'groove' && <NumberInput label="Taban kanal payı (her kenar)" value={d.grooveDepth} onChange={(grooveDepth) => onChange({ grooveDepth })} />}
        {metal && (
          <>
            <NumberInput label="Taban eni = iç en −" value={d.metalBottomWidth} onChange={(metalBottomWidth) => onChange({ metalBottomWidth })} />
            <NumberInput label="Taban boyu = ray boyu −" value={d.metalBottomDepth} onChange={(metalBottomDepth) => onChange({ metalBottomDepth })} />
            <NumberInput label="Arka eni = iç en −" value={d.metalBackWidth} onChange={(metalBackWidth) => onChange({ metalBackWidth })} />
          </>
        )}
      </div>
      <p className="muted">
        {metal
          ? 'Metal yanlar hazır gelir; yalnız taban ve arka kesilir (gövde malzemesinden). Düşümleri marka kataloğundan alın.'
          : 'Kutu: yanlar, iç ön ve arka gövde malzemesinden, taban arkalık malzemesinden. Kutu eni = gövde iç eni − 2 × ray payı. Kutu yüksekliği = çekmecenin iç boşluğu − düşüm.'}{' '}
        Ray boyu derinliğe sığan en uzun standart boydur.
      </p>
    </section>
  )
}
