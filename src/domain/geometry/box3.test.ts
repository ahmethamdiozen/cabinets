import { expect, test } from 'vitest'
import { intersectBox, range } from './box3'

const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => ({ x0, x1, y0, y1, z0, z1 })

test('yalnız yüzü değen kutular kesişmez', () => {
  expect(intersectBox(box(0, 10, 0, 10, 0, 10), box(10, 20, 0, 10, 0, 10))).toBeNull()
  expect(intersectBox(box(0, 10, 0, 10, 0, 10), box(0, 10, 10, 20, 0, 10))).toBeNull()
})

test('örtüşen kutuların kesişimi', () => {
  expect(intersectBox(box(0, 10, 0, 10, 0, 10), box(5, 20, -5, 3, 2, 4))).toEqual(box(5, 10, 0, 3, 2, 4))
})

test('range', () => {
  expect(range(box(1, 2, 3, 4, 5, 6), 'y')).toEqual([3, 4])
})
