import { expect, test } from 'vitest'
import { newAppliance } from './appliances'
import { findConflicts } from './conflicts'
import { wallRuns } from './runs'
import { placedCabinets } from './placement'
import { mod, pl, project } from './testUtils'

const run = (p: ReturnType<typeof project>) => findConflicts(p.layout!, placedCabinets(p)).map((c) => c.message)

test('üst üste binen alt dolaplar', () => {
  const a = mod('kitchenBase', { name: 'A' })
  const b = mod('kitchenBase', { name: 'B' })
  expect(run(project([a, b], [pl(a, 0, 0), pl(b, 300, 0)]))).toEqual(['A ile B üst üste biniyor'])
})

test('yan yana değen dolaplar ve aynı yerdeki alt + üst dolap çakışmaz', () => {
  const a = mod('kitchenBase')
  const b = mod('kitchenBase')
  const u = mod('kitchenWall')
  expect(run(project([a, b, u], [pl(a, 0, 0), pl(b, 600, 0), pl(u, 0, 0)]))).toEqual([])
})

test('pencereye denk gelen üst dolap uyarı verir, alt dolap vermez', () => {
  const a = mod('kitchenBase', { name: 'Alt' })
  const u = mod('kitchenWall', { name: 'Üst' })
  const p = project([a, u], [pl(a, 1200, 0), pl(u, 1200, 0)])
  p.layout!.walls[0].openings.push({ id: 'w', kind: 'window', offset: 1000, width: 1200, height: 1200, sill: 950 })
  expect(run(p)).toEqual(['Üst, pencereyi kapatıyor (Duvar 1)'])
})

test('duvar ucundan ve odadan taşma, tavana sığmama', () => {
  const a = mod('kitchenBase', { name: 'A' })
  const t = mod('tall', { name: 'Boy' })
  const msgs = run(project([a, t], [pl(a, 2700, 0), pl(t, 3000, 1000, 90, { elevation: 600 })]))
  expect(msgs).toContain('A duvarın ucundan taşıyor (Duvar 1)')
  expect(msgs).toContain('A odanın dışına taşıyor')
  expect(msgs).toContain('Boy tavana sığmıyor (2700 > 2600 mm)')
})

test('adetli modülde hangi adet olduğu yazılır', () => {
  const a = mod('kitchenBase', { name: 'A', quantity: 2 })
  expect(run(project([a], [pl(a, 0, 0), pl(a, 100, 0, 0, { instance: 1 })]))).toEqual(['A #1 ile A #2 üst üste biniyor'])
})

test('tezgah üstü cihaz: dolapla çakışmaz, tezgah yoksa uyarı', () => {
  const a = mod('kitchenBase', { name: 'A' })
  const p = project([a], [pl(a, 0, 0)])
  p.layout!.appliances = [newAppliance('sink', p.layout!, { x: 0, y: 0, rotation: 0 }, 's'), newAppliance('cooktop', p.layout!, { x: 1500, y: 0, rotation: 0 }, 'c')]
  const placed = placedCabinets(p)
  const msgs = findConflicts(p.layout!, placed, wallRuns(p.layout!, placed).countertops).map((c) => c.message)
  expect(msgs).toEqual(['Ankastre ocak bir tezgahın üstünde değil'])
})
