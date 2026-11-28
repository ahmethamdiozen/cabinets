import { resolveDoorCount } from '../../domain/doors'
import { carcassGeometry } from '../../domain/modules/box'
import { formatMm } from '../../domain/number'
import type { CabinetModule, Settings } from '../../domain/types'

/** Modülün önden basit çizimi (mm ölçekli SVG). */
export function CabinetPreview({ module: m, settings: s }: { module: CabinetModule; settings: Settings }) {
  const W = m.width
  const H = m.height
  if (!(W > 0 && H > 0)) return null
  const { T, Hc, Hi, Wi } = carcassGeometry(m, s)
  if (!(Wi > 0 && Hi > 0)) return null

  const fs = Math.max(W, H) / 22
  const pad = fs * 3
  const vb = `${-pad} ${-pad} ${W + pad * 2} ${H + pad * 2}`
  const sidesFull = m.join === 'sidesFull'
  const panel = { fill: 'var(--wood)', stroke: 'var(--wood-edge)', strokeWidth: Math.max(W, H) / 400 }
  const top = 0
  const bottomY = Hc - T

  const rects: { x: number; y: number; w: number; h: number }[] = []
  // Yanlar
  const sideY = sidesFull ? 0 : m.hasTop ? T : 0
  const sideH = sidesFull ? Hc : Hc - (m.hasTop ? T : 0) - (m.hasBottom ? T : 0)
  rects.push({ x: 0, y: sideY, w: T, h: sideH }, { x: W - T, y: sideY, w: T, h: sideH })
  // Taban / tavan
  const hx = sidesFull ? T : 0
  const hw = sidesFull ? Wi : W
  if (m.hasBottom) rects.push({ x: hx, y: bottomY, w: hw, h: T })
  if (m.hasTop) rects.push({ x: hx, y: top, w: hw, h: T })
  if (m.topRails) rects.push({ x: T, y: 0, w: Wi, h: T })
  // Dikmeler ve raflar
  const innerTop = m.hasTop || m.topRails ? T : 0
  const innerH = Hc - innerTop - (m.hasBottom ? T : 0)
  const compW = (Wi - m.dividers * T) / (m.dividers + 1)
  for (let d = 0; d < m.dividers; d++) rects.push({ x: T + (d + 1) * compW + d * T, y: innerTop, w: T, h: innerH })
  for (let c = 0; c <= m.dividers; c++) {
    const x0 = T + c * (compW + T)
    for (let r = 1; r <= m.shelves; r++) rects.push({ x: x0, y: innerTop + (innerH * r) / (m.shelves + 1) - T / 2, w: compW, h: T })
  }

  const doors = resolveDoorCount(m, s)
  const doorW = W / Math.max(doors, 1)

  return (
    <div className="preview">
      <svg viewBox={vb} role="img" aria-label={`${m.name} önden görünüş`}>
        {m.plinthHeight > 0 && (
          <g fill="var(--ink-soft)">
            <rect x={T} y={Hc} width={T} height={m.plinthHeight} />
            <rect x={W - 2 * T} y={Hc} width={T} height={m.plinthHeight} />
          </g>
        )}
        <rect x={0} y={0} width={W} height={Hc} fill="#fff" />
        {rects.map((r, i) => (
          <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} {...panel} />
        ))}
        {m.door.kind !== 'none' &&
          Array.from({ length: doors }, (_, i) => (
            <rect
              key={`d${i}`}
              x={i * doorW + fs * 0.15}
              y={fs * 0.15}
              width={doorW - fs * 0.3}
              height={Hc - fs * 0.3}
              fill="none"
              stroke="var(--ink)"
              strokeDasharray={`${fs * 0.5} ${fs * 0.3}`}
              strokeWidth={Math.max(W, H) / 300}
            />
          ))}
        <g fontFamily="var(--font-num)" fontWeight={700} fontSize={fs} fill="var(--ink)" textAnchor="middle">
          <text x={W / 2} y={-fs * 0.8}>
            {formatMm(W)}
          </text>
          <text x={-fs * 0.8} y={H / 2} transform={`rotate(-90 ${-fs * 0.8} ${H / 2})`}>
            {formatMm(H)}
          </text>
        </g>
      </svg>
    </div>
  )
}
