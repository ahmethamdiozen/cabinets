import type { Piece, Placement, Rect } from './types'

/** Parçanın kertiklerini plaka koordinatına çevirir (döndürülmüşse boy/en yer değiştirir). */
export function placementNotchRects(p: Placement, piece: Piece): Rect[] {
  return (piece.notches ?? []).map((n) =>
    p.rotated
      ? { x: p.x + n.v0, y: p.y + n.u0, w: n.v1 - n.v0, h: n.u1 - n.u0 }
      : { x: p.x + n.u0, y: p.y + n.v0, w: n.u1 - n.u0, h: n.v1 - n.v0 },
  )
}
