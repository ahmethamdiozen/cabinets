import { useEffect, useRef, useState } from 'react'
import type { Layout, Project } from '../../domain/types'

const LIMIT = 60
/** Aynı alana bu süre içinde gelen yazımlar (sayı kutusuna harf harf yazmak) tek adım sayılır. */
const COALESCE_MS = 1500

type Update = (fn: (p: Project) => Project) => Promise<void>

/**
 * Yerleşim için geri al / yinele. Yerleşimi değiştiren her yazım `write` üzerinden geçer;
 * önceki hâl yığına girer. `mergeKey` verilen ardışık yazımlar (aynı sayı kutusu) birleşir,
 * düğme ve sürükleme gibi ayrı işlemler hep ayrı adımdır. Ctrl/⌘+Z geri alır, Ctrl/⌘+Shift+Z ya da Ctrl+Y yineler.
 */
export function useLayoutHistory(current: Layout, update: Update) {
  const [stacks, setStacks] = useState<{ undo: Layout[]; redo: Layout[] }>({ undo: [], redo: [] })
  const lastWrite = useRef<{ key?: string; at: number }>({ at: 0 })

  const write = (fn: (p: Project & { layout: Layout }) => Project, mergeKey?: string) => {
    const now = Date.now()
    const merge = !!mergeKey && mergeKey === lastWrite.current.key && now - lastWrite.current.at < COALESCE_MS
    lastWrite.current = { key: mergeKey, at: now }
    setStacks((s) => ({ undo: merge ? s.undo : [...s.undo, current].slice(-LIMIT), redo: [] }))
    return update((p) => (p.layout ? fn(p as Project & { layout: Layout }) : p))
  }

  const undo = () => {
    const prev = stacks.undo[stacks.undo.length - 1]
    if (!prev) return
    lastWrite.current = { at: 0 }
    setStacks({ undo: stacks.undo.slice(0, -1), redo: [...stacks.redo, current] })
    void update((p) => ({ ...p, layout: prev }))
  }

  const redo = () => {
    const next = stacks.redo[stacks.redo.length - 1]
    if (!next) return
    lastWrite.current = { at: 0 }
    setStacks({ undo: [...stacks.undo, current].slice(-LIMIT), redo: stacks.redo.slice(0, -1) })
    void update((p) => ({ ...p, layout: next }))
  }

  // Klavye kısayolu her zaman en güncel undo/redo'yu çağırsın.
  const keys = useRef({ undo, redo })
  useEffect(() => {
    keys.current = { undo, redo }
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return
      const k = e.key.toLowerCase()
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault()
        keys.current.undo()
      } else if ((k === 'z' && e.shiftKey) || k === 'y') {
        e.preventDefault()
        keys.current.redo()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return { write, undo, redo, canUndo: stacks.undo.length > 0, canRedo: stacks.redo.length > 0 }
}
