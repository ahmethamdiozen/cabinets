import { useId } from 'react'
import { formatMm } from '../../domain/number'
import { sheetPlacements } from '../../optimizer/guillotine'
import { placementNotchRects } from '../../optimizer/notchDraw'
import type { OptimizeInput, SheetLayout } from '../../optimizer/types'

/** Plakanın ölçekli çizimi: numaralı parçalar, taralı artıklar, damar yönü. */
export function SheetSvg({ sheet, input, title }: { sheet: SheetLayout; input: OptimizeInput; title: string }) {
  const L = input.sheetLength
  const W = input.sheetWidth
  const hatch = useId().replace(/:/g, '')
  const stroke = L / 700
  const placements = sheetPlacements(sheet)
  const label = Math.min(L, W) / 14
  const byId = new Map(input.pieces.map((p) => [p.id, p]))

  return (
    <svg viewBox={`${-L * 0.01} ${-W * 0.07} ${L * 1.02} ${W * 1.08}`} role="img" aria-label={title}>
      <defs>
        <pattern id={hatch} width={L / 80} height={L / 80} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2={L / 80} stroke="var(--line)" strokeWidth={stroke * 2} />
        </pattern>
      </defs>
      <text x={0} y={-W * 0.02} fontFamily="var(--font-num)" fontWeight={700} fontSize={W * 0.04} fill="var(--ink)">
        {formatMm(L)} × {formatMm(W)}
        {input.grained ? '   damar →' : ''}
      </text>
      <rect x={0} y={0} width={L} height={W} fill="#f1f2ef" stroke="var(--ink)" strokeWidth={stroke * 2} />
      {sheet.offcuts.map((r, i) => (
        <rect key={`o${i}`} x={r.x} y={r.y} width={r.w} height={r.h} fill={`url(#${hatch})`} />
      ))}
      {placements.map((p) => {
        const fs = Math.min(label, p.h * 0.45, p.w * 0.35)
        const small = Math.min(fs * 0.6, p.w / 7)
        return (
          <g key={p.pieceId}>
            <rect x={p.x} y={p.y} width={p.w} height={p.h} fill="var(--wood)" stroke="var(--wood-edge)" strokeWidth={stroke} />
            {placementNotchRects(p, byId.get(p.pieceId)!).map((r, k) => (
              <rect
                key={k}
                x={r.x}
                y={r.y}
                width={r.w}
                height={r.h}
                fill={`url(#${hatch})`}
                stroke="var(--cut)"
                strokeWidth={stroke}
                strokeDasharray={`${stroke * 6} ${stroke * 4}`}
              />
            ))}
            <text
              x={p.x + p.w / 2}
              y={p.y + p.h / 2}
              textAnchor="middle"
              dominantBaseline="central"
              fontFamily="var(--font-num)"
              fontWeight={700}
              fontSize={fs}
              fill="var(--ink)"
            >
              {p.label}
            </text>
            {small > W / 120 && (
              <text
                x={p.x + p.w / 2}
                y={p.y + p.h / 2 + fs * 0.85}
                textAnchor="middle"
                dominantBaseline="central"
                fontFamily="var(--font-num)"
                fontSize={small}
                fill="var(--ink-soft)"
              >
                {formatMm(p.w)}×{formatMm(p.h)}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}
