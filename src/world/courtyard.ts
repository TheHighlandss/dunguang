import { gardenSky, gardenSurface, gardenWall, gardenPathGround, gardenPathStart, arch as gardenArch } from './garden.ts'
import type { Flight } from '../flight/flight.ts'
import type { FlightInput } from '../core/input.ts'
import { MathUtils, Vector3 } from 'three'
import { bankX, bankZ, bough, boughTop, cave, ravineBank, ravineObstacle, steppingStone } from './ravine.ts'
import { abode, aboveLookout, cavernWall, isRetreat, lookout, openLedge, retreatAt, summitFloor } from './sky-crags.ts'
import { bridgeCourt, onPeak, peakClearance, peakCourts, peakSurface, peakWall, spanAt, spanHeight,
  onLane, laneHeight, lecture, quarters, teaHouse, inPavilion } from './peaks.ts'
import {
  type Site, assembly, mainHall, glade, gladeRadius, ancientTree, herbs, meadow, fieldPoint, flightFloor,
  atGate, besideStele, gateObstacle, ground as terrainHeight, ravineSurface, riderFloor, underArch,
} from './valley.ts'

const { clamp, damp, lerp, smoothstep } = MathUtils

// Positions in each building's local frame, shared with the visible meshes.
export const stairs = [
  { z: 21.9, y: 0.36, width: 10, depth: 0.55, tread: 0.47, rise: 0.217, thickness: 0.25 },
  { z: 11.32, y: 3.39, width: 12, depth: 0.52, tread: 0.44, rise: 0.232, thickness: 0.27 },
]
// The quay, assembly square, maple court, hall and dais share one walking axis.
export const palaceSteps = [
  { edge: 55, base: 0.27, count: 8, tread: 0.4, half: 12 },
  { edge: 28, base: 2.03, count: 40, tread: 0.35, half: 7.6 },
  { edge: -11, base: 10.83, count: 6, tread: 0.4, half: 10 },
  { edge: -38, base: 12.15, count: 6, tread: 0.4, half: 4.5 },
]
export const palaceRise = 0.22
export const deskRows = [-22, -26.4, -30.8, -35.2]
// The pier ends meet the open rail at deck level, in each court's local frame.
export const piers = new Map([
  [meadow, { x: -5, edge: -36.5, side: -1, halfWidth: 2.08, height: 0.16 }],
  [mainHall, { x: 0, edge: 72, side: 1, halfWidth: 3.4, height: 0.27 }],
])
export { beds } from './garden.ts'

const courts = [
  { site: assembly, name: '议事殿', entry: 25.15 },
  { site: herbs, name: '百药园', entry: 11.39 },
  { site: meadow, name: '迎仙渡', entry: 16 },
  { site: mainHall, name: '黄枫主殿', entry: 46 },
  ...peakCourts,
  { site: glade, name: '听风坪', entry: 40 },
]

export type Court = typeof courts[number] & { onDeck?: false, onBridge?: boolean, onLane?: boolean }
function laneCourt(z: number) {
  return z < (lecture.z + quarters.z) / 2 ? lecture : quarters
}

export function local(site: Site, p: Vector3, out: Vector3) {
  const c = Math.cos(site.angle),
    s = Math.sin(site.angle)
  const x = p.x - site.x,
    z = p.z - site.z
  return out.set(x * c - z * s, p.y - site.y, x * s + z * c)
}

export function world(site: Site, point: Vector3, out: Vector3) {
  const c = Math.cos(site.angle),
    s = Math.sin(site.angle)
  return out.set(site.x + point.x * c + point.z * s, site.y + point.y, site.z - point.x * s + point.z * c)
}

const relative = new Vector3()
export const landingHeight = 70
export const gladeLandingHeight = 48

// The approach can be seen from above even before the rider is low enough to land.
export function aboveCourt(site: Site, p: Vector3) {
  if (site === meadow && atGate(p.x, p.z)) return true
  if (site === glade) return Math.abs(p.x - ancientTree.x) < 236 && gladeRadius(p.x, p.z) < 0.99
  const { x, z } = local(site, p, relative)
  if (site === ravineBank) return ravineSurface(x, z) !== null
  if (site === herbs && z > site.depth + 25) return gardenSurface(x, z) !== null
  if (isRetreat(site)) return openLedge(site, x, z)
  if (onPeak(site) || site === bough || site === cave) return Math.abs(x) <= site.width && Math.abs(z) <= site.depth
  return Math.abs(x) <= site.width + 7 && z >= -site.depth * 0.7 && z <= site.depth + 25
}

// Aim for open ground clear of roofs and the glade's tree canopy.
const approaches = courts.map(({ site, name, entry }) => ({
  site,
  name,
  point: world(site, new Vector3(0, 0, entry), new Vector3()),
}))
export type Waypoint = typeof approaches[number]
export const waypoints = approaches.filter(({ site }) => site !== glade)
export const gladeWaypoint = approaches.find(({ site }) => site === glade)!
export const abodeWaypoint = { site: abode, name: abode.name, point: new Vector3(abode.x, abode.y, abode.z + 23) }

export function inGlade(p: Vector3) {
  const y = p.y - glade.y
  return y > -8 && y < gladeLandingHeight && aboveCourt(glade, p)
    && Math.hypot(p.x - ancientTree.x, p.z - ancientTree.z) > ancientTree.radius
}

export function landingSite(p: Vector3): Court | null {
  const summit = retreatAt(p.x, p.z)
  if (summit && p.y > summit.y && p.y < summit.y + landingHeight) {
    const overhead = summit !== abode && p.y > summit.y + 18
    if (overhead || openLedge(summit, p.x - summit.x, p.z - summit.z))
      return { site: summit, name: summit.name, entry: summit === abode ? 23 : 12 * summit.scale }
  }
  if (p.y > lookout.y && p.y < lookout.y + landingHeight && aboveLookout(p.x,p.z))
    return { site: lookout, name: '悬峰 · 望峡亭', entry: 8 }
  if (Math.abs(p.x - cave.x) < 8 && p.y >= cave.y && p.y < 11.2 && aboveCourt(cave, p) &&
      surface(cave, relative.x, relative.z) !== null) return { site: cave, name: '古木涧 · 水帘洞府', entry: 0 }
  if (Math.abs(p.x - bough.x) < 10 && aboveCourt(bough, p)) {
    const gap = p.y - boughTop(relative.z)
    if (gap >= 0 && gap < 12) return { site: bough, name: '古木涧 · 虬枝', entry: 0 }
  }
  if (Math.abs(p.x - ravineBank.x) < 245 && Math.abs(p.z - ravineBank.z) < 285) {
    const { x, z } = local(ravineBank, p, relative)
    const floor = ravineSurface(x, z)
    // Leave the low flight channel above the stepping stones uninterrupted.
    if (floor !== null && p.y >= floor && p.y < floor + 24 && steppingStone(x, z) === undefined)
      return { site: ravineBank, name: '古木涧 · 林岸', entry: 0 }
  }
  const span = spanAt(p.x, p.z)
  if (onLane(p.x,p.z)) {
    const height = p.y - laneHeight(p.z)
    return height >= 0 && height < landingHeight
      ? { site: laneCourt(p.z), name: '松风径', entry: 0, onLane: true } : null
  }
  if (span) {
    const site = bridgeCourt(p.x, p.z)
    const height = p.y - spanHeight(span, span.east ? p.x : p.z)
    return site && height >= 0 && height < landingHeight ? { site, name: '跨峰悬桥', entry: 0, onBridge: true } : null
  }
  for (const court of courts) {
    const { site } = court
    if (site === glade) {
      if (inGlade(p)) return court
      continue
    }
    const y = p.y - site.y
    if (site === herbs && Math.abs(p.x - herbs.x) < 90 && Math.abs(p.z - herbs.z) < 110) {
      const { x, z } = local(herbs, p, relative)
      const trail = z >= gardenPathStart ? gardenSurface(x, z) : null
      if (trail !== null) return y >= trail && y < trail + landingHeight ? court : null
    }
    if (y >= -8 && y < landingHeight && aboveCourt(site, p)) return court
  }
  return null
}

function palaceSurface(u: number, z: number) {
  if (z > 66.4 || z < -42.2) return null
  // The masonry beside the great stair is at square level, not a
  // continuation of the elevated gallery. Leave room to circle the lions.
  if (u > 8.65 && z < 28 && z > 14) {
    if (z < 14.65 || u > 37 || (u > 23 && z > 21.1)) return null
    if (u < 11.45 && z > 27.15) return null
    return 2.03
  }
  for (const { edge, base, count, tread, half } of palaceSteps) {
    if (z >= edge || z <= edge - count * tread) continue
    if (u > half - 0.3) return null
    return base + palaceRise * (1 + Math.floor((edge - z) / tread))
  }
  if (z >= 55) return u <= (z > 63 ? 18 : 23) ? 0.27 : null
  if (z >= 28) {
    if (u > 37 || (u > 12 && z > 51.1)) return null
    if ((u > 23 && z < 29.8) || (u > 26 && u < 34 && z > 42 && z < 50)) return null
    if (Math.abs(u - 9.45) < 2 && z < 31.1) return null
    if (Math.abs(u - 10.6) < 0.65 && (Math.abs(z - 35) < 0.65 || Math.abs(z - 46) < 0.65)) return null
    return 2.03
  }
  if (z >= -11) {
    if (u > 32 || (z > 8.95 && u > 7.3)) return null
    if (Math.abs(u - 11) < 1.6 && Math.abs(z - 6.6) < 1.6) return null
    if (Math.abs(u - 21) < 3.2 && Math.abs(z + 4) < 3.2) return null
    if (Math.abs(z - 1.3) < 0.65 && Math.abs(u - 6 * Math.round(u / 6)) < 0.65 && u > 4) return null
    return 10.83
  }
  if (z >= -17.45) {
    if (u > 18.6 || (z < -16.9 && u > 3.65)) return null
    if (Math.abs(z + 14.8) < 0.92 && Math.abs(u - 4.6 * Math.round(u / 4.6)) < 0.92 && u > 3) return null
    return 12.15
  }
  if (z > -18.75 && u > 3.65) return null
  if (z > -22.3 && Math.abs(u - 4.22) < .57) return null
  if (z >= -38) {
    if (u > 10.55 || (z < -37.4 && u > 4.2)) return null
    if (u > 5.55 && u < 10.1 && deskRows.some(row => Math.abs(z - row) < 1.3)) return null
    return 12.15
  }
  return u < 4.2 ? 13.47 : null
}

// Heights are relative to the terrace, not to the conservative flight envelope.
// A null surface is a wall, an obstacle or a drop beyond the playable edge.
export function surface(site: Site, x: number, z: number) {
  if (site === ravineBank) return ravineSurface(x, z)
  if (isRetreat(site)) return summitFloor(site, x, z)
  const u = Math.abs(x)
  if (site === lookout) {
    if (u > site.width-.65 || Math.abs(z) > site.depth-.65) return null
    if (z > 10 && Math.abs(u-5.88)<.6) return null
    if (Math.abs(u-5) < .81 && Math.abs(Math.abs(z+2)-3.8) < .81) return null
    return 0
  }
  if (site === bough)
    return u <= site.width && Math.abs(z) <= site.depth ? boughTop(z) - site.y : null
  if (site === cave)
    return u <= site.width && Math.abs(z) <= site.depth && Math.hypot(x-1.95,z) > 1.3 ? 0 : null
  const pier = piers.get(site)
  if (pier && Math.abs(x - pier.x) <= pier.halfWidth && (z - pier.edge) * pier.side <= 0) {
    if (site === meadow ? z < -28 : z > 66.4) return pier.height
  }
  if (site === glade) {
    if (gladeRadius(site.x + x, site.z + z) > 0.992 ||
        Math.hypot(site.x + x - ancientTree.x, site.z + z - ancientTree.z) < 5.6) return null
    return fieldPoint(x, z, relative, site).y - site.y
  }
  if (site === mainHall) return palaceSurface(u, z)
  if (onPeak(site)) return peakSurface(site, x, z)
  if (site === meadow) {
    if (x < -36.9) {
      if (!atGate(site.x + x, site.z + z) || gateObstacle(site.x + x, site.z + z)) return null
    } else if (u > 36.9 || Math.abs(z) > 32.9) return null
    const p = fieldPoint(x, z, relative)
    if (Math.hypot(x, z - 16) < 3.86) return 0.036
    if (Math.abs(x + 5) < 2.75 && z < -28) return 0.16
    return p.y - meadow.y
  }
  if (site === herbs) return gardenSurface(x, z)
  if (z < 1.94 || z > 28.42 || u > 29.32) return null
  if (z < 6.15 && u > 22.55) return null
  if (z > 15.9 && z < 16.25 && u > 4.65) return null
  if (z < 15.9 && u > 7.83 && z > 9.19) return null
  if (Math.abs(z - 15.12) < 0.55 && u > 6.23) return null
  for (const post of [7.3, 19.6, 28.2]) {
    if (Math.abs(u - post) < 1.04 && Math.abs(z - 24.75) < 1.04) return null
    if (Math.abs(u - post) < 0.96 && Math.abs(z - 14.55) < 0.96) return null
  }
  for (const stair of stairs) {
    const distance = stair.z + stair.depth / 2 - z
    if (u < stair.width / 2 - 0.25 && distance >= 0 && distance < 14 * stair.tread) {
      return stair.y + stair.thickness / 2 + stair.rise * Math.floor(distance / stair.tread)
    }
  }
  if (z >= 15.9) return 0.27
  return z >= 5.8 ? 3.315 : 6.575
}

function openSkyAt(site: Site, x: number, z: number) {
  if (isRetreat(site)) return openLedge(site, x, z)
  const u = Math.abs(x)
  if (site === lookout) return aboveLookout(site.x+x,site.z+z)
  if (site === bough || site === cave || site === ravineBank) return true
  if (onPeak(site)) return peakClearance(site, x, z) <= 10 &&
    Math.max(Math.abs(site.x+x-teaHouse.x), Math.abs(site.z+z-teaHouse.z)) > 5.8
  if (site === mainHall) {
    if (z > 19) return u < 22 || (z > 31 && (u < 25 || u > 35 || z < 40))
    return z > -8 && z < 6.8 && u < 30 && Math.hypot(u - 21, z + 4) > 9
  }
  if (site === meadow) return !underArch(site.x + x, site.z + z)
  if (site === glade) return true
  if (site === herbs) return gardenSky(x, z)
  return z > 3.5 && !(u > 7 && z > 8.2 && z < 15.9) && !(u > 21.35 && z < 5.5)
}

// The flight floor also protects the camera from nearby roofs and trees.
// Only accept contact over a walkable surface within the plaza's clearance.
export function canTouchDown(site: Site, position: Vector3) {
  const { x, z } = local(site, position, relative)
  if (!openSkyAt(site, x, z)) return false
  const y = surface(site, x, z)
  if (y === null) return false
  const gap = position.y - site.y - y
  const clearance = site === mainHall || site === assembly ? 17 : site === herbs || onPeak(site) ? 10 : 3.6
  return gap >= 0 && gap <= clearance
}

const summonTime = 1.16
export class Visit {
  court: { name: string, site: Site, entry?: number, onBridge?: boolean, onLane?: boolean }
  readonly point: Vector3
  readonly from: Vector3
  readonly to: Vector3
  declare yaw: number
  declare high: number
  declare duration: number
  declare turn: number
  declare waiting?: boolean

  phase: 'landing' | 'walking' | 'rising' | 'boarding' | 'disembarking' = 'landing'
  elapsed = 0
  walk = 0
  run = 0
  stride = 0
  facing = 0
  follow = 1
  sword = 1
  mounted = 1
  leap = 0
  impact = 0
  flare = 0
  reach = 0
  focus = 0
  constructor(court: Visit['court'], flight: Flight, inPlace = false) {
    this.court = court
    this.point = new Vector3()
    this.from = flight.position.clone()
    this.to = new Vector3()
    if (court.entry === undefined) return
    if (court.site === herbs) {
      const { x, y, z } = local(herbs, this.from, relative)
      const trail = z >= gardenPathStart ? gardenSurface(x, z) : null
      if (trail !== null && y >= trail) inPlace = true
    }
    if (court.onBridge || court.onLane || court.site === lookout || court.site === bough || court.site === cave ||
        court.site === ravineBank ||
        (isRetreat(court.site) && aboveCourt(court.site, this.from))) inPlace = true
    if (inPlace || court.site === glade ||
        (court.site === meadow && atGate(this.from.x, this.from.z) &&
         !gateObstacle(this.from.x, this.from.z) && !underArch(this.from.x, this.from.z))) {
      const p = local(court.site, this.from, this.point)
      p.y = surface(court.site, p.x, p.z)!
      world(court.site, p, this.to)
      this.yaw = flight.yaw
      if (inPlace || court.site === meadow) {
        this.high = this.from.y
        this.duration = 0.34 + (this.from.y - this.to.y) * 0.048
        this.turn = 0
        return
      }
      // A manual approach to the glade frames the tree as the rider lands.
      this.high = Math.max(this.from.y, this.to.y + 3)
      this.duration = 1.12 + this.from.distanceTo(this.to) * 0.022
      const angle = Math.atan2(ancientTree.x - this.to.x, this.to.z - ancientTree.z)
      this.turn = MathUtils.euclideanModulo(angle - flight.yaw + Math.PI, Math.PI * 2) - Math.PI
      return
    }
    this.point.set(0, surface(court.site, 0, court.entry)!, court.entry)
    world(court.site, this.point, this.to)
    // Approaches from the side or the back must clear the upper roof.
    const localZ = local(court.site, this.from, relative).z
    const back = localZ < 6
    const clearance =
      court.site === mainHall
        ? localZ < 20
          ? 52
          : 41
        : onPeak(court.site)
        ? 38
        : court.site === meadow
        ? 12
        : court.site === herbs
        ? 19
        : back
        ? 40
        : 19
    this.high = Math.max(this.from.y, court.site.y + clearance)
    this.duration = 1.12 + this.from.distanceTo(this.to) * 0.019 + (this.high - this.from.y) * 0.011
    this.yaw = flight.yaw
    this.turn = MathUtils.euclideanModulo(-court.site.angle - flight.yaw + Math.PI, Math.PI * 2) - Math.PI
  }
  static onFoot(flight: Flight, site: Site) {
    const visit = new Visit(
      courts.find((c) => c.site === site)!,
      flight
    )
    local(site, flight.position, visit.point)
    visit.phase = 'walking'
    visit.mounted = visit.sword = visit.follow = 0
    return visit
  }
  get openSky() {
    return openSkyAt(this.court.site, this.point.x, this.point.z)
  }
  // Keep the chase camera above steps, and pull it forward before it
  // crosses the hall facade or the garden gate when the player turns.
  cameraLimit(yaw: number, radius: number) {
    const { site } = this.court
    const summit = isRetreat(site)
    const { x, y, z } = this.point
    const dx = -Math.sin(yaw + site.angle),
      dz = Math.cos(yaw + site.angle)
    let rise = 0
    for (let d = 0.25; d <= radius; d += 0.2) {
      const u = Math.abs(x + d * dx),
        v = z + d * dz
      if (site === ravineBank) {
        const s = x + d * dx
        const hill = terrainHeight(bankX(s, v), bankZ(s, v))
        if (ravineObstacle(s, v, 0, .21) || hill - y > .6 + d * .68) {
          radius = Math.max(.24, d - .2)
          break
        }
        rise = Math.max(rise, (hill - y - .35) / d)
        continue
      }
      if (summit && cavernWall(site, x + d * dx, v)) {
        radius = Math.max(.32, d - .18)
        break
      }
      if (site === cave && (x + d * dx > 5.5 || Math.abs(v) > 6.3)) {
        radius = Math.max(.4,d-.25)
        break
      }
      if (onPeak(site) && peakWall(site, x + d * dx, v)) {
        radius = Math.max(.75, d - .25)
        break
      }
      if (site === meadow && besideStele(site.x + x + d * dx, site.z + v, 0.1)) {
        radius = Math.max(0.25, d - 0.22)
        break
      }
      if (site === glade && Math.hypot(glade.x + x + d * dx - ancientTree.x, glade.z + v - ancientTree.z) < 4.6) {
        radius = Math.max(1.5, d - 0.2)
        break
      }
      if (site === mainHall && ((Math.abs(v + 18) < 0.48 && u > 3.8) ||
          (v < -18 && (u > 16 || v < -47)) || (v < -18 && v > -22 && Math.abs(u - 4.22) < .35) ||
          (v > 14 && v < 28 && u > 7.6 && u < 8.6) || (y < 3 && v < 14.3))) {
        radius = Math.max(0.65, d - 0.28)
        break
      }
      if (
        (site === herbs && (gardenWall(x + d * dx, v) ||
          (Math.abs(v - gardenArch) < 1.35 && u < 4.5 && (u > 1.74 || y + d * .51 > 3.1)))) ||
        (site === assembly && v < 1.75 && u < 19.7)
      ) {
        radius = Math.max(site === herbs ? .6 : 2.45, d - 0.28)
        break
      }
      const ground = surface(site, x + d * dx, v)
        ?? (site === herbs && v >= gardenPathStart ? gardenPathGround(x + d * dx, v) : null)
      if (ground !== null) rise = Math.max(rise, (ground + 1.02 - y - 1.25) / d)
    }
    return { radius, rise }
  }
  takeOff(p: Vector3) {
    const gate = this.court.site === herbs && Math.abs(this.point.x) < 1.72 &&
      Math.abs(this.point.z - gardenArch) < 1.93
    if (this.phase !== 'walking' || (!this.openSky && !gate)) return false
    this.waiting = false
    this.phase = 'rising'
    this.facing = MathUtils.euclideanModulo(this.facing + Math.PI, Math.PI * 2) - Math.PI
    this.elapsed = 0
    this.from.copy(p)
    this.to.copy(p)
    this.to.y = flightFloor(p.x, p.z) + 4
    if (gate) {
      // Slide down the steps before gaining height under the tiled lintel.
      world(herbs, relative.set(this.point.x,0,10.35), this.to)
      this.to.y = flightFloor(this.to.x, this.to.z) + 4
      this.duration = 1.58
      return true
    }
    if (this.court.site === cave) this.to.y = 8
    // The broad NPC clearance samples the giant tree even on the open
    // path beside it. Lift into the same envelope as free flight.
    if (this.court.site === ravineBank) this.to.y = Math.max(p.y + 8, riderFloor(p.x, p.z) + 4)
    if (this.court.site === lookout) this.to.y = lookout.y + 18
    if (isRetreat(this.court.site)) this.to.y = p.y + 20
    if (onPeak(this.court.site) || this.court.site === bough) this.to.y = Math.max(this.to.y, p.y + 10)
    if (this.court.site === glade) {
      // Glide out under the branches before climbing past the crown.
      const dx = p.x - ancientTree.x, dz = p.z - ancientTree.z
      const r = Math.hypot(dx, dz)
      const length = Math.max(0, ancientTree.radius + 14 - r)
      this.to.x += dx * length / r
      this.to.z += dz * length / r
      this.to.y = Math.max(p.y + 10, flightFloor(this.to.x, this.to.z) + 4)
      this.duration = 1.02 + length / 43
      return true
    }
    this.duration = 0.9 + (this.to.y - p.y) * 0.026
    return true
  }
  approach(u: number, flight: Flight) {
    // Cross the parapet while still aloft, then ease down into the court.
    const p = flight.position
    const progress = smoothstep(u, 0, 0.82)
    p.lerpVectors(this.from, this.to, progress)
    p.y = lerp(this.from.y, this.high, smoothstep(u, 0, 0.33))
    p.y = lerp(p.y, this.to.y + 1.24, smoothstep(u, 0.31, 1))
    flight.yaw = this.yaw + this.turn * progress
  }
  advance(dt: number, flight: Flight, input: FlightInput) {
    const p = flight.position
    if (this.phase === 'walking') {
      this.move(dt, flight, input)
      return
    }
    this.elapsed += dt
    const t = this.elapsed
    if (this.phase === 'landing') {
      const u = clamp(t / this.duration, 0, 1)
      this.approach(u, flight)
      this.follow = 1 - smoothstep(u, 0.18, 1)
      const step = t - this.duration
      this.sword = 1 - smoothstep(step, 0, 0.82)
      this.mounted = 1 - smoothstep(step, -0.14, 0.21)
      this.leap = 0.56 * smoothstep(step, -0.07, 0.21) * (1 - smoothstep(step, 0.21, 0.59))
      this.impact = smoothstep(step, 0.5, 0.63) * (1 - smoothstep(step, 0.63, 0.93))
      this.reach = smoothstep(step, 0.41, 0.75) * (1 - smoothstep(step, 0.78, 1.03))
      this.flare = smoothstep(step, 0.53, 0.72) * (1 - smoothstep(step, 0.75, 1.01))
      this.focus = smoothstep(step, -0.45, 0.2) * (1 - smoothstep(step, 0.72, 1.07))
      if (step >= 0)
        p.y =
          this.to.y +
          1.24 * (1 - smoothstep(step, 0.13, 0.61)) +
          0.23 * Math.sin(Math.PI * clamp(step / 0.48, 0, 1))
      if (step >= 1.07) this.phase = 'walking'
    } else {
      this.walk = damp(this.walk, 0, 18, dt)
      this.run = damp(this.run, 0, 18, dt)
      this.facing = damp(this.facing, 0, 11, dt)
      this.reach = smoothstep(t, 0, 0.22) * (1 - smoothstep(t, 0.3, 0.51))
      this.flare = smoothstep(t, 0.14, 0.32) * (1 - smoothstep(t, 0.32, 0.62))
      this.focus = smoothstep(t, 0, 0.32) * (1 - smoothstep(t, 0.64, 1.27))
      this.sword = smoothstep(t, 0.19, summonTime)
      this.leap = 0.72 * smoothstep(t, 0.39, 0.83) * (1 - smoothstep(t, 0.83, summonTime))
      this.mounted = smoothstep(t, 0.96, 1.51)
      this.impact =
        0.6 * smoothstep(t, 0.17, 0.39) * (1 - smoothstep(t, 0.39, 0.58)) +
        0.8 * smoothstep(t, 1.1, 1.25) * (1 - smoothstep(t, 1.25, 1.55))
      const rise = (t - summonTime) / this.duration
      this.follow = smoothstep(rise, 0, 0.89)
      const underGate = this.court.site === herbs && !this.openSky
      p.y = this.from.y + (underGate ? .73 : 1.24) * smoothstep(t, 0.4, 0.96) + 0.24 * this.leap
      p.y = lerp(p.y, this.to.y, smoothstep(rise, underGate ? .41 : 0, 1))
      if (underGate || this.court.site === glade) {
        const clear = smoothstep(rise, 0, underGate ? .46 : .79)
        p.x = lerp(this.from.x, this.to.x, clear)
        p.z = lerp(this.from.z, this.to.z, clear)
      }
      if (rise >= 1) flight.visit = null
    }
    flight.heading.set(Math.sin(flight.yaw), 0, -Math.cos(flight.yaw))
  }
  heightAt(x: number, z: number) {
    return surface(this.court.site, x, z)
  }
  move(dt: number, flight: Flight, { forward, strafe = 0, turn, boost }: FlightInput) {
    const { site } = this.court
    const p = this.point
    flight.yaw += turn * dt * 2.28
    flight.heading.set(Math.sin(flight.yaw), 0, -Math.cos(flight.yaw))
    const angle = flight.yaw + site.angle
    const c = Math.cos(angle),
      s = Math.sin(angle)
    const length = Math.hypot(forward, strafe)
    const distance = (dt * (boost ? 5.4 : 2.3)) / Math.max(1, length)
    const dx = (forward * s + strafe * c) * distance,
      dz = (strafe * s - forward * c) * distance
    const x = p.x,
      z = p.z
    // Resolve each local axis separately so a diagonal step slides along walls.
    const hx = this.heightAt(x + dx, z)
    if (hx !== null && Math.abs(hx - p.y) < 0.26) {
      p.x += dx
      p.y = hx
    }
    const hz = this.heightAt(p.x, z + dz)
    const crossing = hz === null && dz && flight.crossing(z + dz)
    if (crossing) p.z += dz
    else if (hz !== null && Math.abs(hz - p.y) < 0.26) {
      p.z += dz
      p.y = hz
    }
    const travel = Math.hypot(p.x - x, p.z - z)
    if (length > 0) {
      const facing = Math.atan2(strafe, forward)
      const turn = MathUtils.euclideanModulo(facing - this.facing + Math.PI, Math.PI * 2) - Math.PI
      this.facing += turn * (1 - Math.exp(-dt * 15))
    }
    const moving = travel > 1e-6
    this.walk = damp(this.walk, moving && !boost ? 1 : 0, 16, dt)
    this.run = damp(this.run, moving && boost ? 1 : 0, 16, dt)
    this.stride += (travel * Math.PI * 2) / (boost ? 2.76 : 1.53)
    this.place(flight)
    // Keep the world position and heading continuous when changing
    // local frames halfway across the suspension bridge or wooded path.
    if (onPeak(site)) {
      const at = flight.position
      const path = onLane(at.x, at.z) || inPavilion(at.x, at.z)
      const next = path ? laneCourt(at.z) : bridgeCourt(at.x, at.z)
      if (next && (next !== site || !(this.court.onBridge || this.court.onLane))) {
        local(next, at, p)
        this.court = path ? { site: next, name: '松风径', onLane: true } : { site: next, name: '跨峰悬桥', onBridge: true }
      } else if (!next && (this.court.onBridge || this.court.onLane)) {
        this.court = peakCourts.find(c => c.site === site)!
      }
    }
    if (crossing) flight.crossPier(crossing)
  }
  place(flight: Flight) {
    world(this.court.site, this.point, flight.position)
  }
}
