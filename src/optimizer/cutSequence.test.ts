import { expect, test } from 'vitest'
import { cutSteps } from './cutSequence'
import { packStrips } from './guillotine'
import type { OptimizeInput } from './types'

const input = (pieces: OptimizeInput['pieces']): OptimizeInput => ({ sheetLength: 2800, sheetWidth: 2100, kerf: 3.2, trim: 10, grained: false, pieces })

test('tek parça 720×560 boyuna', () => {
  const inp = input([{ id: 'a', label: '1', length: 720, width: 560, grainLocked: false }])
  const l = packStrips(inp, { direction: 'along', sort: 'area', fit: 'first', stripOrient: 'min' })
  expect(cutSteps(l.sheets[0], inp, 'along')).toEqual([
    'Kenar tıraşı: dört kenardan 10 mm',
    'Boyuna kes: 560 mm şerit (Şerit A)',
    "Şerit A'dan 720 mm kes",
    '  → 560 mm kes: parça 1',
  ])
})

test('enine, iki şerit, dar parça ek kesimi ve tıraşsız plaka', () => {
  const inp: OptimizeInput = {
    ...input([
      { id: 'd', label: '1', length: 700, width: 2000, grainLocked: false },
      { id: 'a', label: '2', length: 600, width: 1500, grainLocked: false },
      { id: 'b', label: '3', length: 300, width: 500, grainLocked: false },
      { id: 'c', label: '4', length: 90, width: 200, grainLocked: false },
    ]),
    trim: 0,
  }
  const l = packStrips(inp, { direction: 'across', sort: 'area', fit: 'first', stripOrient: 'min' })
  const steps = cutSteps(l.sheets[0], inp, 'across')
  expect(steps[0]).toBe('Enine kes: 700 mm şerit (Şerit A)')
  expect(steps.some((s) => s.startsWith("Şerit B'den"))).toBe(true)
  expect(steps.some((s) => s.includes("mm'ye kes: parça"))).toBe(true)
  expect(steps.some((s) => s.startsWith('Kenar tıraşı'))).toBe(false)
})
