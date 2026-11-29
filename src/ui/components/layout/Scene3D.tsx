import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { Prism } from '../../../domain/layout/scene'

interface Props {
  prisms: Prism[]
  fileName: string
}

const UV = 800

/** Ahşap damarı: açık zemin üzerinde boyuna koyu çizgiler; renk malzemeden gelir. */
function grainTexture(): THREE.Texture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, 256, 256)
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 70; i++) {
    const x = rnd() * 256
    const w = 0.6 + rnd() * 2.4
    g.strokeStyle = `rgba(60,35,15,${0.06 + rnd() * 0.16})`
    g.lineWidth = w
    g.beginPath()
    g.moveTo(x, 0)
    for (let y = 0; y <= 256; y += 16) g.lineTo(x + Math.sin(y / 40 + i) * 3, y)
    g.stroke()
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = THREE.RepeatWrapping
  t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** Plan çokgeninden dik prizma geometrisi (plan x → X, plan y → Z, yükseklik → Y). */
function prismGeometry(p: Prism): THREE.BufferGeometry {
  const pos: number[] = []
  const nor: number[] = []
  const uv: number[] = []
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, n: THREE.Vector3, ua: number[], ub: number[], uc: number[]) => {
    const face = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a))
    const [B, C, ubb, ucc] = face.dot(n) >= 0 ? [b, c, ub, uc] : [c, b, uc, ub]
    for (const v of [a, B, C]) pos.push(v.x, v.y, v.z)
    for (let i = 0; i < 3; i++) nor.push(n.x, n.y, n.z)
    uv.push(...ua, ...ubb, ...ucc)
  }
  const poly = p.poly
  const cx = poly.reduce((s, v) => s + v.x, 0) / poly.length
  const cz = poly.reduce((s, v) => s + v.y, 0) / poly.length
  let along = 0
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    if (len < 1e-6) continue
    const n = new THREE.Vector3(b.y - a.y, 0, -(b.x - a.x)).normalize()
    // Normal dışa baksın (dışbükey çokgende ağırlık merkezinden uzağa); içbükey zeminde yan yüz önemsiz.
    if (n.x * ((a.x + b.x) / 2 - cx) + n.z * ((a.y + b.y) / 2 - cz) < 0) n.negate()
    const A = new THREE.Vector3(a.x, p.y0, a.y)
    const B = new THREE.Vector3(b.x, p.y0, b.y)
    const C = new THREE.Vector3(b.x, p.y1, b.y)
    const D = new THREE.Vector3(a.x, p.y1, a.y)
    const u0 = along / UV
    const u1 = (along + len) / UV
    tri(A, B, C, n, [u0, p.y0 / UV], [u1, p.y0 / UV], [u1, p.y1 / UV])
    tri(A, C, D, n, [u0, p.y0 / UV], [u1, p.y1 / UV], [u0, p.y1 / UV])
    along += len
  }
  const contour = poly.map((v) => new THREE.Vector2(v.x, v.y))
  const faces = THREE.ShapeUtils.triangulateShape(contour, [])
  for (const [y, ny] of [
    [p.y1, 1],
    [p.y0, -1],
  ]) {
    const n = new THREE.Vector3(0, ny, 0)
    for (const [i, j, k] of faces) {
      const v = (q: number) => new THREE.Vector3(poly[q].x, y, poly[q].y)
      const t = (q: number) => [poly[q].x / UV, poly[q].y / UV]
      tri(v(i), v(j), v(k), n, t(i), t(j), t(k))
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  return g
}

interface Ctx {
  renderer: THREE.WebGLRenderer
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  controls: OrbitControls
  group: THREE.Group
  sun: THREE.DirectionalLight
  grain: THREE.Texture
  render(): void
  fitted: boolean
}

function disposeGroup(group: THREE.Group) {
  group.traverse((o) => {
    if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) {
      o.geometry.dispose()
      const mats = Array.isArray(o.material) ? o.material : [o.material]
      mats.forEach((m) => m.dispose())
    }
  })
  group.clear()
}

/** Yerleşimin 3B önizlemesi: döndür, kaydır, yakınlaştır; dışarıda kalan duvarlar gizlenir. */
export default function Scene3D({ prisms, fileName }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const ctx = useRef<Ctx | null>(null)

  useEffect(() => {
    const el = host.current
    if (!el) return
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    el.appendChild(renderer.domElement)
    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#eef0ee')
    const camera = new THREE.PerspectiveCamera(45, 1, 10, 200000)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.maxPolarAngle = Math.PI * 0.495
    scene.add(new THREE.HemisphereLight('#ffffff', '#b9b2a6', 1.6))
    const sun = new THREE.DirectionalLight('#ffffff', 1.6)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.bias = -0.0005
    scene.add(sun, sun.target)
    const group = new THREE.Group()
    scene.add(group)
    const render = () => {
      // Kamera bir duvarın dış tarafındaysa o duvar görüşü kapatmasın.
      const cam = camera.position
      group.children.forEach((o) => {
        const w = o.userData.wall as Prism['wall'] | undefined
        if (w) o.visible = (cam.x - w.a.x) * w.normal.x + (cam.z - w.a.y) * w.normal.y >= 0
      })
      renderer.render(scene, camera)
    }
    controls.addEventListener('change', render)
    const resize = () => {
      const w = el.clientWidth
      const h = el.clientHeight
      renderer.setSize(w, h)
      camera.aspect = w / Math.max(1, h)
      camera.updateProjectionMatrix()
      render()
    }
    const ro = new ResizeObserver(resize)
    ro.observe(el)
    ctx.current = { renderer, scene, camera, controls, group, sun, grain: grainTexture(), render, fitted: false }
    resize()
    return () => {
      ro.disconnect()
      controls.dispose()
      disposeGroup(group)
      ctx.current?.grain.dispose()
      renderer.dispose()
      renderer.domElement.remove()
      ctx.current = null
    }
  }, [])

  useEffect(() => {
    const c = ctx.current
    if (!c) return
    disposeGroup(c.group)
    const edgeMat = new THREE.LineBasicMaterial({ color: '#2a2d30', transparent: true, opacity: 0.35 })
    for (const p of prisms) {
      const geo = prismGeometry(p)
      const shiny = p.kind === 'handle' || p.kind === 'metal'
      const mat = new THREE.MeshStandardMaterial({
        color: p.color,
        roughness: shiny ? 0.35 : p.kind === 'glass' ? 0.15 : p.kind === 'countertop' || p.kind === 'appliance' ? 0.45 : 0.8,
        metalness: shiny ? 0.6 : 0,
        map: p.grain ? c.grain : null,
      })
      const mesh = new THREE.Mesh(geo, mat)
      mesh.castShadow = p.kind !== 'floor' && p.kind !== 'wall'
      mesh.receiveShadow = true
      if (p.wall) mesh.userData.wall = p.wall
      c.group.add(mesh)
      if (p.kind === 'door' || p.kind === 'carcass' || p.kind === 'countertop' || p.kind === 'appliance') {
        const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), edgeMat.clone())
        c.group.add(edges)
      }
    }
    edgeMat.dispose()
    const box = new THREE.Box3().setFromObject(c.group)
    if (!box.isEmpty()) {
      const center = box.getCenter(new THREE.Vector3())
      const size = box.getSize(new THREE.Vector3())
      const r = Math.max(size.x, size.z, 2000)
      c.sun.position.set(center.x - r * 0.4, r * 1.6, center.z + r * 0.9)
      c.sun.target.position.copy(center)
      const sc = c.sun.shadow.camera
      sc.left = -r
      sc.right = r
      sc.top = r
      sc.bottom = -r
      sc.near = 10
      sc.far = r * 5
      sc.updateProjectionMatrix()
      if (!c.fitted) {
        fitCamera(c, box)
        c.fitted = true
      }
    }
    c.render()
  }, [prisms])

  const resetCamera = () => {
    const c = ctx.current
    if (!c) return
    fitCamera(c, new THREE.Box3().setFromObject(c.group))
    c.render()
  }

  const savePng = () => {
    const c = ctx.current
    if (!c) return
    c.render()
    c.renderer.domElement.toBlob((blob) => {
      if (!blob) return
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `${fileName.replace(/[\\/:*?"<>|]/g, '_') || 'yerlesim'}-3B.png`
      document.body.appendChild(a)
      a.click()
      setTimeout(() => {
        URL.revokeObjectURL(a.href)
        a.remove()
      }, 1000)
    }, 'image/png')
  }

  return (
    <>
      <div className="scene3d" ref={host} />
      <div className="actions no-print" style={{ marginTop: 10 }}>
        <button type="button" className="btn" onClick={savePng}>
          Görüntüyü kaydet (PNG)
        </button>
        <button type="button" className="btn" onClick={resetCamera}>
          Kamerayı sıfırla
        </button>
      </div>
      <p className="muted">Döndürmek için sürükleyin; kaydırmak için iki parmak ya da sağ tık; yakınlaştırmak için iki parmak ya da tekerlek. Kameranın arkasında kalan duvarlar gizlenir.</p>
    </>
  )
}

function fitCamera(c: Ctx, box: THREE.Box3) {
  if (box.isEmpty()) return
  const center = box.getCenter(new THREE.Vector3())
  const size = box.getSize(new THREE.Vector3())
  const r = Math.max(size.x, size.z, 2000)
  // Odanın ön tarafından (plan y yönünde), hafif yukarıdan ve yandan.
  c.camera.position.set(center.x + r * 0.35, center.y + r * 0.75, center.z + r * 1.25)
  c.controls.target.set(center.x, Math.min(center.y, 900), center.z)
  c.controls.update()
}
