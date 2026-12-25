import { type Vector3, type Vector4, MathUtils } from 'three'
import { ground, mainHall } from '../valley.ts'
import { abode, pool } from '../sky-crags.ts'

// All loops and notes are local Web Audio sources. The game clock triggers
// phrases, so pausing or waiting at a pier never queues a burst of notes.
export function makeSoundscape() {
  const ctx = new AudioContext()
  const master = ctx.createGain()
  master.gain.value = 0
  master.connect(ctx.destination)
  const echo = ctx.createDelay()
  echo.delayTime.value = 0.36
  const tail = ctx.createGain()
  tail.gain.value = 0.19
  echo.connect(tail).connect(master)
  tail.connect(echo)
  const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  function layer(type: BiquadFilterType, hz: number) {
    const source = ctx.createBufferSource()
    source.buffer = noise
    source.loop = true
    const filter = ctx.createBiquadFilter()
    filter.type = type
    filter.frequency.value = hz
    const gain = ctx.createGain()
    gain.gain.value = 0
    source.connect(filter).connect(gain).connect(master)
    source.start(0, Math.random() * 3)
    return (level: number, frequency = hz) => {
      gain.gain.setTargetAtTime(level, ctx.currentTime, 0.22)
      filter.frequency.setTargetAtTime(frequency, ctx.currentTime, 0.25)
    }
  }
  const wind = layer('lowpass', 230)
  const stream = layer('bandpass', 1150)
  const rain = layer('highpass', 2600)
  function tone(hz: number, level: number, duration: number, delay = 0, end = hz) {
    const start = ctx.currentTime + delay
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.frequency.setValueAtTime(hz, start)
    if (end !== hz) osc.frequency.exponentialRampToValueAtTime(end, start + Math.min(0.26, duration * 0.86))
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(level, start + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.00001, start + duration)
    osc.connect(gain).connect(master)
    gain.connect(echo)
    osc.start(start)
    osc.stop(start + duration + 0.02)
  }
  // A sparse pentatonic phrase. Higher partials decay first, leaving
  // the sliding fundamental and a quiet sympathetic string.
  const melody = [146.83, 220, 293.66, 329.63, 293.66, 246.94, 220, 164.81,
    196, 246.94, 329.63, 440, 392, 329.63, 246.94, 146.83]
  let note = 0, nextNote = 0, nextBird = 0, nextBell = 0, nextMix = 0, lastFlock = -1
  function update(t: number, p: Vector3, speed: number, sky: Vector4, startled: number) {
    if (t < nextMix) return
    nextMix = t + 0.09
    const fast = Math.min(speed / 115, 1)
    const spring = 1 - MathUtils.smoothstep(Math.hypot(p.x-abode.x-pool.x,p.y-abode.y,p.z-abode.z-pool.z),4,31)
    const wet = sky.w * (1-spring)
    const low = 1 - MathUtils.smoothstep(p.y - ground(p.x, p.z), 8, 67)
    const lake = (1 - MathUtils.smoothstep(p.y, 2, 32)) * (1 - MathUtils.smoothstep(ground(p.x, p.z), 0, 6))
    wind(0.21 - .15*spring + fast * 0.18 + 0.035 * Math.sin(t * 0.81), 175 + 1320 * fast + wet * 120 + 42 * Math.sin(t * 0.37))
    stream(lake * (0.15 + 0.08 * fast) + spring*(.17+.03*Math.sin(t*4)), 950 + 220 * Math.sin(t * 3.1))
    rain(wet * 0.047)
    if (t >= nextNote) {
      const f = melody[note]
      const volume = (0.044 + 0.011 * sky.z) * (1 - fast * 0.43)
      tone(f * (note % 3 ? 1.004 : 0.97), volume, 4.8, 0, f)
      tone(f * 2.002, volume * 0.56, 2.3)
      tone(f * 3.014, volume * 0.37, 1.1)
      tone(f * 5.03, volume * 0.18, 0.32)
      if (!(note % 4)) tone(f / 2, volume * 0.62, 6.1, 0.04)
      nextNote = t + [1.35, 0.75, 0.45, 1.86, 0.98, 0.62, 1.5, 5.4][note % 8]
      note = (note + 1) % melody.length
    }
    if (startled !== lastFlock && startled >= 0 && t - startled < 1) {
      lastFlock = startled
      for (let i = 0; i < 4; i++) tone(1280 + i * 120, 0.026, 0.43, i * 0.14, 710 + i * 82)
    }
    if (t >= nextBird) {
      nextBird = t + 5 + 7 * Math.random()
      const v = low * (1 - wet) * (1 - sky.z) * 0.016
      if (v > 0.002) {
        const f = 1550 + 630 * Math.random()
        tone(f, v, 0.24, 0, f * 1.6)
        tone(f * 1.3, v, 0.17, 0.19, f * 0.98)
        tone(f, v * 0.66, 0.26, 0.4, f * 1.33)
      }
    }
    if (t >= nextBell) {
      nextBell = t + 39 + 16 * Math.random()
      const volume = 0.085 / (1 + Math.hypot(p.x - mainHall.x, p.z - mainHall.z) / 440)
      for (const [hz, scale] of [[110, 1], [219, 0.68], [221, 0.44], [327, 0.28], [578, 0.16]]) {
        tone(hz, volume * scale, 5 + scale * 6)
      }
    }
  }
  return {
    update,
    dispose() { return ctx.close() },
    chimes() {
      for (const [i, hz] of [880, 1174, 1320].entries()) {
        tone(hz, 0.068, 2.5, i * 0.36)
        tone(hz * 2.013, 0.022, 1.2, i * 0.36)
      }
    },
    volume(enabled: boolean) {
      if (enabled) ctx.resume()
      master.gain.setTargetAtTime(enabled ? 0.7 : 0, ctx.currentTime, 0.035)
    },
    sword(f: number, rushing: boolean) {
      tone(f, rushing ? 0.14 : 0.1, 1.2, 0, rushing ? 920 : f)
    },
    dash() {
      const start = ctx.currentTime
      const air = ctx.createBufferSource()
      air.buffer = noise
      const filter = ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.frequency.setValueAtTime(260, start)
      filter.frequency.exponentialRampToValueAtTime(1750, start + 0.19)
      filter.frequency.exponentialRampToValueAtTime(130, start + 0.78)
      const gain = ctx.createGain()
      gain.gain.setValueAtTime(0, start)
      gain.gain.linearRampToValueAtTime(0.46, start + 0.21)
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.84)
      air.connect(filter).connect(gain).connect(master)
      air.start(start)
      air.stop(start + 0.86)
      tone(330, 0.08, 0.32, 0, 660)
      tone(148, 0.13, 0.49, 0.17, 58)
      tone(1320, 0.052, 1.4, 0.18)
    },
  }
}
