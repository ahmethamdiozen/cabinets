/** Kullanıcı girişini mm olarak okur. "3,2" ve "3.2" kabul edilir; boş, eksi veya bozuk girişte null. */
export function parseMm(input: string): number | null {
  const s = input.trim().replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(s)) return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

export function round1(n: number): number {
  return Math.round((n + Number.EPSILON) * 10) / 10
}

/** Ekranda gösterim: en fazla bir ondalık, virgül ayırıcı. */
export function formatMm(n: number): string {
  return String(round1(n)).replace('.', ',')
}
