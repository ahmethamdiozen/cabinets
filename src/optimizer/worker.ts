import { optimize } from './strategies'
import type { OptimizeInput, OptimizeResult } from './types'

export interface WorkerRequest {
  id: number
  jobs: OptimizeInput[]
}
export interface WorkerResponse {
  id: number
  results: OptimizeResult[]
}

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const res: WorkerResponse = { id: e.data.id, results: e.data.jobs.map(optimize) }
  self.postMessage(res)
}
