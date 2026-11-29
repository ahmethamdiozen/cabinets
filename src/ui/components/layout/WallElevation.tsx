import { useId } from 'react'
import { colorOf } from '../../../domain/layout/colors'
import type { ElevAppliance, ElevationModel, ERect } from '../../../domain/layout/elevation'
import { formatMm } from '../../../domain/number'

interface Props {
  model: ElevationModel
  /** Yazı boyu (mm): bütün duvarlarda aynı ölçek için dışarıdan */
  fs: number
  countertopColor: string
  /** Bu genişlikteki görünüş %100 genişlikte çizilir; kısa duvarlar orantılı küçük */
  refWidth: number
}

const HANDLE = 140

/** Bir duvarın odadan bakınca önden görünüşü: dolaplar, kapaklar, tezgah, pencere/kapı ve ölçü zincirleri. */
export function WallElevation({ model: e, fs, countertopColor, refWidth }: Props) {
  const hatch = useId().replace(/:/g, '')
  const H = e.height
  const sw = fs / 14
  const Y = (y: number) => H - y
  const rect = (r: ERect) => ({ x: r.x0, y: Y(r.y1), width: Math.max(0, r.x1 - r.x0), height: Math.max(0, r.y1 - r.y0) })

  // Düşey ölçüler: yer, alt dolap üstü, tezgah üstü, üst dolap altı/üstü, tavan (boy dolabı karışmasın).
  const vTicks = [
    0,
    ...e.cabinets.filter((c) => c.row === 'base').map((c) => c.y1),
    ...e.countertops.map((c) => c.y1),
    ...e.cabinets.filter((c) => c.row === 'upper').flatMap((c) => [c.y0, c.y1]),
    H,
  ]
    .map((y) => Math.round(y * 10) / 10)
    .sort((a, b) => a - b)
    .filter((y, i, a) => i === 0 || y - a[i - 1] > 0.5)

  const padL = fs * 3.2
  const padR = fs * 0.8
  const hasUpper = e.chains.some((c) => c.row === 'upper')
  const padT = hasUpper ? fs * 3.4 : fs * 1
  const padB = fs * 3.6
  const vbW = e.length + padL + padR
  const vbH = H + padT + padB
  const tc = colorOf(countertopColor)

  const chain = (ticks: number[], y: number, textDy: number) => (
    <g>
      <line x1={ticks[0]} y1={y} x2={ticks[ticks.length - 1]} y2={y} stroke="var(--ink)" strokeWidth={sw} />
      {ticks.map((t) => (
        <line key={t} x1={t - fs * 0.25} y1={y + fs * 0.25} x2={t + fs * 0.25} y2={y - fs * 0.25} stroke="var(--ink)" strokeWidth={sw * 1.6} />
      ))}
      {ticks.slice(1).map((t, i) => {
        const w = t - ticks[i]
        return w >= fs * 1.6 ? (
          <text key={t} x={(t + ticks[i]) / 2} y={y + textDy}>
            {formatMm(w)}
          </text>
        ) : null
      })}
    </g>
  )

  return (
    <svg
      viewBox={`${-padL} ${-padT} ${vbW} ${vbH}`}
      style={{ width: `${Math.min(100, (vbW / refWidth) * 100)}%` }}
      role="img"
      aria-label={`Duvar ${e.wallIndex + 1} önden görünüş`}
      className="elevation"
    >
      <defs>
        <pattern id={hatch} width={fs * 0.5} height={fs * 0.5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2={fs * 0.5} stroke="var(--ink-soft)" strokeWidth={sw} />
        </pattern>
      </defs>
      <rect x={0} y={0} width={e.length} height={H} fill="var(--panel)" stroke="var(--ink)" strokeWidth={sw * 1.5} />
      {e.openings.map((o, i) => (
        <g key={i}>
          <rect {...rect(o)} fill={o.kind === 'window' ? '#dcebf5' : '#eee6da'} stroke="var(--ink)" strokeWidth={sw * 1.2} />
          {o.kind === 'window' ? (
            <line x1={(o.x0 + o.x1) / 2} y1={Y(o.y1)} x2={(o.x0 + o.x1) / 2} y2={Y(o.y0)} stroke="var(--ink)" strokeWidth={sw} />
          ) : (
            <circle cx={o.x1 - fs * 0.8} cy={Y(o.y0 + 1000)} r={fs * 0.18} fill="var(--ink)" />
          )}
        </g>
      ))}
      {e.sides.map((r, i) => (
        <rect key={i} {...rect(r)} fill={`url(#${hatch})`} stroke="var(--ink-soft)" strokeWidth={sw} />
      ))}
      {e.fillers.map((f, i) => (
        <rect key={i} {...rect(f)} fill={`url(#${hatch})`} stroke="var(--cut)" strokeWidth={sw} strokeDasharray={`${fs * 0.3} ${fs * 0.2}`}>
          <title>{`Dolgu ${formatMm(f.width)} mm`}</title>
        </rect>
      ))}
      {e.cabinets.map((c) => {
        const handleY = c.row === 'upper' ? c.carcassY0 + fs * 1.2 : c.y1 - fs * 1.2
        return (
          <g key={c.placementId}>
            <title>{c.label}</title>
            {c.carcassY0 > c.y0 && <rect {...rect({ ...c, x0: c.x0 + 10, x1: c.x1 - 10, y1: c.carcassY0 })} fill="#5d6166" stroke="var(--ink)" strokeWidth={sw} />}
            <rect {...rect({ ...c, y0: c.carcassY0 })} fill={c.carcass.hex} stroke="var(--ink)" strokeWidth={sw * 1.2} />
            {c.parts.map((r, i) => (
              <rect key={i} {...rect(r)} fill={c.carcass.hex} stroke="var(--ink-soft)" strokeWidth={sw * 0.8} />
            ))}
            {c.doors.map((d, i) => {
              const cx = (d.x0 + d.x1) / 2
              if (d.kind === 'oven') {
                const H = d.y1 - d.y0
                return (
                  <g key={i}>
                    <title>Ankastre fırın</title>
                    <rect {...rect(d)} fill="#3a3e42" stroke="var(--ink)" strokeWidth={sw} />
                    <rect {...rect({ ...d, y1: d.y1 - H * 0.04, y0: d.y1 - H * 0.2 })} fill="#55595d" />
                    <rect {...rect({ x0: d.x0 + 50, x1: d.x1 - 50, y0: d.y0 + H * 0.1, y1: d.y1 - H * 0.3 })} fill="#24272a" stroke="#6b6f73" strokeWidth={sw} />
                    <line x1={d.x0 + 70} x2={d.x1 - 70} y1={Y(d.y1 - H * 0.25)} y2={Y(d.y1 - H * 0.25)} stroke="#b9bdc1" strokeWidth={sw * 4} strokeLinecap="round" />
                  </g>
                )
              }
              const hy = d.kind === 'drawer' ? d.y1 - Math.min(fs, (d.y1 - d.y0) / 2) : Math.min(Math.max(handleY, d.y0 + fs), d.y1 - fs)
              return (
                <g key={i}>
                  <rect {...rect(d)} fill={c.door.hex} stroke="var(--ink)" strokeWidth={sw} />
                  <line x1={cx - HANDLE / 2} x2={cx + HANDLE / 2} y1={Y(hy)} y2={Y(hy)} stroke="#8b8f93" strokeWidth={sw * 4} strokeLinecap="round" />
                </g>
              )
            })}
            <text
              x={(c.x0 + c.x1) / 2}
              y={Y((c.carcassY0 + c.y1) / 2)}
              fontSize={fs * 0.7}
              textAnchor="middle"
              dominantBaseline="central"
              fill="var(--ink)"
              stroke="var(--panel)"
              strokeWidth={fs * 0.12}
              paintOrder="stroke"
              fontWeight={600}
            >
              {c.label.length * fs * 0.38 < c.x1 - c.x0 ? c.label : ''}
            </text>
          </g>
        )
      })}
      {e.countertops.map((c, i) => (
        <rect key={i} {...rect(c)} fill={tc.hex} stroke="var(--ink)" strokeWidth={sw} />
      ))}
      {e.appliances.map((a) => (
        <ApplianceFront key={a.id} a={a} Y={Y} sw={sw} fs={fs} />
      ))}
      <line x1={0} y1={H} x2={e.length} y2={H} stroke="var(--ink)" strokeWidth={sw * 3} />
      <g fontFamily="var(--font-num)" fontWeight={700} fontSize={fs} textAnchor="middle" fill="var(--ink)">
        {e.chains
          .filter((c) => c.row === 'base')
          .map((c) => (
            <g key="b">{chain(c.ticks, H + fs * 1.2, fs * 1.25)}</g>
          ))}
        {e.chains
          .filter((c) => c.row === 'upper')
          .map((c) => (
            <g key="u">{chain(c.ticks, -fs * 1.2, -fs * 0.5)}</g>
          ))}
        <text x={e.length / 2} y={H + fs * 3.3} fontSize={fs * 0.85} fill="var(--ink-soft)">
          {`Duvar ${e.wallIndex + 1}: ${formatMm(e.length)} mm`}
        </text>
        <line x1={-fs * 1.4} y1={Y(vTicks[0])} x2={-fs * 1.4} y2={Y(vTicks[vTicks.length - 1])} stroke="var(--ink)" strokeWidth={sw} />
        {vTicks.map((t) => (
          <line key={t} x1={-fs * 1.65} y1={Y(t) + fs * 0.25} x2={-fs * 1.15} y2={Y(t) - fs * 0.25} stroke="var(--ink)" strokeWidth={sw * 1.6} />
        ))}
        {vTicks.slice(1).map((t, i) => {
          const h = t - vTicks[i]
          const cy = Y((t + vTicks[i]) / 2)
          return h >= fs * 1.6 ? (
            <text key={t} x={-fs * 1.9} y={cy} transform={`rotate(-90 ${-fs * 1.9} ${cy})`}>
              {formatMm(h)}
            </text>
          ) : null
        })}
      </g>
    </svg>
  )
}

/** Cihazın önden görünüşü: tanınır olacak kadar ayrıntı. */
function ApplianceFront({ a, Y, sw, fs }: { a: ElevAppliance; Y: (y: number) => number; sw: number; fs: number }) {
  const W = a.x1 - a.x0
  const H = a.y1 - a.y0
  const r = (x0: number, x1: number, y0: number, y1: number) => ({ x: a.x0 + x0, y: Y(a.y0 + y1), width: x1 - x0, height: y1 - y0 })
  const line = { stroke: 'var(--ink)', strokeWidth: sw }
  const steel = '#8b8f93'
  const label = (
    <text
      x={a.x0 + W / 2}
      y={Y(a.y0 + H * 0.5)}
      fontSize={fs * 0.6}
      textAnchor="middle"
      dominantBaseline="central"
      fill="var(--ink)"
      stroke="var(--panel)"
      strokeWidth={fs * 0.1}
      paintOrder="stroke"
      fontWeight={600}
    >
      {a.label.length * fs * 0.32 < W ? a.label : ''}
    </text>
  )
  switch (a.kind) {
    case 'fridge': {
      const split = H * 0.36
      return (
        <g>
          <rect {...r(0, W, 0, H)} fill={a.color} {...line} />
          <line x1={a.x0} x2={a.x1} y1={Y(a.y0 + split)} y2={Y(a.y0 + split)} {...line} />
          <rect {...r(W - 60, W - 45, split + 80, split + 480)} fill={steel} />
          <rect {...r(W - 60, W - 45, split - 330, split - 80)} fill={steel} />
          {label}
        </g>
      )
    }
    case 'dishwasher':
    case 'washer':
      return (
        <g>
          <rect {...r(0, W, 0, H)} fill={a.color} {...line} />
          <rect {...r(0, W, H - 110, H)} fill={a.kind === 'washer' ? '#dfe2e4' : '#3a3e42'} {...line} />
          {a.kind === 'washer' ? (
            <circle cx={a.x0 + W / 2} cy={Y(a.y0 + H * 0.22 + 165)} r={165} fill="#4a5258" {...line} />
          ) : (
            <rect {...r(W / 2 - 150, W / 2 + 150, H - 150, H - 135)} fill={steel} />
          )}
          {a.kind === 'dishwasher' && label}
        </g>
      )
    case 'cooker':
      return (
        <g>
          <rect {...r(0, W, 0, H)} fill={a.color} {...line} />
          <rect {...r(60, W - 60, H * 0.25, H * 0.68)} fill="#33383c" {...line} />
          <rect {...r(70, W - 70, H * 0.72, H * 0.72 + 12)} fill={steel} />
          <rect {...r(0, W, H - 6, H)} fill="#1d1f21" />
        </g>
      )
    case 'hood':
      return (
        <g>
          <polygon
            points={[
              [a.x0, Y(a.y0)],
              [a.x1, Y(a.y0)],
              [a.x0 + W * 0.7, Y(a.y0 + 120)],
              [a.x0 + W * 0.3, Y(a.y0 + 120)],
            ]
              .map((q) => q.join(','))
              .join(' ')}
            fill={a.color}
            {...line}
          />
          <rect {...r(W * 0.3, W * 0.7, 120, H)} fill={a.color} {...line} />
        </g>
      )
    case 'sink':
      // Önden yalnız batarya görünür.
      return (
        <g fill={steel}>
          <rect {...r(W * 0.62 - 50, W * 0.62 - 20, 0, 300)} />
          <rect {...r(W * 0.62 - 180, W * 0.62 - 20, 270, 300)} />
        </g>
      )
    case 'cooktop':
      return <rect {...r(0, W, 0, 6)} fill="#1d1f21" />
  }
}
