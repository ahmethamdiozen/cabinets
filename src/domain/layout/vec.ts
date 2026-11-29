/** Plan koordinatı (mm): x sağa, y aşağı (SVG ile aynı). Pozitif açı saat yönü = sağa dönüş. */
export interface Vec {
  x: number
  y: number
}

export const v = (x: number, y: number): Vec => ({ x, y })
export const add = (a: Vec, b: Vec): Vec => ({ x: a.x + b.x, y: a.y + b.y })
export const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y })
export const mul = (a: Vec, k: number): Vec => ({ x: a.x * k + 0, y: a.y * k + 0 })
export const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y
export const cross = (a: Vec, b: Vec) => a.x * b.y - a.y * b.x
export const len = (a: Vec) => Math.hypot(a.x, a.y)
export const dist = (a: Vec, b: Vec) => len(sub(a, b))

export const rad = (deg: number) => (deg * Math.PI) / 180
export const deg = (r: number) => (r * 180) / Math.PI
/** Yön vektörü: açı derece. */
export const dirOf = (angle: number): Vec => {
  const r = rad(angle)
  // 90'ın katlarında tam değer: kayan nokta gürültüsü ölçülere yansımasın.
  const c = Math.round(Math.cos(r) * 1e12) / 1e12
  const s = Math.round(Math.sin(r) * 1e12) / 1e12
  return { x: c, y: s }
}
/** Saat yönünde 90° döndür (y aşağı koordinatta "sağ"). */
export const rightOf = (a: Vec): Vec => ({ x: -a.y + 0, y: a.x + 0 })

/** Açıyı (-180, 180] aralığına getirir. */
export function normAngle(a: number): number {
  let r = a % 360
  if (r <= -180) r += 360
  if (r > 180) r -= 360
  return r
}

/** Açı farkı (derece, 0..180). */
export const angleDiff = (a: number, b: number) => Math.abs(normAngle(a - b))

/** Kayan nokta gürültüsünü temizler (0,001 mm). */
export const clean = (n: number) => Math.round(n * 1000) / 1000
