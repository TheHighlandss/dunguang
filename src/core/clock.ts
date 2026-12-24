// Measure unscaled frame intervals for resolution changes. Only the simulation
// delta is capped, so a returning tab cannot move the player across the map.
export class FrameClock {
  quality = 1
  private last = 0
  private elapsed = 0
  private samples = 0
  private recovery = 0

  start(now: number) {
    this.last = now
  }

  tick(now: number, gameTime: number, paused: boolean) {
    const seconds = (now - this.last) / 1000
    this.last = now
    if (paused) return 0
    if (gameTime >= 1 && seconds > 0 && seconds <= 0.32) this.sample(seconds)
    return Math.max(0, Math.min(seconds, 0.06))
  }

  private sample(seconds: number) {
    this.elapsed += seconds
    this.samples++
    if (this.elapsed < 1.5) return
    const fps = this.samples / this.elapsed
    if (fps < 48) {
      this.quality = Math.max(0.62, this.quality - 0.12)
      this.recovery = 0
    } else if (fps > 57 && this.quality < 1) {
      if (++this.recovery > 6) {
        this.quality = Math.min(1, this.quality + 0.06)
        this.recovery = 0
      }
    } else this.recovery = 0
    this.samples = this.elapsed = 0
  }

  pixelRatio(width: number, height: number, ratio: number) {
    return this.quality * Math.min(ratio, 1.65, Math.sqrt(2400000 / (width * height)))
  }
}
