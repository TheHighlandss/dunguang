import { type Vector3, MathUtils } from 'three'
import { cliff, start } from '../world/valley.ts'

const { smoothstep } = MathUtils
const runTime = 0.94,
  accelerationTime = 0.48,
  runSpeed = 8
const runLength = runSpeed * (runTime - accelerationTime / 2)
const catchTime = 1.32,
  settleTime = 0.86
const duration = runTime + catchTime + settleTime
const gravity = 9.81,
  jumpSpeed = 3.45,
  glideAcceleration = 4.55
const drop = (t: number) => (jumpSpeed - 0.5 * gravity * t) * t
const travel = (t: number) => (runSpeed + 0.5 * glideAcceleration * t) * t

// A cubic with the initial and final velocities specified in metres per second.
function settle(from: number, to: number, v0: number, v1: number, u: number) {
  return from + (to - from) * u * u * (3 - 2 * u) + settleTime * u * (1 - u) * (v0 * (1 - u) - v1 * u)
}

export class Launch {
  declare airTime: number
  declare stride: number
  declare run: number
  declare leap: number
  declare sword: number
  declare reach: number
  declare flare: number
  declare focus: number
  declare impact: number
  declare mounted: number
  declare follow: number
  elapsed = 0
  requested = false
  exitSpeed = 0
  private lipX = cliff.x
  private lipZ = cliff.z
  private dx = 0
  private dz = -1
  constructor(position: Vector3, heading?: Vector3) {
    // A free walker has already covered the run-up. Continue along their
    // heading from this point, including when they leave the path off-centre.
    if (heading) {
      this.lipX = position.x
      this.lipZ = position.z
      this.dx = heading.x
      this.dz = heading.z
      this.elapsed = runTime
      this.requested = true
    }
    this.sample(position)
  }
  advance(dt: number, forward: number, position: Vector3) {
    if (!this.elapsed && !this.requested && forward <= 0) return 0
    const before = this.airTime
    const consumed = Math.min(dt, duration - this.elapsed)
    this.elapsed += consumed
    if (before < catchTime && this.elapsed - runTime >= catchTime) this.exitSpeed = forward > 0 ? 30 : 0
    this.sample(position)
    return dt - consumed
  }
  get finished() {
    return this.elapsed >= duration - 1e-9
  }
  sample(position: Vector3) {
    const t = this.elapsed
    const air = (this.airTime = t - runTime)
    const landing = air - catchTime
    const u = MathUtils.clamp(landing / settleTime, 0, 1)
    const run = Math.min(t, runTime)
    const distance =
      runSpeed * (run < accelerationTime ? (run * run) / (2 * accelerationTime) : run - accelerationTime / 2)
    let along
    if (air <= 0) {
      position.y = cliff.y
      along = distance - runLength
    } else if (landing < 0) {
      position.y = cliff.y + drop(air)
      along = travel(air)
    } else {
      // Match the arc's velocity at contact and level out over the lake.
      position.y = settle(cliff.y + drop(catchTime), start.y, jumpSpeed - gravity * catchTime, 0, u)
      along = settle(travel(catchTime), cliff.z - start.z, runSpeed + glideAcceleration * catchTime, this.exitSpeed, u)
    }
    position.x = this.lipX + along * this.dx
    position.z = this.lipZ + along * this.dz

    this.stride = (distance * Math.PI * 4) / runLength
    this.run = smoothstep(t, 0, 0.29) * (1 - smoothstep(air, -0.12, 0.19))
    this.leap = smoothstep(air, -0.12, 0.19) * (1 - smoothstep(landing, -0.45, 0))
    this.sword = smoothstep(landing, -1, 0)
    this.reach = smoothstep(air, 0.02, 0.225) * (1 - smoothstep(air, 0.24, 0.46))
    this.flare = smoothstep(air, 0.19, 0.36) * (1 - smoothstep(air, 0.36, 0.67))
    this.focus = smoothstep(air, -0.15, 0.38) * (1 - smoothstep(air, 0.45, 1.12))
    this.impact = smoothstep(landing, -0.035, 0.105) * (1 - smoothstep(landing, 0.105, 0.53))
    this.mounted = smoothstep(landing, -0.19, 0.5)
    this.follow = smoothstep(landing, -0.12, settleTime)
  }
}
