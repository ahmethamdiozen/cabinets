import { useId, useMemo, useState } from 'react'
import { frontRects } from '../../domain/doors'
import { carcassGeometry } from '../../domain/modules/box'
import { buildModuleGeometry } from '../../domain/modules/geometry'
import { formatMm } from '../../domain/number'
import type { CabinetModule, Settings } from '../../domain/types'
import { projectView, VIEW_LABELS, type ViewName } from '../../domain/views'

const KEY = 'dolap-hesap:view'
const VIEWS = Object.keys(VIEW_LABELS) as ViewName[]

function loadView(): ViewName {
  try {
    const v = localStorage.getItem(KEY)
    return v && (VIEWS as string[]).includes(v) ? (v as ViewName) : 'front'
  } catch {
    return 'front'
  }
}

/** Dolabın dört yönden "röntgen" çizimi: bütün parçalar yarı saydam, kertikler taralı. */
export function CabinetViews({ module: m, settings: s }: { module: CabinetModule; settings: Settings }) {
  const [view, setView] = useState<ViewName>(loadView)
  const [picked, setPicked] = useState<string | null>(null)
  const hatch = useId().replace(/:/g, '')
  const geo = useMemo(() => buildModuleGeometry(m, s), [m, s])
  const rects = useMemo(() => projectView(geo, m, s, view), [geo, m, s, view])

  const choose = (v: ViewName) => {
    setView(v)
    setPicked(null)
    try {
      localStorage.setItem(KEY, v)
    } catch {
      /* depolama yoksa sorun değil */
    }
  }

  if (rects.length === 0) return null
  const minX = Math.min(...rects.map((r) => r.x))
  const minY = Math.min(...rects.map((r) => r.y))
  const maxX = Math.max(...rects.map((r) => r.x + r.w))
  const maxY = Math.max(...rects.map((r) => r.y + r.h))
  const W = maxX - minX
  const H = maxY - minY
  const fs = Math.max(W, H) / 22
  const pad = fs * 2.6
  const stroke = Math.max(W, H) / 450
  const { Hc } = carcassGeometry(m, s)
  const fronts = view === 'front' ? frontRects(m, s) : []

  return (
    <div className="preview">
      <div className="view-tabs" role="tablist" aria-label="Görünüş">
        {VIEWS.map((v) => (
          <button key={v} type="button" role="tab" aria-selected={v === view} onClick={() => choose(v)}>
            {VIEW_LABELS[v]}
          </button>
        ))}
      </div>
      <svg viewBox={`${minX - pad} ${minY - pad} ${W + pad * 2} ${H + pad * 2}`} role="img" aria-label={`${m.name}, ${VIEW_LABELS[view]}`}>
        <defs>
          <pattern id={hatch} width={fs * 0.6} height={fs * 0.6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2={fs * 0.6} stroke="var(--cut)" strokeWidth={stroke * 1.5} />
          </pattern>
        </defs>
        {rects.map((r, i) =>
          r.kind === 'void' ? (
            <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={`url(#${hatch})`} stroke="var(--cut)" strokeWidth={stroke} strokeDasharray={`${fs * 0.3} ${fs * 0.2}`}>
              <title>{r.label}</title>
            </rect>
          ) : (
            <rect
              key={i}
              x={r.x}
              y={r.y}
              width={r.w}
              height={r.h}
              fill="var(--wood)"
              fillOpacity={picked === r.label ? 0.95 : 0.35}
              stroke={picked === r.label ? 'var(--ink)' : 'var(--wood-edge)'}
              strokeWidth={picked === r.label ? stroke * 2.5 : stroke}
              tabIndex={0}
              style={{ cursor: 'pointer' }}
              onClick={() => setPicked(r.label)}
              onKeyDown={(e) => e.key === 'Enter' && setPicked(r.label)}
            >
              <title>{r.label}</title>
            </rect>
          ),
        )}
        {fronts.map((r, i) =>
          r.kind === 'oven' ? (
            <g key={`f${i}`} pointerEvents="none">
              <rect x={r.x0} y={Hc - r.y1} width={r.x1 - r.x0} height={r.y1 - r.y0} fill="#2b2f33" fillOpacity={0.55} stroke="var(--ink)" strokeWidth={stroke * 1.5} />
              <text x={(r.x0 + r.x1) / 2} y={Hc - (r.y0 + r.y1) / 2} fontSize={fs} textAnchor="middle" dominantBaseline="central" fill="#fff" fontWeight={700}>
                Fırın
              </text>
            </g>
          ) : (
            <g key={`f${i}`} pointerEvents="none">
              <rect
                x={r.x0}
                y={Hc - r.y1}
                width={r.x1 - r.x0}
                height={r.y1 - r.y0}
                fill="none"
                stroke="var(--ink)"
                strokeDasharray={`${fs * 0.5} ${fs * 0.3}`}
                strokeWidth={stroke * 1.5}
              />
              {r.kind === 'drawer' && (
                <line
                  x1={(r.x0 + r.x1) / 2 - fs * 1.5}
                  x2={(r.x0 + r.x1) / 2 + fs * 1.5}
                  y1={Hc - r.y1 + Math.min(fs * 1.2, (r.y1 - r.y0) / 2)}
                  y2={Hc - r.y1 + Math.min(fs * 1.2, (r.y1 - r.y0) / 2)}
                  stroke="var(--ink)"
                  strokeWidth={stroke * 4}
                  strokeLinecap="round"
                />
              )}
            </g>
          ),
        )}
        <g fontFamily="var(--font-num)" fontWeight={700} fontSize={fs} fill="var(--ink)" textAnchor="middle" pointerEvents="none">
          <text x={minX + W / 2} y={minY - fs * 0.7}>
            {formatMm(W)}
          </text>
          <text x={minX - fs * 0.7} y={minY + H / 2} transform={`rotate(-90 ${minX - fs * 0.7} ${minY + H / 2})`}>
            {formatMm(H)}
          </text>
        </g>
      </svg>
      <p className="muted" aria-live="polite" style={{ minHeight: '1.5em', margin: '6px 0 0' }}>
        {picked ?? 'Bir parçaya dokunun, adı ve ölçüsü burada görünür.'}
      </p>
    </div>
  )
}
