import { formatMm } from '../domain/number'
import type { Direction, OptimizeInput, SheetLayout } from './types'

// Q, W, X Türkçe alfabede yok.
const LETTERS = 'ABCDEFGHIJKLMNOPRSTUVYZ'
// Harfin okunuşuna göre ek: a, ı, ka, o, u → "dan"; diğerleri (be, ce, de, e, fe …) → "den".
const BACK_VOWEL = new Set(['A', 'I', 'K', 'O', 'U'])

// 24. şeritten sonrası "Şerit A2" gibi; ek sayının okunuşuna göre.
const NUMBER_SUFFIX: Record<number, string> = { 3: "'ten", 4: "'ten", 5: "'ten", 6: "'dan", 9: "'dan", 10: "'dan" }

function stripName(i: number): { name: string; from: string } {
  const letter = LETTERS[i % LETTERS.length]
  const round = Math.floor(i / LETTERS.length)
  const name = `Şerit ${letter}${round > 0 ? round + 1 : ''}`
  const suffix = round > 0 ? (NUMBER_SUFFIX[round + 1] ?? "'den") : BACK_VOWEL.has(letter) ? "'dan" : "'den"
  return { name, from: name + suffix }
}

/** Bir plakanın sıralı kesim talimatları (Türkçe). */
export function cutSteps(sheet: SheetLayout, input: OptimizeInput, direction: Direction): string[] {
  const along = direction === 'along'
  const steps: string[] = []
  if (input.trim > 0) steps.push(`Kenar tıraşı: dört kenardan ${formatMm(input.trim)} mm`)
  sheet.strips.forEach((st, i) => {
    const { name, from } = stripName(i)
    const height = along ? st.rect.h : st.rect.w
    steps.push(`${along ? 'Boyuna' : 'Enine'} kes: ${formatMm(height)} mm şerit (${name})`)
    for (const col of st.columns) {
      const colWidth = along ? col.rect.w : col.rect.h
      steps.push(`${from} ${formatMm(colWidth)} mm kes`)
      for (const p of col.placements) {
        const u = along ? p.w : p.h
        const v = along ? p.h : p.w
        steps.push(`  → ${formatMm(v)} mm kes: parça ${p.label}`)
        if (u < colWidth) steps.push(`  → eni ${formatMm(u)} mm'ye kes: parça ${p.label}`)
      }
    }
  })
  return steps
}
