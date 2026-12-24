import { MathUtils } from 'three'
import { dashSpeed } from '../flight.js'

const { clamp, damp, lerp, smoothstep } = MathUtils

// A launch, a landing and a ferry visit all supply continuous pose weights.
// Keep the gameplay objects out of the skeleton, fabric and weapon controllers.
interface Action {
  phase?: string
  court?: object
  stride: number
  follow: number
  mounted: number
  sword: number
  walk?: number
  run: number
  leap: number
  reach: number
  impact: number
  flare: number
}

interface MotionSource {
  launch: Action | null
  visit: (Action & { walk: number }) | null
  power: number
  speed: number
  pitch: number
  lift: number
  turn: number
  yaw: number
  dashRemaining: number
  position: { y: number }
  previous: { y: number }
}

export class CharacterMotion {
  time = 0
  dt = 0
  reset = false
  bank = 0
  wind = 0
  lift = 0
  brake = 0
  dash = 0
  stride = 0
  step = 0
  walk = 0
  run = 0
  leap = 0
  reach = 0
  impact = 0
  mounted = 1
  sword = 1
  flare = 0
  overFloor = false
  contact = false
  glide = 0
  clothWind = 0
  bladeWind = 0
  speedBlend = 0
  boost = 0
  trail = 0

  clear() {
    this.speedBlend = this.bank = this.lift = this.wind = this.dash = this.brake = 0
    this.boost = 0
    this.sample(0, 0, true)
  }

  // The body and camera share the smoothed motion, while gameplay can stop
  // instantly. Sample the previous camera yaw before the chase camera moves.
  advance(flight: MotionSource, time: number, dt: number, cameraYaw: number, reset: boolean) {
    const { launch, visit, power, speed, pitch, lift } = flight
    const action = launch ?? visit
    const mounted = action?.mounted ?? 1
    const target = clamp(speed / 44, 0, 1) * mounted
    this.speedBlend = damp(this.speedBlend, target, 7.8, dt)
    const intensity = flight.dashRemaining > 0 ? smoothstep(speed, 18, dashSpeed) : 0
    this.dash = damp(this.dash, intensity, 14, dt)
    this.boost = Math.max(power * this.speedBlend, this.dash)
    const gust = visit
      ? 0.12 * visit.walk + 0.25 * visit.run + 0.28 * visit.leap
      : launch
      ? 0.27 * launch.run + 0.45 * launch.leap + 0.49 * launch.sword * (1 - launch.follow)
      : 0
    const airflow = clamp(0.73 * target + 0.3 * power * target + this.dash + gust, 0, 1)
    this.wind = damp(this.wind, airflow, 6, dt)
    this.brake = damp(this.brake, Math.max(0, this.wind - airflow), 13, dt)
    const steer = action ? flight.turn : clamp((flight.yaw - cameraYaw) * 7, -1, 1)
    this.bank = damp(this.bank, steer * (0.25 + 0.75 * this.speedBlend) * (visit ? mounted : 1), 10, dt)
    const climb = action || !dt ? 0 : (flight.position.y - flight.previous.y) / dt
    const slope = clamp(climb / Math.max(30, speed), -1, 1)
    const hoverAngle = Math.sin(pitch) * (pitch > 0 ? 0.55 : 0.25)
    const inclination = lerp(hoverAngle, slope * 0.94, smoothstep(speed, 0, 28))
    this.lift = damp(this.lift, lift ? lift * 0.011 : inclination, 9, dt)
    return this.sample(time, dt, reset, action)
  }

  // Reuse one frame per character. A transition back to flight must clear
  // every weight left by the previous action, including the pouch gesture.
  sample(time: number, dt: number, reset: boolean, action?: Action | null) {
    this.time = time
    this.dt = dt
    this.reset = reset
    this.stride = action?.stride ?? 0
    this.step = Math.sin(this.stride)
    this.walk = action?.walk ?? 0
    this.run = action?.run ?? 0
    this.leap = action?.leap ?? 0
    this.reach = action?.reach ?? 0
    this.impact = action?.impact ?? 0
    this.mounted = action?.mounted ?? 1
    this.sword = action?.sword ?? 1
    this.flare = action?.flare ?? 0
    this.overFloor = !!action?.court
    this.contact = !!action && action.phase !== 'landing' && this.sword === 1 && this.mounted < 1
    this.glide = smoothstep(this.wind, 0, 0.76)
    this.clothWind = this.wind + 0.22 * this.dash
    this.bladeWind = action ? Math.max(this.wind, 1 - this.mounted) : this.wind
    this.trail = action ? Math.max(this.wind * this.mounted, this.sword * (1 - action.follow)) : this.wind
    return this
  }
}
