import { useMemo, useRef, type PointerEvent as RPointerEvent } from 'react'
import { resolveColors } from '../../../domain/layout/colors'
import { APPLIANCES, COUNTER_INSET } from '../../../domain/layout/appliances'
import { centerOf, frameOf, reanchor, snapPlacement, updatePose, type Placed } from '../../../domain/layout/placement'
import { cornerPoints, moveCorner, wallOutlines, wallSegments, type WallSegment } from '../../../domain/layout/room'
import type { Countertop } from '../../../domain/layout/runs'
import { add, cross, mul, sub, type Vec } from '../../../domain/layout/vec'
import { formatMm } from '../../../domain/number'
import type { Layout, Project } from '../../../domain/types'
import { clientToSvg, usePanZoom, type ViewBox } from '../../hooks/usePanZoom'

export type LayoutChange = (fn: (l: Layout) => Layout, final: boolean) => void

interface Props {
  project: Project & { layout: Layout }
  placed: Placed[]
  conflictIds: Set<string>
  countertops: Countertop[]
  selectedId: string | null
  onSelect(id: string | null): void
  onChange: LayoutChange
  editWalls: boolean
}

const pts = (ps: Vec[]) => ps.map((p) => `${p.x},${p.y}`).join(' ')

function boundsOf(layout: Layout, placed: Placed[]): ViewBox {
  const all = [...wallOutlines(layout.walls).flat(), ...placed.flatMap((p) => p.corners)]
  if (all.length === 0) return { x: -500, y: -500, w: 4000, h: 3000 }
  const xs = all.map((p) => p.x)
  const ys = all.map((p) => p.y)
  const x0 = Math.min(...xs)
  const y0 = Math.min(...ys)
  const w = Math.max(...xs) - x0
  const h = Math.max(...ys) - y0
  const pad = Math.max(w, h) * 0.12 + 200
  return { x: x0 - pad, y: y0 - pad, w: w + 2 * pad, h: h + 2 * pad }
}

/** Duvardaki pencere/kapı: duvarı keser; pencere üç çizgi, kapı açılım yayı. */
function Opening({ seg, o, stroke }: { seg: WallSegment; o: Layout['walls'][number]['openings'][number]; stroke: number }) {
  const t = seg.wall.thickness
  const A = add(seg.a, mul(seg.dir, o.offset))
  const B = add(seg.a, mul(seg.dir, o.offset + o.width))
  const out = (p: Vec, k: number) => sub(p, mul(seg.normal, t * k))
  const cut = <polygon points={pts([A, B, out(B, 1), out(A, 1)])} fill="var(--board)" />
  if (o.kind === 'window')
    return (
      <g stroke="var(--ink)" strokeWidth={stroke}>
        {cut}
        {[0, 0.5, 1].map((k) => (
          <line key={k} x1={out(A, k).x} y1={out(A, k).y} x2={out(B, k).x} y2={out(B, k).y} />
        ))}
      </g>
    )
  const open = add(A, mul(seg.normal, o.width))
  const sweep = cross(seg.dir, seg.normal) > 0 ? 1 : 0
  return (
    <g stroke="var(--ink)" strokeWidth={stroke} fill="none">
      {cut}
      <line x1={A.x} y1={A.y} x2={open.x} y2={open.y} />
      <path d={`M ${B.x} ${B.y} A ${o.width} ${o.width} 0 0 ${sweep} ${open.x} ${open.y}`} strokeDasharray={`${stroke * 4} ${stroke * 3}`} />
    </g>
  )
}

/** Odanın üstten planı: duvarlar, açıklıklar, dolaplar; dolap sürükleme ve köşe düzenleme. */
export function PlanView({ project, placed, conflictIds, countertops, selectedId, onSelect, onChange, editWalls }: Props) {
  const layout = project.layout
  const svgRef = useRef<SVGSVGElement>(null)
  // Sığdırma, ilk açılıştaki odaya göre; sonra kullanıcının yakınlaştırması korunur.
  const fit = useMemo(() => boundsOf(layout, placed), [layout, placed])
  const pz = usePanZoom(svgRef, fit)
  const { vb } = pz
  const segs = useMemo(() => wallSegments(layout.walls), [layout.walls])
  const outlines = useMemo(() => wallOutlines(layout.walls), [layout.walls])
  const corners = useMemo(() => cornerPoints(layout.walls), [layout.walls])
  const fs = Math.max(vb.w, vb.h) / 45
  const stroke = Math.max(vb.w, vb.h) / 900

  const drag = useRef<
    | { kind: 'cabinet'; id: string; offset: Vec; start: Vec; moved: boolean; rotation: number; pointerId: number }
    | { kind: 'corner'; index: number; start: Vec; moved: boolean; pointerId: number }
    | null
  >(null)
  const bgDown = useRef(false)

  const toMm = (e: { clientX: number; clientY: number }) => clientToSvg(svgRef.current!, e)

  const cabinetDown = (e: RPointerEvent, p: Placed) => {
    if (editWalls) return
    e.stopPropagation()
    ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
    const m = toMm(e)
    drag.current = { kind: 'cabinet', id: p.placement.id, offset: sub(m, centerOf(p.placement, p.dims)), start: { x: e.clientX, y: e.clientY }, moved: false, rotation: p.placement.rotation, pointerId: e.pointerId }
    onSelect(p.placement.id)
  }

  const cornerDown = (e: RPointerEvent, index: number) => {
    e.stopPropagation()
    ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
    drag.current = { kind: 'corner', index, start: { x: e.clientX, y: e.clientY }, moved: false, pointerId: e.pointerId }
  }

  const dragFn = (e: RPointerEvent): ((l: Layout) => Layout) | null => {
    const d = drag.current
    if (!d || d.pointerId !== e.pointerId) return null
    if (!d.moved && Math.hypot(e.clientX - d.start.x, e.clientY - d.start.y) < 5) return null
    d.moved = true
    const m = toMm(e)
    if (d.kind === 'corner') {
      const p = { x: Math.round(m.x), y: Math.round(m.y) }
      return (l) => {
        const walls = moveCorner(l.walls, d.index, p)
        return { ...l, walls, ...reanchor({ ...project, layout: l }, walls) }
      }
    }
    const me = placed.find((x) => x.placement.id === d.id)
    if (!me) return null
    const others = placed.filter((x) => x.placement.id !== d.id)
    const s = snapPlacement(sub(m, d.offset), d.rotation, me.dims, segs, others)
    d.rotation = s.rotation
    return (l) => updatePose(l, d.id, { x: s.x, y: s.y, rotation: s.rotation })
  }

  const itemMove = (e: RPointerEvent) => {
    const fn = dragFn(e)
    if (fn) onChange(fn, false)
  }
  const itemUp = (e: RPointerEvent) => {
    const d = drag.current
    if (!d || d.pointerId !== e.pointerId) return
    const fn = d.moved ? dragFn(e) : null
    drag.current = null
    if (fn) onChange(fn, true)
    else if (d.moved) onChange((l) => l, true)
  }

  const ordered = [...placed].sort((a, b) => order(a) - order(b))

  return (
    <div className="plan">
      <svg
        ref={svgRef}
        viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
        role="img"
        aria-label="Odanın üstten planı"
        onPointerDown={(e) => {
          bgDown.current = true
          pz.onPointerDown(e)
        }}
        onPointerMove={pz.onPointerMove}
        onPointerUp={(e) => {
          const moved = pz.onPointerUp(e)
          if (bgDown.current && !moved) onSelect(null)
          bgDown.current = false
        }}
        onPointerCancel={(e) => {
          pz.onPointerUp(e)
          bgDown.current = false
        }}
      >
        {outlines.map((poly, i) => (
          <polygon key={i} points={pts(poly)} fill="var(--wall)" stroke="var(--ink)" strokeWidth={stroke} />
        ))}
        {segs.map((s) => s.wall.openings.map((o) => <Opening key={o.id} seg={s} o={o} stroke={stroke} />))}
        {countertops.map((c, i) => {
          const s = segs[c.wallIndex]
          const a = add(s.a, mul(s.dir, c.u0))
          const b = add(s.a, mul(s.dir, c.u1))
          return (
            <polygon
              key={i}
              points={pts([a, b, add(b, mul(s.normal, c.depth)), add(a, mul(s.normal, c.depth))])}
              fill="none"
              stroke="var(--ink-soft)"
              strokeWidth={stroke}
              strokeDasharray={`${stroke * 6} ${stroke * 4}`}
              pointerEvents="none"
            />
          )
        })}
        {ordered.map((p) => {
          const tier = p.tier
          const sel = p.placement.id === selectedId
          const bad = conflictIds.has(p.placement.id)
          // Alt dolabın adı ön tarafta: üstündeki asma dolabın adıyla çakışmasın.
          const c = tier === 'upper' || tier === 'counter' ? centerOf(p.placement, p.dims) : add(p.corners[0], add(mul(sub(p.corners[1], p.corners[0]), 0.5), mul(sub(p.corners[3], p.corners[0]), 0.72)))
          const fill = p.module ? resolveColors(p.module, layout).door.hex : APPLIANCES[p.appliance!.kind].color
          const name = p.label
          const fits = name.length * fs * 0.42 < Math.min(p.dims.width, p.dims.depth * 2) * 0.95
          return (
            <g
              key={p.placement.id}
              onPointerDown={(e) => cabinetDown(e, p)}
              onPointerMove={itemMove}
              onPointerUp={itemUp}
              onPointerCancel={itemUp}
              style={{ cursor: editWalls ? undefined : 'grab' }}
            >
              <title>{`${name} ${formatMm(p.dims.width)}×${formatMm(p.dims.height)}×${formatMm(p.module?.depth ?? p.dims.depth)}`}</title>
              <polygon
                points={pts(p.corners)}
                fill={tier === 'counter' ? 'transparent' : fill}
                fillOpacity={tier === 'upper' ? 0.35 : 0.9}
                stroke={bad ? 'var(--cut)' : sel ? 'var(--focus)' : 'var(--ink)'}
                strokeWidth={stroke * (sel || bad ? 3 : 1.2)}
                strokeDasharray={tier === 'upper' ? `${stroke * 5} ${stroke * 3}` : undefined}
              />
              {tier !== 'counter' && <line x1={p.corners[2].x} y1={p.corners[2].y} x2={p.corners[3].x} y2={p.corners[3].y} stroke="var(--ink)" strokeWidth={stroke * 3} />}
              {p.appliance && <ApplianceSymbol p={p} stroke={stroke} />}
              {fits && (
                <text x={c.x} y={c.y} fontSize={fs * 0.75} textAnchor="middle" dominantBaseline="central" fill="var(--ink)" stroke="var(--panel)" strokeWidth={fs * 0.12} paintOrder="stroke" fontWeight={600} pointerEvents="none">
                  {name}
                </text>
              )}
            </g>
          )
        })}
        <g fontFamily="var(--font-num)" fontWeight={700} fontSize={fs} textAnchor="middle" dominantBaseline="central" pointerEvents="none">
          {segs.map((s) => {
            const text = `D${s.index + 1} · ${formatMm(s.length)}`
            // Yatay yazı dikey duvarda yanlamasına taşar: yarı genişliği kadar daha dışarı.
            const half = text.length * fs * 0.27
            const off = s.wall.thickness + fs * 0.9 + Math.abs(s.normal.x) * half
            const mid = add(add(s.a, mul(s.dir, s.length / 2)), mul(s.normal, -off))
            return (
              <text key={s.wall.id} x={mid.x} y={mid.y} fill="var(--ink)">
                {text}
              </text>
            )
          })}
        </g>
        {editWalls &&
          corners.map((p, i) =>
            i === 0 ? (
              <rect key={i} x={p.x - fs * 0.45} y={p.y - fs * 0.45} width={fs * 0.9} height={fs * 0.9} fill="var(--ink)" pointerEvents="none" />
            ) : (
              <circle
                key={i}
                cx={p.x}
                cy={p.y}
                r={fs * 0.7}
                fill="var(--tape)"
                stroke="var(--ink)"
                strokeWidth={stroke * 1.5}
                style={{ cursor: 'move' }}
                onPointerDown={(e) => cornerDown(e, i)}
                onPointerMove={itemMove}
                onPointerUp={itemUp}
                onPointerCancel={itemUp}
              >
                <title>{`Köşe ${i + 1}`}</title>
              </circle>
            ),
          )}
      </svg>
      <div className="plan-tools no-print">
        <button type="button" className="btn small" onClick={() => pz.zoom(0.7)} aria-label="Yakınlaştır">
          +
        </button>
        <button type="button" className="btn small" onClick={() => pz.zoom(1 / 0.7)} aria-label="Uzaklaştır">
          −
        </button>
        <button type="button" className="btn small" onClick={pz.reset}>
          Sığdır
        </button>
      </div>
    </div>
  )
}

/** Çizim sırası: alttakiler önce, tezgah üstü cihazlar onların üstünde, üst dolaplar en üstte (kesikli). */
const ORDER = { base: 0, tall: 1, counter: 2, upper: 3 } as const
const order = (p: Placed) => ORDER[p.tier]

/** Cihazın plan simgesi: ocak gözleri, eviye teknesi, çamaşır makinesi kapağı. */
function ApplianceSymbol({ p, stroke }: { p: Placed; stroke: number }) {
  const a = p.appliance!
  const { origin, d, f } = frameOf(p.placement)
  const W = p.dims.width
  const D = p.dims.depth
  // x soldan, w arkadan (duvardan) öne
  const at = (x: number, w: number) => add(origin, add(mul(d, x), mul(f, w)))
  const common = { fill: 'none', stroke: 'var(--ink)', strokeWidth: stroke * 1.2, pointerEvents: 'none' as const }
  const w0 = COUNTER_INSET.back
  const w1 = D - COUNTER_INSET.front
  switch (a.kind) {
    case 'cooktop':
    case 'cooker': {
      const [b0, b1] = a.kind === 'cooktop' ? [w0, w1] : [0, D]
      const r = Math.min(W, b1 - b0) * 0.16
      return (
        <g>
          {a.kind === 'cooktop' && <polygon points={pts([at(0, b0), at(W, b0), at(W, b1), at(0, b1)])} {...common} fill="#1d1f21" fillOpacity={0.85} />}
          {[0.28, 0.72].flatMap((x) =>
            [0.3, 0.7].map((w) => {
              const c = at(W * x, b0 + (b1 - b0) * w)
              return <circle key={`${x}${w}`} cx={c.x} cy={c.y} r={r} {...common} stroke={a.kind === 'cooktop' ? '#c9cbcd' : 'var(--ink)'} />
            }),
          )}
        </g>
      )
    }
    case 'sink': {
      const bowl = [at(40, w0 + 40), at(W * 0.62, w0 + 40), at(W * 0.62, w1 - 40), at(40, w1 - 40)]
      const tap = at(W * 0.62 - 35, w0 + 20)
      return (
        <g>
          <polygon points={pts([at(0, w0), at(W, w0), at(W, w1), at(0, w1)])} {...common} fill="#b9bec2" fillOpacity={0.9} />
          <polygon points={pts(bowl)} {...common} fill="#e9ecee" />
          {[0.7, 0.78, 0.86, 0.94].map((x) => {
            const q0 = at(W * x, w0 + 60)
            const q1 = at(W * x, w1 - 60)
            return <line key={x} x1={q0.x} y1={q0.y} x2={q1.x} y2={q1.y} {...common} strokeWidth={stroke * 0.8} />
          })}
          <circle cx={tap.x} cy={tap.y} r={25} {...common} fill="var(--ink)" />
        </g>
      )
    }
    case 'washer': {
      const c = at(W / 2, D / 2)
      return <circle cx={c.x} cy={c.y} r={Math.min(W, D) * 0.32} {...common} />
    }
    case 'fridge': {
      const q = [at(0, 0), at(W, D), at(W, 0), at(0, D)]
      return (
        <g>
          <line x1={q[0].x} y1={q[0].y} x2={q[1].x} y2={q[1].y} {...common} strokeWidth={stroke * 0.8} />
          <line x1={q[2].x} y1={q[2].y} x2={q[3].x} y2={q[3].y} {...common} strokeWidth={stroke * 0.8} />
        </g>
      )
    }
    default:
      return null
  }
}
