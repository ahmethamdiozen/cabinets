import { useCallback, useEffect, useRef, useState, type PointerEvent as RPointerEvent, type RefObject } from 'react'

export interface ViewBox {
  x: number
  y: number
  w: number
  h: number
}

interface Pt {
  x: number
  y: number
}

const MIN_W = 300
const MAX_W = 60000

/** Ekran noktasını verilen SVG dönüşümüyle mm'ye çevirir. */
export function clientToSvg(svg: SVGSVGElement, e: { clientX: number; clientY: number }, inv?: DOMMatrix): Pt {
  const m = inv ?? svg.getScreenCTM()?.inverse()
  if (!m) return { x: 0, y: 0 }
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m)
  return { x: p.x, y: p.y }
}

function zoomAround(vb: ViewBox, p: Pt, k: number): ViewBox {
  const w = Math.min(MAX_W, Math.max(MIN_W, vb.w * k))
  const kk = w / vb.w
  return { x: p.x - (p.x - vb.x) * kk, y: p.y - (p.y - vb.y) * kk, w, h: vb.h * kk }
}

/**
 * SVG planında kaydırma (tek parmak / fare, boş alanda) ve yakınlaştırma (iki parmak, tekerlek, düğmeler).
 * Boş alandaki dokunuşlar burada, dolap/köşe sürüklemesi bileşende yakalanır.
 */
export function usePanZoom(svgRef: RefObject<SVGSVGElement | null>, fit: ViewBox) {
  const [vb, setVb] = useState<ViewBox>(fit)
  const vbRef = useRef(vb)
  useEffect(() => {
    vbRef.current = vb
  }, [vb])
  const pointers = useRef(new Map<number, Pt>())
  const gesture = useRef<{ vb: ViewBox; inv: DOMMatrix; pts: Map<number, Pt>; moved: boolean } | null>(null)

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const p = clientToSvg(svg, e)
      setVb((v) => zoomAround(v, p, Math.exp(e.deltaY * 0.0015)))
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
  }, [svgRef])

  const start = (current: ViewBox) => {
    const svg = svgRef.current
    const inv = svg?.getScreenCTM()?.inverse()
    if (!svg || !inv) return
    gesture.current = { vb: current, inv, pts: new Map(pointers.current), moved: false }
  }

  const onPointerDown = (e: RPointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    start(vb)
  }

  /** true: hareket bir kaydırma/yakınlaştırmaydı (dokunuş sayılmaz). */
  const onPointerMove = (e: RPointerEvent<SVGSVGElement>) => {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const g = gesture.current
    const svg = svgRef.current
    if (!g || !svg) return
    const ids = [...g.pts.keys()].filter((id) => pointers.current.has(id))
    if (ids.length === 1) {
      const s0 = g.pts.get(ids[0])!
      const s1 = pointers.current.get(ids[0])!
      if (!g.moved && Math.hypot(s1.x - s0.x, s1.y - s0.y) < 6) return
      g.moved = true
      const a = clientToSvg(svg, { clientX: s0.x, clientY: s0.y }, g.inv)
      const b = clientToSvg(svg, { clientX: s1.x, clientY: s1.y }, g.inv)
      setVb({ ...g.vb, x: g.vb.x - (b.x - a.x), y: g.vb.y - (b.y - a.y) })
    } else if (ids.length >= 2) {
      g.moved = true
      const [i, j] = ids
      const a0 = g.pts.get(i)!
      const b0 = g.pts.get(j)!
      const a1 = pointers.current.get(i)!
      const b1 = pointers.current.get(j)!
      const d0 = Math.hypot(a0.x - b0.x, a0.y - b0.y)
      const d1 = Math.hypot(a1.x - b1.x, a1.y - b1.y)
      if (d0 < 1 || d1 < 1) return
      const k0 = d0 / d1
      const w = Math.min(MAX_W, Math.max(MIN_W, g.vb.w * k0))
      const k = w / g.vb.w
      const m0 = clientToSvg(svg, { clientX: (a0.x + b0.x) / 2, clientY: (a0.y + b0.y) / 2 }, g.inv)
      const mNow = clientToSvg(svg, { clientX: (a1.x + b1.x) / 2, clientY: (a1.y + b1.y) / 2 }, g.inv)
      setVb({ x: m0.x - (mNow.x - g.vb.x) * k, y: m0.y - (mNow.y - g.vb.y) * k, w, h: g.vb.h * k })
    }
  }

  const onPointerUp = (e: RPointerEvent<SVGSVGElement>): boolean => {
    const moved = gesture.current?.moved ?? false
    pointers.current.delete(e.pointerId)
    // Kalan parmak varsa onunla yeni bir kaydırma başlar.
    if (pointers.current.size > 0) start(vbRef.current)
    else gesture.current = null
    return moved
  }

  const zoom = useCallback(
    (k: number) => setVb((v) => zoomAround(v, { x: v.x + v.w / 2, y: v.y + v.h / 2 }, k)),
    [],
  )
  const reset = useCallback(() => setVb(fit), [fit])

  return { vb, onPointerDown, onPointerMove, onPointerUp, zoom, reset }
}
