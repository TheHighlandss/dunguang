// Consume the key that cancels cruise, so a tap to stop cannot reverse the rider.
export class Cruise {
  active = false
  lastTap = -Infinity
  stop() {
    this.active = false
    this.lastTap = -Infinity
  }
  press(code: string, now: number) {
    if (code !== 'KeyW' && code !== 'KeyS' && code !== 'ArrowDown') return false
    if (this.active) {
      this.stop()
      return true
    }
    if (code === 'KeyW' && now - this.lastTap <= 310) {
      this.active = true
      return true
    }
    this.lastTap = code === 'KeyW' ? now : -Infinity
    return false
  }
}
