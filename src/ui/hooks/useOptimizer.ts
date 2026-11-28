import { useEffect, useRef, useState } from 'react'
import type { WorkerRequest, WorkerResponse } from '../../optimizer/worker'
import type { OptimizeInput, OptimizeResult } from '../../optimizer/types'

/** Kesim optimizasyonunu Web Worker'da çalıştırır; girdi değişince eski sonuç yok sayılır. */
export function useOptimizer(jobs: OptimizeInput[] | null): { results: OptimizeResult[] | null; busy: boolean } {
  const workerRef = useRef<Worker | null>(null)
  const reqId = useRef(0)
  const [state, setState] = useState<{ key: string; results: OptimizeResult[] } | null>(null)
  const key = jobs ? JSON.stringify(jobs) : ''

  useEffect(() => {
    const w = new Worker(new URL('../../optimizer/worker.ts', import.meta.url), { type: 'module' })
    workerRef.current = w
    return () => {
      w.terminate()
      workerRef.current = null
    }
  }, [])

  useEffect(() => {
    const w = workerRef.current
    if (!w || !jobs) return
    const id = ++reqId.current
    const onMessage = (e: MessageEvent<WorkerResponse>) => {
      if (e.data.id === id) setState({ key, results: e.data.results })
    }
    w.addEventListener('message', onMessage)
    const req: WorkerRequest = { id, jobs }
    w.postMessage(req)
    return () => w.removeEventListener('message', onMessage)
    // key, jobs içeriğini temsil eder
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const fresh = state && state.key === key ? state.results : null
  return { results: jobs ? fresh : null, busy: !!jobs && !fresh }
}
