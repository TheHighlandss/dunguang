import type { WebGLInfo } from 'three'
import type { ChunkStream } from './chunks.ts'

// All render passes are counted together. CPU measures update and draw submission,
// while animation-frame intervals include time spent waiting for the next frame.
export class FrameMonitor {
  private times: number[] = []
  private last: number | null = null
  private elapsed = 0
  private cpu = 0
  private calls = 0
  private triangles = 0
  private streamPeak = 0

  reset() {
    this.times.length = 0
    this.last = null
    this.elapsed = this.cpu = this.calls = this.triangles = this.streamPeak = 0
  }

  sample(now: number, cpu: number, info: WebGLInfo, quality: number,
    chunks: ChunkStream['stats'], visitors: { visible: number, total: number }) {
    const interval = this.last === null ? 0 : now - this.last
    this.last = now
    if (interval <= 0) return
    this.times.push(interval)
    this.elapsed += interval
    this.cpu += cpu
    this.calls += info.render.calls
    this.triangles += info.render.triangles
    this.streamPeak = Math.max(this.streamPeak, chunks.cost)
    if (this.elapsed < 500) return

    const n = this.times.length
    this.times.sort((a, b) => a - b)
    const snapshot = {
      fps: Math.round(1000 * n / this.elapsed),
      p95: this.times[Math.ceil(n * 0.95) - 1],
      worst: this.times[n - 1],
      cpu: this.cpu / n,
      calls: Math.round(this.calls / n),
      triangles: Math.round(this.triangles / n),
      quality: Math.round(quality * 100),
      streamPeak: this.streamPeak,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      visitors: { ...visitors },
      chunks: { ...chunks },
    }
    this.reset()
    this.last = now
    return snapshot
  }
}

export type FrameSample = NonNullable<ReturnType<FrameMonitor['sample']>>
