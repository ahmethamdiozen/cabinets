import { expect, test } from 'vitest'
import { buildModuleGeometry } from './modules/geometry'
import { createModule } from './modules/presets'
import { DEFAULT_SETTINGS as s } from './settings'
import type { CabinetModule } from './types'
import { projectView, VIEW_LABELS } from './views'

const wall = (over: Partial<CabinetModule> = {}): CabinetModule => ({ ...createModule('kitchenWall'), width: 600, height: 700, depth: 320, ...over })
const notch = (x: number, width: number, y: number, height: number, depth: number) => ({ id: 'n', x, width, y, height, depth })

test('etiketler', () => {
  expect(VIEW_LABELS).toEqual({ front: 'Önden', side: 'Yandan (soldan)', top: 'Üstten', bottom: 'Alttan' })
})

test('önden: yanlar doğru yerde, en uzak arkalık önce', () => {
  const m = { ...createModule('custom'), width: 600, height: 800, depth: 400 }
  const rects = projectView(buildModuleGeometry(m, s), m, s, 'front')
  const sides = rects.filter((r) => r.label.startsWith('Yan'))
  expect(sides.map((r) => [r.x, r.w, r.h]).sort((a, b) => a[0] - b[0])).toEqual([
    [0, 18, 800],
    [582, 18, 800],
  ])
  expect(rects[0].label.startsWith('Arkalık')).toBe(true)
})

test('yandan: kiriş boşluğu üst arkada', () => {
  const m = wall({ notches: [notch(0, 600, 550, 150, 100)] })
  const voids = projectView(buildModuleGeometry(m, s), m, s, 'side').filter((r) => r.kind === 'void')
  expect(voids.map(({ x, y, w, h }) => ({ x, y, w, h }))).toEqual([{ x: 220, y: 0, w: 100, h: 150 }])
})

test('üstten: kolon boşluğu sağda, arka yukarıda', () => {
  const m = wall({ notches: [notch(500, 100, 0, 700, 100)] })
  const [v] = projectView(buildModuleGeometry(m, s), m, s, 'top').filter((r) => r.kind === 'void')
  expect([v.x, v.w, v.h]).toEqual([500, 100, 100])
  expect(v.y).toBe(8) // arkalık payı (D + tb − z1 = 320 + 8 − 320)
})

test('alttan da çizilir ve boşluklar en sonda', () => {
  const m = wall({ notches: [notch(0, 600, 0, 100, 100)] })
  const rects = projectView(buildModuleGeometry(m, s), m, s, 'bottom')
  expect(rects[rects.length - 1].kind).toBe('void')
  expect(rects.some((r) => r.label.startsWith('Taban'))).toBe(true)
})
