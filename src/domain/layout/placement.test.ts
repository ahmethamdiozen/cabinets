import { describe, expect, test } from 'vitest'
import { DEFAULT_SETTINGS as s } from '../settings'
import type { Wall } from '../types'
import { newAppliance } from './appliances'
import { applianceSpot, attachedWall, cabinetDims, firstFreeSpot, footprint, instancesOf, livePlacements, placedCabinets, reanchor, removePose, snapPlacement, updatePose } from './placement'
import { newWall, wallSegments } from './room'
import { mod, pl, project } from './testUtils'

const base = mod('kitchenBase')
const dims = cabinetDims(base, s)
const segs = wallSegments(project([], []).layout!.walls)

describe('dolap ölçüsü ve plan köşeleri', () => {
  test('alt dolap: derinlik = gövde + arkalık + bini kapak', () => {
    expect(dims).toEqual({ width: 600, depth: 586, height: 820, carcassDepth: 568, front: 18 })
  })
  test('gömme kapakta kapak öne çıkmaz', () => {
    expect(cabinetDims(mod('custom', { door: { kind: 'inset' } }), s).front).toBe(0)
  })
  test('90° dönük dolabın köşeleri', () => {
    expect(footprint({ x: 3000, y: 0, rotation: 90 }, dims)).toEqual([
      { x: 3000, y: 0 },
      { x: 3000, y: 600 },
      { x: 2414, y: 600 },
      { x: 2414, y: 0 },
    ])
  })
})

describe('mıknatıslı yaslama', () => {
  test('duvara 100 mm uzak bırakılan dolap sırtını yaslar', () => {
    const r = snapPlacement({ x: 1000, y: 100 + 293 }, 37, dims, segs, [])
    expect(r).toEqual({ x: 700, y: 0, rotation: 0, wallIndex: 0 })
  })
  test('köşeye 30 mm kala köşeye yapışır', () => {
    expect(snapPlacement({ x: 330, y: 300 }, 0, dims, segs, [])).toMatchObject({ x: 0, y: 0, wallIndex: 0 })
  })
  test('komşu dolabın kenarına yapışır', () => {
    const p = project([base], [pl(base, 0, 0)])
    const others = placedCabinets(p)
    expect(snapPlacement({ x: 640 + 300, y: 293 }, 0, dims, segs, others)).toMatchObject({ x: 600, y: 0 })
  })
  test('sağ duvara yaklaşınca döner, önü odaya bakar', () => {
    const r = snapPlacement({ x: 3000 - 250, y: 1300 }, 0, dims, segs, [])
    expect(r).toEqual({ x: 3000, y: 1000, rotation: 90, wallIndex: 1 })
  })
  test('duvardan uzakta serbest kalır', () => {
    expect(snapPlacement({ x: 1500, y: 1250 }, 0, dims, segs, [])).toEqual({ x: 1200, y: 957, rotation: 0 })
  })
  test('sola dönen odada da önü içeri bakar', () => {
    const walls: Wall[] = [newWall({ length: 3000, turn: 0 }), newWall({ length: 2500, turn: -90 }), newWall({ length: 3000, turn: -90 }), newWall({ length: 2500, turn: -90 })]
    const ss = wallSegments(walls)
    const r = snapPlacement({ x: 300, y: -293 }, 0, dims, ss, [])
    expect(r).toEqual({ x: 600, y: 0, rotation: 180, wallIndex: 0 })
    expect(attachedWall(ss, r, 600)).toMatchObject({ u0: 0, u1: 600 })
  })
})

describe('adetler ve duvar değişimi', () => {
  test('her adet ayrı; silinen adet yerleşimden düşer', () => {
    const m = mod('kitchenBase', { quantity: 3 })
    const p = project([m], [pl(m, 0, 0), pl(m, 600, 0, 0, { instance: 2 })])
    expect(instancesOf(p).map((i) => [i.instance, !!i.placement])).toEqual([
      [0, true],
      [1, false],
      [2, true],
    ])
    const less = { ...p, modules: [{ ...m, quantity: 2 }] }
    expect(livePlacements(less)).toHaveLength(1)
    expect(livePlacements({ ...p, modules: [] })).toHaveLength(0)
  })
  test('duvar uzayınca sağ duvardaki dolap onunla gider', () => {
    const p = project([base], [pl(base, 3000, 1000, 90)])
    const walls = p.layout!.walls.map((w, i) => (i === 0 ? { ...w, length: 3200 } : i === 2 ? { ...w, length: 3200 } : w))
    expect(reanchor(p, walls).placements[0]).toMatchObject({ x: 3200, y: 1000, rotation: 90 })
  })
  test('ilk boş yer: dolu yerin yanı', () => {
    const p = project([base, mod('kitchenBase')], [pl(base, 0, 0)])
    expect(firstFreeSpot(p, cabinetDims(p.modules[1], s), 0, 820)).toMatchObject({ x: 600, y: 0, rotation: 0 })
  })
  test('üst dolap için alttaki dolap yer kaplamaz', () => {
    const wall = mod('kitchenWall')
    const p = project([base, wall], [pl(base, 0, 0)])
    expect(firstFreeSpot(p, cabinetDims(wall, s), 1450, 700)).toMatchObject({ x: 0, y: 0 })
  })
})

describe('cihazlar', () => {
  test('cihazlar yerleşmiş öğeler arasında; aynı türden birden çoksa numaralı', () => {
    const p = project([], [])
    p.layout!.appliances = [
      newAppliance('fridge', p.layout!, { x: 0, y: 0, rotation: 0 }, 'a'),
      newAppliance('sink', p.layout!, { x: 600, y: 0, rotation: 0 }, 'b'),
      newAppliance('sink', p.layout!, { x: 1400, y: 0, rotation: 0 }, 'c'),
    ]
    const placed = placedCabinets(p)
    expect(placed.map((x) => [x.label, x.tier, x.placement.elevation])).toEqual([
      ['Buzdolabı', 'tall', 0],
      ['Eviye 1', 'counter', 860],
      ['Eviye 2', 'counter', 860],
    ])
  })
  test('updatePose / removePose doğru listeye uygulanır', () => {
    const m = mod('kitchenBase')
    const p = project([m], [pl(m, 0, 0, 0, { id: 'k' })])
    p.layout!.appliances = [newAppliance('fridge', p.layout!, { x: 0, y: 0, rotation: 0 }, 'a')]
    const l = updatePose(updatePose(p.layout!, 'a', { x: 900, width: 700 }), 'k', { x: 50, width: 1 })
    expect(l.appliances![0]).toMatchObject({ x: 900, width: 700 })
    expect(l.placements[0]).toMatchObject({ x: 50 })
    expect(l.placements[0]).not.toHaveProperty('width')
    expect(removePose(l, 'a').appliances).toEqual([])
  })
  test('duvar değişince yaslı cihaz da gider', () => {
    const p = project([], [])
    p.layout!.appliances = [newAppliance('fridge', p.layout!, { x: 3000, y: 1000, rotation: 90 }, 'a')]
    const walls = p.layout!.walls.map((w, i) => (i === 0 || i === 2 ? { ...w, length: 3200 } : w))
    expect(reanchor(p, walls).appliances![0]).toMatchObject({ x: 3200, y: 1000 })
  })
  test('davlumbaz ocağın üstüne ortalanır; ocak yoksa ilk boş yere', () => {
    const p = project([], [])
    const l = p.layout!
    const hood = newAppliance('hood', l, { x: 0, y: 0, rotation: 0 }, 'h')
    expect(applianceSpot(p, hood)).toMatchObject({ x: 0, y: 0, rotation: 0 })
    // Duvar 1'de 1200'den başlayan 580'lik ocak → orta 1490, 600'lük davlumbaz 1190'dan başlar.
    l.appliances = [newAppliance('cooktop', l, { x: 1200, y: 0, rotation: 0 }, 'c')]
    expect(applianceSpot(p, hood)).toMatchObject({ x: 1190, y: 0, rotation: 0, wallIndex: 0 })
    // Duvar ucundaki ocakta davlumbaz duvardan taşmaz.
    l.appliances = [newAppliance('cooktop', l, { x: 2420, y: 0, rotation: 0 }, 'c')]
    expect(applianceSpot(p, hood)).toMatchObject({ x: 2400, y: 0 })
    // Ocağın üstünde zaten davlumbaz varsa ikincisi oraya değil, ocaklı fırının üstüne gider.
    l.appliances = [
      newAppliance('cooktop', l, { x: 1200, y: 0, rotation: 0 }, 'c'),
      newAppliance('hood', l, { x: 1190, y: 0, rotation: 0 }, 'h1'),
      newAppliance('cooker', l, { x: 3000, y: 1000, rotation: 90 }, 'f'),
    ]
    expect(applianceSpot(p, hood)).toMatchObject({ x: 3000, y: 1000, rotation: 90, wallIndex: 1 })
  })
  test('ankastre ocak fırın dolabının üstüne ortalanır', () => {
    const plain = mod('kitchenBase')
    const oven = { ...mod('kitchenBase'), id: 'oven', fronts: [{ id: 'd', kind: 'drawer' as const, height: 110 }, { id: 'o', kind: 'oven' as const }] }
    const p = project([plain, oven], [pl(plain, 0, 0), pl(oven, 1200, 0, 0, { id: 'po' })])
    const top = newAppliance('cooktop', p.layout!, { x: 0, y: 0, rotation: 0 }, 'c')
    // 600'lük dolap 1200'de, 580'lik ocak 1210'dan başlar.
    expect(applianceSpot(p, top)).toMatchObject({ x: 1210, y: 0, rotation: 0 })
  })
})
