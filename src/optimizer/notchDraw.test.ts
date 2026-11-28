import { expect, test } from 'vitest'
import { placementNotchRects } from './notchDraw'
import type { Piece, Placement } from './types'

const piece: Piece = { id: 'a', label: '1', length: 564, width: 320, grainLocked: false, notches: [{ u0: 464, u1: 564, v0: 212, v1: 320 }] }

test('döndürülmemiş', () => {
  const p: Placement = { x: 10, y: 10, w: 564, h: 320, pieceId: 'a', label: '1', rotated: false }
  expect(placementNotchRects(p, piece)).toEqual([{ x: 474, y: 222, w: 100, h: 108 }])
})

test('döndürülmüş', () => {
  const p: Placement = { x: 10, y: 10, w: 320, h: 564, pieceId: 'a', label: '1', rotated: true }
  expect(placementNotchRects(p, piece)).toEqual([{ x: 222, y: 474, w: 108, h: 100 }])
})

test('kertiksiz parça', () => {
  const p: Placement = { x: 0, y: 0, w: 1, h: 1, pieceId: 'a', label: '1', rotated: false }
  expect(placementNotchRects(p, { ...piece, notches: undefined })).toEqual([])
})
