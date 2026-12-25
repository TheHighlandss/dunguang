import type { Flight } from '../flight/flight.ts'
import type { FlightInput } from '../core/input.ts'
import { MathUtils, Object3D, Vector3 } from 'three'
import { Visit, piers, world } from '../world/courtyard.ts'
import { deckHeightAt, deckPosition, ferryPose, ferryStop, ferryPeriod, legTime, stopTime, gateDepth, noviceChest } from './ferry.ts'
import { type Site, flightFloor, mainHall, meadow } from '../world/valley.ts'

const { lerp, smoothstep, euclideanModulo } = MathUtils
const lane = 1.46
const crossingTime = 2.74
const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))

export function waitTime(time: number, site: Site) {
  const at = euclideanModulo(time - (site === mainHall ? legTime : 0), ferryPeriod)
  return at < stopTime - crossingTime ? 0 : ferryPeriod - at
}

// Both piers have the same height as the open deck. Keep the second
// walking lane clear of the four novices that use the centre of the gate.
export function atPier(flight: Flight, site: Site) {
  const { x, height } = piers.get(site)!
  const local = new Vector3(x - lane, height, site === mainHall ? 66 : -32)
  world(site, local, flight.position)
  flight.yaw = site === mainHall ? Math.PI - site.angle : 0
  flight.heading.set(Math.sin(flight.yaw), 0, -Math.cos(flight.yaw))
  return Visit.onFoot(flight, site)
}

export class Voyage extends Visit {
  frame = new Object3D()
  offset = new Vector3()
  stop: Site | null
  readonly firstLeg: number
  side: number
  declare lastYaw: number
  declare waypoints: Vector3[]
  readonly onDeck = true
  aligned = true
  constructor(flight: Flight, site: Site | null) {
    // Deck coordinates are local to the moving frame. The hull profile supplies the walkable edges.
    super({ name: '接引飞舟', site: { x: 0, y: 0, z: 0, angle: 0, width: 28, depth: gateDepth } }, flight)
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
  static onFoot(flight: Flight, site: Site) {
    const v = new Voyage(flight, site)
    v.phase = 'walking'
    v.aligned = false
    deckPosition(v.frame, flight.position, v.point)
    v.point.y = 0
    return v
  }
  static land(flight: Flight, inPlace = false) {
    const v = new Voyage(flight, ferryStop(flight.time))
    v.phase = 'landing'
    v.sword = v.mounted = v.follow = 1
    v.aligned = false
    deckPosition(v.frame, flight.position, v.from)
    v.yaw += v.frame.rotation.y
    if (inPlace) {
      const { x, z } = v.from
      v.point.set(x, deckHeightAt(x, z)!, z)
      v.duration = 0.38 + (v.from.y - v.point.y) * 0.048
      v.turn = 0
      v.high = v.from.y
      return v
    }
    const x = v.from.x > 7 ? 10.7 : lane
    const z = v.from.z < 0 ? -3.5 : 3.2
    v.point.set(x, deckHeightAt(x, z)!, z)
    v.duration = 1.24 + v.from.distanceTo(v.point) * 0.022
    v.high = Math.max(v.from.y, v.from.x < -7 ? 15 : 3)
    return v
  }
  approach(u: number, flight: Flight) {
    // Move out beside the sails before descending. Keep both the sword
    // and the final step attached to the current deck, including its roll.
    const { frame, point, from } = this
    const p = flight.position
    p.z = lerp(from.z, point.z, smoothstep(u, 0, 0.33))
    p.x = lerp(from.x, point.x, smoothstep(u, 0.17, 0.8))
    p.y = lerp(from.y, this.high, smoothstep(u, 0, 0.26))
    const descent = smoothstep(u, 0.32, 1)
    p.y = lerp(p.y, point.y, descent)
    p.applyQuaternion(frame.quaternion).add(frame.position)
    // Visit steps off the sword vertically, even on a banked deck.
    p.y += 1.24 * descent
    this.to.copy(point).applyQuaternion(frame.quaternion).add(frame.position)
    flight.yaw = this.yaw + this.turn * smoothstep(u, 0, 0.85) - frame.rotation.y
  }
  get approachView() {
    return this.phase === 'boarding' ? 1 - smoothstep(this.elapsed, 0.37, 1.94) : 0
  }
  get openSky() {
    return true
  }
  heightAt(x: number, z: number) {
    return deckHeightAt(x, z)
  }
  place(flight: Flight) {
    flight.position.copy(this.point).applyQuaternion(this.frame.quaternion).add(this.frame.position)
  }
  cameraLimit(yaw: number, radius: number) {
    const dx = -Math.sin(yaw + this.frame.rotation.y)
    if (dx < 0) radius = Math.min(radius, Math.max(2.3, (this.point.x + 7.35) / -dx))
    return { radius, rise: 0.02 }
  }
  canLeave(time: number) {
    if (this.phase !== 'walking' || !ferryStop(time)) return false
    // Allow enough time to run the length of the deck and cross the sill.
    return (time % legTime) + this.exitDistance(time) / 5.4 < stopTime
  }
  exitDistance(time: number) {
    const side = ferryStop(time) === meadow ? -1 : 1
    const { x, z } = this.point
    const aisle = this.aisle(side)
    return Math.abs(x - lane) + Math.abs(z - aisle) + Math.abs(aisle - side * (side < 0 ? 10.5 : 12))
  }
  aisle(side: number) {
    const { x, z } = this.point
    // Stay on the current side of the chest until past it. Both lanes
    // also clear the forward mast and the mooring posts.
    if (x >= noviceChest.x - noviceChest.halfWidth && (z || side) > 0) {
      return noviceChest.z + (z < noviceChest.z ? -1 : 1) * (noviceChest.halfDepth + .14)
    }
    return Math.sign(z || side) * MathUtils.clamp(Math.abs(z), 1.05, 2.05)
  }
  leave(flight: Flight) {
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
  takeOff(p: Vector3) {
    if (!super.takeOff(p)) return false
    this.side = this.point.z < 0 ? -1 : 1
    this.duration = 1.18
    return true
  }
  advance(dt: number, flight: Flight, input: FlightInput) {
    const angle = this.frame.rotation.y
    const manual = input.turn || (this.lastYaw !== undefined && Math.abs(flight.yaw - this.lastYaw) > 0.0001)
    const release = this.phase === 'rising' ? Math.max(0, this.elapsed + dt - 1.76) : 0
    const drift = Math.min(1, release / 0.58)
    ferryPose(flight.time - release * drift * (1 - drift / 3), this.frame)
    this.court.site.angle = this.frame.rotation.y
    flight.yaw += angle - this.frame.rotation.y
    const p = this.point
    if (this.phase === 'landing') {
      super.advance(dt, flight, input)
      return
    }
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
      flight.visit = Visit.onFoot(flight, this.stop!)
      flight.visit.stride = this.stride
      flight.visit.run = this.run
    }
    flight.heading.set(Math.sin(flight.yaw), 0, -Math.cos(flight.yaw))
  }
}
