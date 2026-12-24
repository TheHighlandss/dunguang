import { MathUtils, Object3D, Vector3 } from 'three'
import { Visit, world } from './courtyard.js'
import { deckHeightAt, ferryPose, ferryStop, ferryPeriod, legTime, stopTime } from './ferry.js'
import { flightFloor, mainHall, meadow } from './valley.js'

const { lerp, smoothstep, euclideanModulo } = MathUtils
const lane = 1.46
const crossingTime = 2.74
const turnTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from))

export function waitTime(time, site) {
  const at = euclideanModulo(time - (site === mainHall ? legTime : 0), ferryPeriod)
  return at < stopTime - crossingTime ? 0 : ferryPeriod - at
}

// Both piers have the same height as the open deck. Keep the second
// walking lane clear of the four novices that use the centre of the gate.
export function atPier(flight, site) {
  const local = site === mainHall ? new Vector3(-lane, 0.27, 66) : new Vector3(-5 - lane, 0.16, -32)
  world(site, local, flight.position)
  flight.yaw = site === mainHall ? Math.PI - site.angle : 0
  flight.heading.set(Math.sin(flight.yaw), 0, -Math.cos(flight.yaw))
  return Visit.onFoot(flight, site)
}

export class Voyage extends Visit {
  frame = new Object3D()
  offset = new Vector3()
  onDeck = true
  aligned = true
  constructor(flight, site) {
    super({ name: '接引飞舟', site: { angle: 0 } }, flight)
    this.sword = this.mounted = this.follow = 0
    this.phase = 'boarding'
    this.stop = site
    this.firstLeg = Math.floor(flight.time / legTime)
    this.side = site === meadow ? -1 : 1
    ferryPose(flight.time, this.frame)
    this.court.site.angle = this.frame.rotation.y
    this.point.set(lane, 0, this.side * (site === meadow ? 10.5 : 12))
    this.yaw = flight.yaw
    this.turn = turnTo(flight.yaw, Math.PI * 0.5 - this.frame.rotation.y)
  }
  get approachView() {
    return this.phase === 'boarding' ? 1 - smoothstep(this.elapsed, 0.37, 1.94) : 0
  }
  get openSky() {
    return true
  }
  heightAt(x, z) {
    return deckHeightAt(x, z)
  }
  place(flight) {
    flight.position.copy(this.point).applyQuaternion(this.frame.quaternion).add(this.frame.position)
  }
  cameraLimit(yaw, radius) {
    const dx = -Math.sin(yaw + this.frame.rotation.y)
    if (dx < 0) radius = Math.min(radius, Math.max(2.3, (this.point.x + 7.35) / -dx))
    return { radius, rise: 0.02 }
  }
  canLeave(time) {
    if (this.phase !== 'walking' || !ferryStop(time)) return false
    // Allow enough time to run the length of the deck and cross the sill.
    return (time % legTime) + this.exitDistance(time) / 5.4 < stopTime
  }
  exitDistance(time) {
    const side = ferryStop(time) === meadow ? -1 : 1
    const { x, z } = this.point
    const aisle = this.aisle(side)
    return Math.abs(x - lane) + Math.abs(z - aisle) + Math.abs(aisle - side * (side < 0 ? 10.5 : 12))
  }
  aisle(side) {
    const z = this.point.z
    return Math.sign(z || side) * MathUtils.clamp(Math.abs(z), 1.05, 2.05)
  }
  leave(flight) {
    if (!this.canLeave(flight.time)) return false
    this.stop = ferryStop(flight.time)
    this.side = this.stop === meadow ? -1 : 1
    this.phase = 'disembarking'
    this.facing = turnTo(0, this.facing)
    this.elapsed = 0
    // Walk parallel to the centreline clear of both masts, then turn
    // through the rail opening. Keep the ship in its normal timetable.
    const z = this.aisle(this.side)
    this.waypoints = [
      new Vector3(this.point.x, 0, z),
      new Vector3(lane, 0, z),
      new Vector3(lane, 0, this.side * (this.stop === meadow ? 10.5 : 12)),
    ]
    return true
  }
  takeOff(p) {
    if (!super.takeOff(p)) return false
    this.side = this.point.z < 0 ? -1 : 1
    this.duration = 1.18
    return true
  }
  advance(dt, flight, input) {
    const angle = this.frame.rotation.y
    const manual = input.turn || (this.lastYaw !== undefined && Math.abs(flight.yaw - this.lastYaw) > 0.0001)
    const release = this.phase === 'rising' ? Math.max(0, this.elapsed + dt - 1.76) : 0
    const drift = Math.min(1, release / 0.58)
    ferryPose(flight.time - release * drift * (1 - drift / 3), this.frame)
    this.court.site.angle = this.frame.rotation.y
    flight.yaw += angle - this.frame.rotation.y
    const p = this.point
    if (this.phase === 'walking') {
      // With no steering input the player looks ahead as the ship
      // turns broadside to the destination. Manual camera motion wins.
      if (manual) this.aligned = false
      if (this.aligned) {
        const leg = Math.floor(flight.time / legTime)
        const t = flight.time % legTime
        const leaving = leg === this.firstLeg ? 0 : 1 - smoothstep(t, stopTime + 1, stopTime + 5)
        const approaching = smoothstep(t, legTime - 5.2, legTime - 1.15)
        const docking = (leg % 2 ? -1 : 1) * (approaching - leaving)
        flight.yaw += turnTo(flight.yaw, (1 + docking) * Math.PI * 0.5 - this.frame.rotation.y)
      }
      this.move(dt, flight, input)
      this.lastYaw = flight.yaw
      return
    }
    if (this.phase === 'rising') {
      // Follow the deck during the pouch animation, then clear the rail
      // before rising past the rigging. Ease the vessel's motion out of
      // the launch so the sword comes to rest in world space.
      const t = this.elapsed + dt
      const u = smoothstep(t, 0.72, 1.85)
      this.offset.copy(p)
      this.offset.z = lerp(p.z, this.side * 15, u)
      this.from.copy(this.offset).applyQuaternion(this.frame.quaternion).add(this.frame.position)
      flight.position.copy(this.from)
      this.to.y = Math.max(this.from.y + 9, flightFloor(this.from.x, this.from.z) + 5)
      super.advance(dt, flight, input)
      return
    }
    this.elapsed += dt
    const beforeX = p.x,
      beforeZ = p.z
    if (this.phase === 'boarding') {
      const u = Math.min(this.elapsed / crossingTime, 1)
      const progress = u < 0.4 ? u * u * 1.5625 : (u - 0.2) * 1.25
      p.z = this.side * lerp(this.stop === meadow ? 10.5 : 12, 1.36, progress)
      flight.yaw = this.yaw + this.turn * smoothstep(u, 0.66, 1)
      this.facing = (this.yaw - flight.yaw) * (1 - smoothstep(u, 0.8, 1))
      if (u >= 1) {
        this.phase = 'walking'
        this.lastYaw = flight.yaw
      }
    } else {
      this.facing = MathUtils.damp(this.facing, 0, 15, dt)
      let left = 5.8 * dt
      while (this.waypoints.length && left > 0) {
        const next = this.waypoints[0]
        const dx = next.x - p.x,
          dz = next.z - p.z
        const d = Math.hypot(dx, dz)
        if (d > 0) {
          flight.yaw +=
            turnTo(flight.yaw, Math.atan2(dx, -dz) - this.frame.rotation.y) * (1 - Math.exp(-dt * 11))
          p.x += dx * Math.min(1, left / d)
          p.z += dz * Math.min(1, left / d)
        }
        if (d <= left) this.waypoints.shift()
        left -= d
      }
      p.y = deckHeightAt(p.x, p.z) ?? 0
    }
    this.stride += (Math.hypot(p.x - beforeX, p.z - beforeZ) * Math.PI * 2) / 2.76
    this.run = smoothstep(this.elapsed, 0, this.phase === 'boarding' ? 0.9 : 0.15)
    this.place(flight)
    if (this.waypoints?.length === 0) {
      flight.visit = Visit.onFoot(flight, this.stop)
      flight.visit.stride = this.stride
      flight.visit.run = this.run
    }
    flight.heading.set(Math.sin(flight.yaw), 0, -Math.cos(flight.yaw))
  }
}
