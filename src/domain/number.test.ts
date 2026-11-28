import { describe, expect, test } from 'vitest'
import { formatMm, parseMm, round1 } from './number'

describe('parseMm', () => {
  test('tam sayı ve virgüllü/noktalı ondalık okur', () => {
    expect(parseMm('600')).toBe(600)
    expect(parseMm(' 3,2 ')).toBe(3.2)
    expect(parseMm('3.2')).toBe(3.2)
  })
  test('boş, harf, eksi ve bozuk girişte null döner', () => {
    expect(parseMm('')).toBeNull()
    expect(parseMm('abc')).toBeNull()
    expect(parseMm('-5')).toBeNull()
    expect(parseMm('1,2,3')).toBeNull()
  })
})

test('formatMm virgülle yazar', () => {
  expect(formatMm(277.5)).toBe('277,5')
  expect(formatMm(600)).toBe('600')
})

test('round1 0,1 mm yuvarlar', () => {
  expect(round1(298.4999)).toBe(298.5)
  expect(round1(0.1 + 0.2)).toBe(0.3)
})
