import { MathUtils } from 'three'
import { dashDuration, dashSpeed } from '../flight/flight.ts'

const { clamp, damp, lerp, smoothstep } = MathUtils

// A launch, a landing and a ferry visit all supply continuous pose weights.
// Keep the gameplay objects out of the skeleton, fabric and weapon controllers.
export interface Action {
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
  slide: number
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
  accelerate = 0
  gather = 0
  shock = 1
  recover = 0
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
  wideSleeves = false
  clothWind = 0
  slip = 0
  bladeWind = 0
  speedBlend = 0
  boost = 0
  trail = 0

  clear() {
    this.speedBlend = this.bank = this.lift = this.wind = this.dash = this.brake = this.slip = 0
    this.boost = this.accelerate = this.gather = this.recover = 0
    this.shock = 1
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
    const rushing = flight.dashRemaining > 0 && !action
    const elapsed = dashDuration - flight.dashRemaining
    const intensity = rushing ? smoothstep(speed, 18, dashSpeed) : 0
    // Gather before the sword reaches full speed, then cast off one pressure
    // wave. Brake from the actual pose, including a manually cancelled dash.
    const gather = rushing ? smoothstep(elapsed, 0, 0.105) * (1 - smoothstep(elapsed, 0.105, 0.32)) : 0
    this.gather = damp(this.gather, gather, 36, dt)
    this.shock = rushing ? clamp((elapsed - 0.14) / 0.54, 0, 1) : Math.min(1, this.shock + dt / 0.54)
    const prevDash = this.dash
    this.dash = damp(this.dash, intensity, 14, dt)
    this.recover = action ? 0 : clamp(damp(this.recover, 0, 6, dt) + Math.max(0, prevDash - this.dash), 0, 1)
    this.accelerate = action ? 0 : power * this.speedBlend
    this.boost = Math.max(this.accelerate, this.dash)
    const gust = visit
      ? 0.12 * visit.walk + 0.25 * visit.run + 0.28 * visit.leap
      : launch
      ? 0.27 * launch.run + 0.45 * launch.leap + 0.49 * launch.sword * (1 - launch.follow)
      : 0
    const airflow = clamp(0.73 * target + 0.3 * power * target + this.dash + gust, 0, 1)
    this.wind = damp(this.wind, airflow, 6, dt)
    this.slip = damp(this.slip, action || rushing ? 0 : clamp(flight.slide / 44, -1, 1), 9, dt)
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
    this.clothWind = this.wind + 0.12 * this.accelerate + 0.28 * this.dash + 0.18 * this.recover
    this.bladeWind = action ? Math.max(this.wind, 1 - this.mounted) : this.wind
    this.trail = action ? Math.max(this.wind * this.mounted, this.sword * (1 - action.follow)) : this.wind
    return this
  }
}
