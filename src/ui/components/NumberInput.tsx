import { useEffect, useId, useState } from 'react'
import { formatMm, parseMm } from '../../domain/number'

interface Props {
  label: string
  value: number
  onChange(v: number): void
  suffix?: string
  min?: number
}

/**
 * Sayı girişi: "3,2" gibi virgüllü yazımı kabul eder. Yazarken metni olduğu gibi tutar,
 * yalnızca geçerli bir sayı okununca onChange çağırır; odaktan çıkınca son geçerli değere döner.
 */
export function NumberInput({ label, value, onChange, suffix = 'mm', min = 0 }: Props) {
  const [text, setText] = useState(formatMm(value))
  const [focused, setFocused] = useState(false)
  const id = useId()

  useEffect(() => {
    if (!focused) setText(formatMm(value))
  }, [value, focused])

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="field-input num">
        <input
          id={id}
          inputMode="decimal"
          value={text}
          onFocus={(e) => {
            setFocused(true)
            e.currentTarget.select()
          }}
          onBlur={() => {
            setFocused(false)
            setText(formatMm(value))
          }}
          onChange={(e) => {
            setText(e.target.value)
            const n = parseMm(e.target.value)
            if (n !== null && n >= min) onChange(n)
          }}
        />
        {suffix && <span className="suffix" aria-hidden="true">{suffix}</span>}
      </div>
    </div>
  )
}

/** Boş bırakılabilen sayı: boşsa undefined (otomatik), yer tutucuda otomatik değer görünür. */
export function OptionalNumberInput({ label, value, auto, onChange, suffix = 'mm' }: { label: string; value: number | undefined; auto?: number; onChange(v: number | undefined): void; suffix?: string }) {
  const [text, setText] = useState(value === undefined ? '' : formatMm(value))
  const [focused, setFocused] = useState(false)
  const id = useId()
  useEffect(() => {
    if (!focused) setText(value === undefined ? '' : formatMm(value))
  }, [value, focused])
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="field-input num">
        <input
          id={id}
          inputMode="decimal"
          value={text}
          placeholder={auto === undefined ? 'otomatik' : `oto ${formatMm(auto)}`}
          onFocus={(e) => {
            setFocused(true)
            e.currentTarget.select()
          }}
          onBlur={() => {
            setFocused(false)
            setText(value === undefined ? '' : formatMm(value))
          }}
          onChange={(e) => {
            setText(e.target.value)
            if (e.target.value.trim() === '') return onChange(undefined)
            const n = parseMm(e.target.value)
            if (n !== null && n > 0) onChange(n)
          }}
        />
        {suffix && <span className="suffix" aria-hidden="true">{suffix}</span>}
      </div>
    </div>
  )
}

export function TextInput({ label, value, onChange, placeholder }: { label: string; value: string; onChange(v: string): void; placeholder?: string }) {
  const id = useId()
  // Yazarken metni yerelde tut: kayıt gidip gelirken imleç zıplamasın, harf kaybolmasın.
  const [text, setText] = useState(value)
  const [focused, setFocused] = useState(false)
  useEffect(() => {
    if (!focused) setText(value)
  }, [value, focused])
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="field-input">
        <input
          id={id}
          value={text}
          placeholder={placeholder}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(e) => {
            setText(e.target.value)
            onChange(e.target.value)
          }}
        />
      </div>
    </div>
  )
}

export function Select<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange(v: T): void }) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="field-input">
        <select id={id} value={value} onChange={(e) => onChange(e.target.value as T)}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}

export function Dim({ a, b, c }: { a: number; b: number; c?: number }) {
  return (
    <span className="dim">
      {formatMm(a)}
      <small>×</small>
      {formatMm(b)}
      {c !== undefined && (
        <>
          <small>×</small>
          {formatMm(c)}
        </>
      )}
    </span>
  )
}
