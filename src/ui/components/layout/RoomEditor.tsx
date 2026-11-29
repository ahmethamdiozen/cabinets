import { closeRoom, closureGap, CLOSE_TOL, newOpening, newWall, removeWall } from '../../../domain/layout/room'
import { formatMm } from '../../../domain/number'
import type { Layout, Wall, WallOpening } from '../../../domain/types'
import { NumberInput, Select } from '../NumberInput'

type TurnDir = 'right' | 'left' | 'straight'
const TURN_OPTIONS: { value: TurnDir; label: string }[] = [
  { value: 'right', label: 'Sağa' },
  { value: 'left', label: 'Sola' },
  { value: 'straight', label: 'Düz devam' },
]
const dirOfTurn = (t: number): TurnDir => (Math.abs(t) < 1e-9 ? 'straight' : t > 0 ? 'right' : 'left')
const fromDir = (d: TurnDir, a: number) => (d === 'straight' ? 0 : d === 'right' ? a : -a)

interface Props {
  layout: Layout
  /** mergeKey: sayı kutusundan gelen yazım (geri almada tek adım) */
  setWalls(walls: Wall[], mergeKey?: string): void
  setLayout(patch: Partial<Layout>): void
}

/** Oda: duvarlar ölçü + dönüş açısıyla, duvar başına pencere/kapı. */
export function RoomEditor({ layout, setWalls, setLayout }: Props) {
  const { walls } = layout
  const gap = closureGap(walls)
  const setWall = (id: string, patch: Partial<Wall>, key?: string) => setWalls(walls.map((w) => (w.id === id ? { ...w, ...patch } : w)), key)
  const setOpening = (w: Wall, oid: string, patch: Partial<WallOpening>) =>
    setWall(w.id, { openings: w.openings.map((o) => (o.id === oid ? { ...o, ...patch } : o)) }, `opening:${oid}:${Object.keys(patch).join()}`)

  return (
    <>
      <div className="grid">
        <NumberInput label="Tavan yüksekliği" value={layout.roomHeight} onChange={(roomHeight) => setLayout({ roomHeight })} />
        <NumberInput label="Üst dolap alt kenarı (yerden)" value={layout.wallCabinetElevation} onChange={(wallCabinetElevation) => setLayout({ wallCabinetElevation })} />
      </div>
      <p className="muted">
        Duvarları içeriden, sırayla ölçün. Her duvar bir öncekinin bittiği köşeden başlar; dönüş, o köşede hangi yöne döndüğünüzdür.
      </p>
      <ul className="list">
        {walls.map((w, i) => {
          const dir = dirOfTurn(w.turn)
          return (
            <li key={w.id} className="row wall-row">
              <strong className="wall-no">D{i + 1}</strong>
              <div className="grid grow">
                <NumberInput label="Uzunluk" value={w.length} onChange={(length) => setWall(w.id, { length }, `wall:${w.id}:length`)} />
                {i > 0 && (
                  <>
                    <Select label="Köşede dönüş" value={dir} options={TURN_OPTIONS} onChange={(d) => setWall(w.id, { turn: fromDir(d, Math.abs(w.turn) || 90) })} />
                    {dir !== 'straight' && <NumberInput label="Açı" suffix="°" value={Math.abs(w.turn)} onChange={(a) => {
                          if (a <= 180) setWall(w.id, { turn: fromDir(dir, a) }, `wall:${w.id}:turn`)
                        }} />}
                  </>
                )}
                <NumberInput label="Duvar kalınlığı" value={w.thickness} onChange={(thickness) => setWall(w.id, { thickness }, `wall:${w.id}:thickness`)} />
              </div>
              <div className="actions">
                <button type="button" className="btn small" onClick={() => setWall(w.id, { openings: [...w.openings, newOpening('window', w)] })}>
                  + Pencere
                </button>
                <button type="button" className="btn small" onClick={() => setWall(w.id, { openings: [...w.openings, newOpening('door', w)] })}>
                  + Kapı
                </button>
                {walls.length > 1 && (
                  <button type="button" className="btn small danger" onClick={() => setWalls(removeWall(walls, w.id))}>
                    Duvarı sil
                  </button>
                )}
              </div>
              {w.openings.length > 0 && (
                <ul className="list openings">
                  {w.openings.map((o) => (
                    <li key={o.id} className="row">
                      <strong>{o.kind === 'door' ? 'Kapı' : 'Pencere'}</strong>
                      <div className="grid grow">
                        <NumberInput label="Duvar başından" value={o.offset} onChange={(offset) => setOpening(w, o.id, { offset })} />
                        <NumberInput label="En" value={o.width} onChange={(width) => setOpening(w, o.id, { width })} />
                        <NumberInput label="Yükseklik" value={o.height} onChange={(height) => setOpening(w, o.id, { height })} />
                        {o.kind === 'window' && <NumberInput label="Yerden" value={o.sill} onChange={(sill) => setOpening(w, o.id, { sill })} />}
                      </div>
                      <button type="button" className="btn small danger" onClick={() => setWall(w.id, { openings: w.openings.filter((x) => x.id !== o.id) })}>
                        Sil
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          )
        })}
      </ul>
      {walls.length >= 3 && gap >= CLOSE_TOL && (
        <div className="note" style={{ marginTop: 12 }}>
          Oda kapanmıyor: son köşe başlangıca {formatMm(gap)} mm uzak. Ölçüleri kontrol edin ya da <strong>Odayı kapat</strong> ile son duvarı hesaplatın.
        </div>
      )}
      <div className="actions" style={{ marginTop: 12 }}>
        <button type="button" className="btn" onClick={() => setWalls([...walls, newWall({ turn: walls.length === 0 ? 0 : 90 })])}>
          + Duvar ekle
        </button>
        {walls.length >= 2 && gap >= CLOSE_TOL && (
          <button type="button" className="btn" onClick={() => setWalls(closeRoom(walls))}>
            Odayı kapat
          </button>
        )}
      </div>
    </>
  )
}
