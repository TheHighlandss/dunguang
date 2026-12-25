import type { FlightInput } from '../core/input.ts'
import * as T from 'three'
import { bough, cave, ravineBank } from '../world/ravine.ts'
import { aboveLookout, cragAt, lookout, openLedge, retreatAt } from '../world/sky-crags.ts'
import { Visit, canTouchDown, landingSite, piers } from '../world/courtyard.ts'
import { ferryLanding, ferryStop, gateDepth } from '../ferry/ferry.ts'
import { atPier, Voyage, waitTime } from '../ferry/voyage.ts'
import { Launch } from './launch.ts'
import {
  type Site, meadow, mainHall, cliff, gate, start, boundary, basinZ, ceiling, bridgeDeck, riderFloor, flightFloor,
  hitsRavineTree,
} from '../world/valley.ts'

const { clamp, damp, smoothstep } = T.MathUtils
export const dashDuration = 5
export const dashCooldown = 4
export const dashSpeed = 120
const maxPitch = T.MathUtils.degToRad(85)
export const cliffWarning = '山壁挡路 · 抬头上升或转向'
const treeWarning = '前有树干 · 稍往旁边绕行'

export class Flight {
  time = 0
  position = start.clone()
  previous = new T.Vector3()
  heading = new T.Vector3(0, 0, -1)

  // reset() initializes the full set both at construction and on return to the cliff.
  declare yaw: number
  declare turn: number
  declare speed: number
  declare drive: number
  declare slide: number
  declare lift: number
  declare power: number
  declare pendingYaw: number
  declare pitch: number
  declare targetPitch: number
  declare dashRemaining: number
  declare cooldown: number
  declare blockedTime: number
  declare nextWarning: number
  declare limit: string
  declare warning: string
  declare launch: Launch | null
  declare visit: (Visit & { onDeck?: false }) | Voyage | null

  reset() {
    this.position.copy(start)
    this.heading.set(0, 0, -1)
    this.yaw = this.turn = this.speed = this.drive = this.slide = this.lift = this.power = 0
    this.pendingYaw = this.pitch = this.targetPitch = 0
    this.dashRemaining = this.cooldown = 0
    this.limit = ''
    this.blockedTime = 0
    this.nextWarning = 0
    this.warning = ''
    this.launch = null
    this.visit = null
  }
  startOnCliff() {
    this.reset()
    this.launch = new Launch(this.position)
  }
  startAtGate() {
    this.reset()
    this.position.copy(gate)
    this.visit = Visit.onFoot(this, meadow)
  }
  constructor() {
    this.reset()
  }
  get airborne() {
    return !this.visit && !this.launch
  }
  aim(yawDelta: number, pitchDelta: number) {
    if (!this.airborne) return
    this.pendingYaw += yawDelta
    this.targetPitch = clamp(this.targetPitch + pitchDelta, -maxPitch, maxPitch)
  }
  level() {
    this.pitch = this.targetPitch = 0
  }
  get destination() {
    if (!this.airborne || this.dashRemaining) return null
    return ferryLanding(this.time, this.position) ?? landingSite(this.position)
  }
  enterMeadow() {
    if (!this.launch || this.launch.elapsed || this.launch.requested) return false
    this.launch = null
    this.visit = Visit.onFoot(this, meadow)
    this.yaw = Math.PI * 0.5
    this.heading.set(1, 0, 0)
    return true
  }
  get boardingSite() {
    if (this.launch && !this.launch.elapsed && !this.launch.requested) return meadow
    const site = this.visit?.court.site
    return this.visit?.phase === 'walking' && (site === meadow || site === mainHall) ? site : null
  }
  crossing(nextZ: number) {
    const site = ferryStop(this.time)
    if (!site) return null
    const { x, edge, halfWidth, side } = piers.get(site)!
    const v = this.visit!
    if (v.onDeck) return Math.abs(v.point.x) <= halfWidth && nextZ * side > gateDepth ? site : null
    return v.court.site === site && Math.abs(v.point.x - x) <= halfWidth && (nextZ - edge) * side > 0
      ? site
      : null
  }
  crossPier(site: Site) {
    // Change reference frames only after completing the step in world space.
    const prev = this.visit!
    this.visit = prev.onDeck ? Visit.onFoot(this, site) : Voyage.onFoot(this, site)
    for (const key of ['stride', 'walk', 'run', 'facing'] as const) this.visit[key] = prev[key]
  }
  ferry() {
    if (this.visit?.onDeck) return this.visit.leave(this)
    const site = this.boardingSite
    if (!site) return false
    const waiting = this.visit?.waiting
    this.launch = null
    this.visit = atPier(this, site)
    const delay = waitTime(this.time, site)
    if (delay && !waiting) this.visit.waiting = true
    else {
      this.time += delay
      this.visit = new Voyage(this, site)
    }
    return true
  }
  toggleSword() {
    if (this.visit) return this.visit.takeOff(this.position)
    const court = this.destination
    if (!court) return false
    this.land(court, false)
    return true
  }
  land(court: NonNullable<Flight['destination']>, inPlace: boolean) {
    this.visit = court.onDeck ? Voyage.land(this, inPlace) : new Visit(court, this, inPlace)
    this.turn = this.speed = this.drive = this.slide = this.lift = this.power = this.pendingYaw = 0
    this.level()
    this.limit = ''
  }
  dash() {
    if (this.visit || this.launch || this.dashRemaining > 0 || this.cooldown > 0) return false
    this.dashRemaining = dashDuration
    return true
  }
  endDash() {
    if (!this.dashRemaining) return
    this.dashRemaining = 0
    this.cooldown = dashCooldown
  }
  update(dt: number, input: FlightInput) {
    this.limit = ''
    this.previous.copy(this.position)
    const end = this.time + dt
    if (this.visit?.waiting) {
      if (input.forward || input.strafe || input.turn) this.visit.waiting = false
      else if (!waitTime(this.time, this.visit.court.site) && this.visit.phase === 'walking') this.ferry()
    }
    const deck = this.visit?.onDeck && this.visit.phase === 'walking' ? this.visit : null
    const x = deck?.point.x,
      z = deck?.point.z
    let remaining = dt
    if (this.launch) {
      remaining = this.launch.advance(dt, input.forward, this.position)
      if (this.launch.finished) {
        this.drive = this.launch.exitSpeed
        this.launch = null
      }
    }
    // Short substeps keep a dash from skipping through a mountain.
    const n = Math.ceil(remaining * (this.dashRemaining > 0 ? 240 : 60))
    for (let i = 0; i < n; i++) {
      this.time = end - (remaining * (n - i - 1)) / n
      if (this.visit) {
        this.cooldown = Math.max(0, this.cooldown - remaining / n)
        this.visit.advance(remaining / n, this, input)
      } else this.step(remaining / n, input)
    }
    this.time = end
    if (this.visit?.phase === 'walking' && this.visit.court.site === meadow && !this.visit.onDeck &&
        this.position.z <= cliff.z + 0.22 && Math.abs(this.position.x - cliff.x) <= 2.85 &&
        input.forward > 0 && this.heading.z < -0.76 && this.position.z < this.previous.z) {
      this.visit = null
      this.launch = new Launch(this.position, this.heading)
    }
    if (this.visit?.phase === 'walking') this.previous.y = this.position.y
    const distance = deck && this.visit === deck
      ? Math.hypot(deck.point.x - x!, deck.point.z - z!)
      : this.position.distanceTo(this.previous)
    this.speed = dt > 0 ? distance / dt : 0
    // The physical stop still cancels cruise immediately. A grazing contact
    // or climbing along a cliff should never interrupt the HUD.
    const obstacle = this.limit === cliffWarning || this.limit === treeWarning
    this.warning = obstacle ? '' : this.limit
    if (obstacle && this.speed < 1) {
      if (this.blockedTime < 0.45 && this.blockedTime + dt >= 0.45 && this.time >= this.nextWarning) {
        this.warning = this.limit
        this.nextWarning = this.time + 8
      }
      this.blockedTime += dt
    } else this.blockedTime = 0
  }
  step(dt: number, { forward, strafe = 0, turn, up, boost }: FlightInput) {
    // Use only the fraction of this step inside the five-second window.
    const active = Math.min(this.dashRemaining, dt)
    const middle = this.dashRemaining - active * 0.5
    const surge = smoothstep(dashDuration - middle, 0, 0.24) * smoothstep(middle, 0, 0.36)
    if (this.dashRemaining > 0) {
      if (this.dashRemaining - active < 1e-9) this.endDash()
      else this.dashRemaining -= active
    }
    this.cooldown = Math.max(0, this.cooldown - (dt - active))
    if (this.cooldown < 1e-9) this.cooldown = 0
    this.turn = damp(this.turn, turn, 12, dt)
    // Pointer travel is a displacement. Consume it once across all physics
    // substeps, including the extra substeps used during a dash.
    const yawStep = damp(0, this.pendingYaw, 26, dt)
    this.pendingYaw -= yawStep
    this.yaw += yawStep + this.turn * dt * (forward || active ? 1.53 : 1.95)
    this.pitch = damp(this.pitch, this.targetPitch, 24, dt)
    const sin = Math.sin(this.yaw),
      cos = Math.cos(this.yaw)
    const flat = Math.cos(this.pitch)
    this.heading.set(sin * flat, Math.sin(this.pitch), -cos * flat)
    const acceleration = boost && (forward || strafe || up) ? 1 : 0
    this.power = damp(this.power, acceleration, 5.6, dt)
    const scale = Math.max(1, Math.hypot(forward, strafe))
    const cruise = 36 + 32 * this.power
    this.drive = forward ? damp(this.drive, (forward * (forward < 0 ? 18 : cruise)) / scale, 5.7, dt) : 0
    this.slide = strafe ? damp(this.slide, (strafe * cruise) / scale, 5.7, dt) : 0
    this.lift = up ? damp(this.lift, up * (22 + 18 * Math.max(this.power, surge)), 8, dt) : 0
    // Strafe is perpendicular to the sight line even during a steep dive.
    // Blend into the dash rather than adding it to the cruising velocity.
    const d = this.drive * dt + (dashSpeed - this.drive) * surge * active
    const side = this.slide * (dt - surge * active)
    const p = this.position
    let x = p.x + this.heading.x * d + cos * side,
      z = p.z + this.heading.z * d + sin * side
    const dist = Math.hypot(x, z - basinZ)
    // Clamp only the outward component, so a pilot can glide along the wall.
    if (dist > boundary) {
      x *= boundary / dist
      z = basinZ + (z - basinZ) * boundary / dist
      this.limit = '已至黄枫谷边界'
    }
    let y = p.y + this.heading.y * d + this.lift * dt
    if (y > ceiling) this.limit = '已至御剑高度上限'
    let floor = riderFloor(x, z)
    // Stop against the trunk, but allow a vertical escape without lifting
    // the sword to the crown. The midpoint protects narrow trees at speed.
    if (hitsRavineTree(x, Math.max(floor, y), z) ||
        (d * d + side * side > .64 && hitsRavineTree((p.x + x) / 2, (p.y + y) / 2, (p.z + z) / 2))) {
      this.limit = treeWarning
      if (!hitsRavineTree(p.x, y, p.z)) p.y = clamp(y, riderFloor(p.x, p.z), ceiling)
      return
    }
    if (p.y >= lookout.y && aboveLookout(x,z)) floor = Math.max(floor, lookout.y+2)
    const summit = retreatAt(x,z)
    if (summit && p.y>=summit.y && openLedge(summit,x-summit.x,z-summit.z)) floor=Math.max(floor,summit.y+2)
    // Unlike a terrain height, a suspended rock can be passed on either
    // side vertically. Slide along it instead of snapping up to its crown.
    if (cragAt(x, Math.max(floor,y), z)) {
      this.limit = cliffWarning
      if (floor <= p.y && !cragAt(x,p.y,z)) p.set(x,p.y,z)
      else if (!cragAt(p.x,y,p.z)) p.y = clamp(y,riderFloor(p.x,p.z),ceiling)
      return
    }
    // The bridge has open air beneath it. Stay on the side the pilot entered.
    const deck = bridgeDeck(x, z)
    if (deck !== undefined) {
      if (p.y < deck - 2) {
        if (floor > deck - 4) {
          this.limit = Math.abs(x - bough.x) < 30 && Math.abs(z - bough.z) < 30 ? '树根挡路 · 往溪心飞' :
            Math.abs(x - cave.x) < 25 && Math.abs(z - cave.z) < 25 ? '洞壁挡路 · 往水帘飞' : '桥下空间不足，请先绕行'
          return
        }
        y = Math.min(y, deck - 4)
      } else y = Math.max(y, deck + 4)
    }
    if (floor > ceiling || floor > Math.max(p.y, y) + Math.hypot(d * flat, side) * 1.8 + 0.001) {
      this.limit = cliffWarning
      p.y = clamp(y, riderFloor(p.x, p.z), ceiling)
    } else {
      p.set(x, clamp(y, floor, ceiling), z)
      if (active || up > 0 || this.heading.y * d + this.lift * dt > 0) return
      const atFloor = p.y <= floor + 0.35
      // The main pier's camera clearance can keep the sword above a docked deck.
      const ferry = ferryLanding(this.time, p, atFloor ? 10 : 2.5)
      if (ferry) this.land(ferry, true)
      else if (deck !== undefined && (atFloor || (p.y >= deck && p.y <= deck + 4.2))) {
        const court = landingSite(p)
        if (court && (court.site === bough || court.site === cave) && canTouchDown(court.site, p)) this.land(court, true)
      } else if (deck === undefined && (atFloor || p.y <= flightFloor(x, z) + 0.35)) {
        const court = landingSite(p)
        if (court && (court.site !== ravineBank || atFloor) && canTouchDown(court.site, p)) this.land(court, true)
      }
    }
  }
}
